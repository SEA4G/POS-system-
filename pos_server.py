#!/usr/bin/env python3
"""Personal POS and inventory API. Python 3.10+, standard library only."""

import argparse
import csv
import io
import json
import mimetypes
import os
import re
import sqlite3
from contextlib import contextmanager
from datetime import date, datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from http.server import BaseHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from urllib.parse import parse_qs, unquote, urlsplit


ROOT = Path(__file__).resolve().parent
CAMBODIA = timezone(timedelta(hours=7))
MAX_CENTS = 10**12
MAX_QUANTITY = 10**6
MAX_STOCK_VALUE = 10**16
PAYMENT_METHODS = {"cash", "aba", "khqr", "transfer"}
EXPENSE_CATEGORIES = {"advertising", "packaging", "misc"}

SCHEMA = """
CREATE TABLE IF NOT EXISTS categories (
    id INTEGER PRIMARY KEY,
    name TEXT NOT NULL COLLATE NOCASE UNIQUE,
    description TEXT NOT NULL DEFAULT ''
);
CREATE TABLE IF NOT EXISTS products (
    id INTEGER PRIMARY KEY,
    sku TEXT NOT NULL COLLATE NOCASE UNIQUE,
    name TEXT NOT NULL,
    category_id INTEGER NOT NULL REFERENCES categories(id),
    description TEXT NOT NULL DEFAULT '',
    sale_price_cents INTEGER NOT NULL CHECK(sale_price_cents >= 0),
    stock INTEGER NOT NULL DEFAULT 0 CHECK(stock >= 0),
    stock_value_cents INTEGER NOT NULL DEFAULT 0 CHECK(stock_value_cents >= 0),
    low_stock_threshold INTEGER NOT NULL DEFAULT 0 CHECK(low_stock_threshold >= 0),
    CHECK(stock > 0 OR stock_value_cents = 0)
);
CREATE TABLE IF NOT EXISTS purchase_orders (
    id INTEGER PRIMARY KEY,
    date TEXT NOT NULL,
    supplier TEXT NOT NULL,
    note TEXT NOT NULL,
    allocation TEXT NOT NULL CHECK(allocation IN ('amount', 'quantity')),
    subtotal_cents INTEGER NOT NULL,
    shipping_cents INTEGER NOT NULL,
    other_fee_cents INTEGER NOT NULL,
    total_cents INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS purchase_items (
    id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES purchase_orders(id),
    product_id INTEGER NOT NULL REFERENCES products(id),
    sku TEXT NOT NULL,
    product_name TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK(quantity > 0),
    unit_cost_cents INTEGER NOT NULL,
    subtotal_cents INTEGER NOT NULL,
    allocated_fee_cents INTEGER NOT NULL,
    landed_cost_cents INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sales_orders (
    id INTEGER PRIMARY KEY,
    date TEXT NOT NULL,
    payment_method TEXT NOT NULL CHECK(payment_method IN ('cash','aba','khqr','transfer')),
    note TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'completed' CHECK(status IN ('completed','voided')),
    voided_at TEXT,
    void_reason TEXT,
    subtotal_cents INTEGER NOT NULL,
    discount_cents INTEGER NOT NULL,
    delivery_fee_cents INTEGER NOT NULL,
    total_cents INTEGER NOT NULL,
    cogs_cents INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS sales_items (
    id INTEGER PRIMARY KEY,
    order_id INTEGER NOT NULL REFERENCES sales_orders(id),
    product_id INTEGER NOT NULL REFERENCES products(id),
    sku TEXT NOT NULL,
    product_name TEXT NOT NULL,
    category_id INTEGER NOT NULL REFERENCES categories(id),
    category_name TEXT NOT NULL,
    quantity INTEGER NOT NULL CHECK(quantity > 0),
    unit_price_cents INTEGER NOT NULL,
    subtotal_cents INTEGER NOT NULL,
    discount_cents INTEGER NOT NULL,
    revenue_cents INTEGER NOT NULL,
    cogs_cents INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS inventory_logs (
    id INTEGER PRIMARY KEY,
    product_id INTEGER NOT NULL REFERENCES products(id),
    date TEXT NOT NULL,
    created_at TEXT NOT NULL,
    kind TEXT NOT NULL CHECK(kind IN ('purchase','sale','sale_void')),
    reference_id INTEGER NOT NULL,
    quantity_delta INTEGER NOT NULL,
    stock_after INTEGER NOT NULL,
    value_delta_cents INTEGER NOT NULL,
    stock_value_after_cents INTEGER NOT NULL
);
CREATE TABLE IF NOT EXISTS expenses (
    id INTEGER PRIMARY KEY,
    date TEXT NOT NULL,
    category TEXT NOT NULL CHECK(category IN ('advertising','packaging','misc')),
    amount_cents INTEGER NOT NULL CHECK(amount_cents > 0),
    description TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS products_category_idx ON products(category_id);
CREATE INDEX IF NOT EXISTS purchase_date_idx ON purchase_orders(date);
CREATE INDEX IF NOT EXISTS purchase_items_order_idx ON purchase_items(order_id);
CREATE INDEX IF NOT EXISTS sales_date_idx ON sales_orders(date, status);
CREATE INDEX IF NOT EXISTS sales_items_order_idx ON sales_items(order_id);
CREATE INDEX IF NOT EXISTS expenses_date_idx ON expenses(date);
CREATE INDEX IF NOT EXISTS inventory_date_idx ON inventory_logs(date);
CREATE INDEX IF NOT EXISTS inventory_product_idx ON inventory_logs(product_id, id);
"""


class APIError(Exception):
    def __init__(self, status, message):
        super().__init__(message)
        self.status = status


def fail(message, status=400):
    raise APIError(status, message)


def today():
    return datetime.now(CAMBODIA).date().isoformat()


def timestamp():
    return datetime.now(CAMBODIA).isoformat(timespec="seconds")


def date_value(value, field):
    if not isinstance(value, str) or not re.fullmatch(r"\d{4}-\d{2}-\d{2}", value):
        fail(f"{field} must be YYYY-MM-DD")
    try:
        return date.fromisoformat(value).isoformat()
    except ValueError:
        fail(f"{field} is not a valid date")


def string(value, field, limit=200, required=False):
    if not isinstance(value, str):
        fail(f"{field} must be a string")
    value = value.strip()
    if len(value) > limit or (required and not value):
        fail(f"{field} has an invalid length")
    return value


def integer(value, field, low=0, high=2**63 - 1):
    if type(value) is not int or not low <= value <= high:
        fail(f"{field} must be an integer between {low} and {high}")
    return value


def query_int(value, field):
    if not re.fullmatch(r"[0-9]{1,19}", value):
        fail(f"{field} must be a positive integer")
    return integer(int(value), field, 1)


def decimal_value(value, field):
    if type(value) not in (str, int, float, Decimal):
        fail(f"{field} must be a number")
    raw = str(value).strip()
    if len(raw) > 40:
        fail(f"{field} is too long")
    try:
        result = Decimal(raw)
    except InvalidOperation:
        fail(f"{field} must be a number")
    if not result.is_finite():
        fail(f"{field} must be finite")
    return result


def cents(value, field):
    number = decimal_value(value, field)
    if not 0 <= number <= Decimal(MAX_CENTS) / 100:
        fail(f"{field} is out of range")
    scaled = number * 100
    if scaled != scaled.to_integral_value():
        fail(f"{field} must have at most two decimal places")
    return int(scaled)


def dollars(value):
    sign = "-" if value < 0 else ""
    units, remainder = divmod(abs(value), 100)
    return f"{sign}{units}.{remainder:02d}"


def present(row):
    result = dict(row)
    for key, value in list(result.items()):
        if key.endswith("_cents") and value is not None:
            result[key[:-6]] = dollars(value)
    return result


def choice(value, field, options):
    if not isinstance(value, str) or value not in options:
        fail(f"{field} must be one of: {', '.join(sorted(options))}")
    return value


def round_ratio(numerator, denominator):
    quotient, remainder = divmod(numerator, denominator)
    return quotient + (2 * remainder >= denominator)


def allocate(total, weights):
    """Largest remainder allocation. Input order breaks ties."""
    if total == 0:
        return [0] * len(weights)
    weight_sum = sum(weights)
    portions = [divmod(total * weight, weight_sum) for weight in weights]
    result = [quotient for quotient, _ in portions]
    ranked = sorted(range(len(weights)), key=lambda i: -portions[i][1])
    for i in ranked[:total - sum(result)]:
        result[i] += 1
    return result


def connect(path):
    db = sqlite3.connect(path, timeout=10, isolation_level=None)
    db.row_factory = sqlite3.Row
    db.execute("PRAGMA foreign_keys = ON")
    return db


@contextmanager
def transaction(db, write=False):
    db.execute("BEGIN IMMEDIATE" if write else "BEGIN")
    try:
        yield
        db.commit()
    except BaseException:
        db.rollback()
        raise


def find(db, table, record_id):
    # Table names come only from internal route definitions.
    row = db.execute(f"SELECT * FROM {table} WHERE id = ?", (record_id,)).fetchone()
    if row is None:
        fail("Record not found", 404)
    return row


def insert(db, table, values):
    columns = ", ".join(values)
    placeholders = ", ".join("?" for _ in values)
    return db.execute(
        f"INSERT INTO {table} ({columns}) VALUES ({placeholders})",
        tuple(values.values()),
    ).lastrowid


def update(db, table, record_id, values):
    if values:
        assignments = ", ".join(f"{key} = ?" for key in values)
        db.execute(
            f"UPDATE {table} SET {assignments} WHERE id = ?",
            (*values.values(), record_id),
        )


def category_fields(data):
    return {
        "name": string(data.get("name"), "name", required=True),
        "description": string(data.get("description", ""), "description", 4000),
    }


def product_fields(db, data):
    category_id = integer(data.get("category_id"), "category_id", 1)
    find(db, "categories", category_id)
    return {
        "sku": string(data.get("sku"), "sku", 80, required=True),
        "name": string(data.get("name"), "name", required=True),
        "category_id": category_id,
        "description": string(data.get("description", ""), "description", 4000),
        "sale_price_cents": cents(data.get("sale_price"), "sale_price"),
        "low_stock_threshold": integer(
            data.get("low_stock_threshold", 0), "low_stock_threshold", 0, MAX_QUANTITY
        ),
    }


def expense_fields(data):
    amount = cents(data.get("amount"), "amount")
    if amount == 0:
        fail("amount must be greater than zero")
    return {
        "date": date_value(data.get("date", today()), "date"),
        "category": choice(data.get("category"), "category", EXPENSE_CATEGORIES),
        "amount_cents": amount,
        "description": string(data.get("description", ""), "description", 4000),
    }


PRODUCT_QUERY = """
SELECT p.*, c.name AS category_name
FROM products p JOIN categories c ON c.id = p.category_id
"""


def product_view(row):
    stock = row["stock"]
    unit_cost = round_ratio(row["stock_value_cents"], stock) if stock else 0
    return present({
        **dict(row),
        "avg_cost_cents": unit_cost,
        "low_stock": stock <= row["low_stock_threshold"],
    })


def products(db, params):
    sql = PRODUCT_QUERY + " WHERE 1 = 1"
    args = []
    if "category_id" in params:
        sql += " AND p.category_id = ?"
        args.append(query_int(params["category_id"], "category_id"))
    if params.get("q"):
        term = params["q"].replace("\\", "\\\\").replace("%", "\\%").replace("_", "\\_")
        sql += """ AND (p.sku LIKE ? ESCAPE '\\' OR p.name LIKE ? ESCAPE '\\'
                        OR p.description LIKE ? ESCAPE '\\')"""
        args.extend([f"%{term}%"] * 3)
    return [product_view(row) for row in db.execute(sql + " ORDER BY p.id", args)]


def product_detail(db, product_id):
    row = db.execute(PRODUCT_QUERY + " WHERE p.id = ?", (product_id,)).fetchone()
    if row is None:
        fail("Record not found", 404)
    return product_view(row)


def date_filter(params, column="date"):
    clauses = []
    args = []
    for key, operator in (("start", ">="), ("end", "<=")):
        if key in params:
            clauses.append(f"{column} {operator} ?")
            args.append(date_value(params[key], key))
    if "start" in params and "end" in params and params["start"] > params["end"]:
        fail("start must be on or before end")
    return clauses, args


def where(clauses):
    return " WHERE " + " AND ".join(clauses) if clauses else ""


def list_records(db, table, params):
    clauses, args = date_filter(params)
    if table == "sales_orders" and "status" in params:
        clauses.append("status = ?")
        args.append(choice(params["status"], "status", {"completed", "voided"}))
    return [
        present(row)
        for row in db.execute(
            f"SELECT * FROM {table}" + where(clauses) + " ORDER BY date DESC, id DESC",
            args,
        )
    ]


def order_detail(db, kind, order_id):
    order = present(find(db, f"{kind}_orders", order_id))
    order["items"] = [
        present(row)
        for row in db.execute(
            f"SELECT * FROM {kind}_items WHERE order_id = ? ORDER BY id",
            (order_id,),
        )
    ]
    return order


def order_items(db, data):
    items = data.get("items")
    if not isinstance(items, list) or not 1 <= len(items) <= 200:
        fail("items must contain between 1 and 200 lines")
    for item in items:
        if not isinstance(item, dict):
            fail("Each item must be an object")
        product_id = integer(item.get("product_id"), "product_id", 1)
        quantity = integer(item.get("quantity"), "quantity", 1, MAX_QUANTITY)
        product = db.execute(
            PRODUCT_QUERY + " WHERE p.id = ?", (product_id,)
        ).fetchone()
        if product is None:
            fail(f"Product {product_id} not found", 404)
        yield item, product, quantity


def order_fields(data):
    return {
        "date": date_value(data.get("date", today()), "date"),
        "note": string(data.get("note", ""), "note", 4000),
    }


def line_fields(product, quantity):
    return {
        "product_id": product["id"],
        "sku": product["sku"],
        "product_name": product["name"],
        "quantity": quantity,
    }


def move_stock(db, product_id, quantity_delta, value_delta, kind, order_id, day):
    product = find(db, "products", product_id)
    stock = product["stock"] + quantity_delta
    value = product["stock_value_cents"] + value_delta
    if stock < 0:
        fail(f"Insufficient stock for SKU {product['sku']}", 409)
    if not 0 <= value <= MAX_STOCK_VALUE:
        fail(f"Stock value out of range for SKU {product['sku']}", 409)
    update(db, "products", product_id, {"stock": stock, "stock_value_cents": value})
    insert(db, "inventory_logs", {
        "product_id": product_id,
        "date": day,
        "created_at": timestamp(),
        "kind": kind,
        "reference_id": order_id,
        "quantity_delta": quantity_delta,
        "stock_after": stock,
        "value_delta_cents": value_delta,
        "stock_value_after_cents": value,
    })


def create_purchase(db, data):
    fields = order_fields(data)
    shipping = cents(data.get("shipping", 0), "shipping")
    other = cents(data.get("other_fee", 0), "other_fee")
    allocation = choice(data.get("allocation", "amount"), "allocation", {"amount", "quantity"})
    lines = []
    for item, product, quantity in order_items(db, data):
        unit = cents(item.get("unit_cost"), "unit_cost")
        lines.append({
            **line_fields(product, quantity),
            "unit_cost_cents": unit,
            "subtotal_cents": unit * quantity,
        })
    subtotal = sum(line["subtotal_cents"] for line in lines)
    # A zero-value order uses quantity weights for any incoming fees.
    if allocation == "amount" and subtotal:
        weights = [line["subtotal_cents"] for line in lines]
    else:
        weights = [line["quantity"] for line in lines]
    fees = allocate(shipping + other, weights)
    order_id = insert(db, "purchase_orders", {
        **fields,
        "supplier": string(data.get("supplier", ""), "supplier"),
        "allocation": allocation,
        "subtotal_cents": subtotal,
        "shipping_cents": shipping,
        "other_fee_cents": other,
        "total_cents": subtotal + shipping + other,
    })
    for line, fee in zip(lines, fees):
        landed = line["subtotal_cents"] + fee
        insert(db, "purchase_items", {
            **line, "order_id": order_id, "allocated_fee_cents": fee,
            "landed_cost_cents": landed,
        })
        move_stock(db, line["product_id"], line["quantity"], landed,
                   "purchase", order_id, fields["date"])
    return order_detail(db, "purchase", order_id)


def create_sale(db, data):
    fields = order_fields(data)
    method = choice(data.get("payment_method"), "payment_method", PAYMENT_METHODS)
    discount = cents(data.get("discount", 0), "discount")
    delivery = cents(data.get("delivery_fee", 0), "delivery_fee")
    lines = []
    for item, product, quantity in order_items(db, data):
        unit = (
            cents(item["unit_price"], "unit_price")
            if "unit_price" in item else product["sale_price_cents"]
        )
        lines.append({
            **line_fields(product, quantity),
            "category_id": product["category_id"],
            "category_name": product["category_name"],
            "unit_price_cents": unit,
            "subtotal_cents": unit * quantity,
        })
    subtotal = sum(line["subtotal_cents"] for line in lines)
    if discount > subtotal:
        fail("discount cannot exceed the merchandise subtotal")
    shares = allocate(discount, [line["subtotal_cents"] for line in lines])
    order_id = insert(db, "sales_orders", {
        **fields,
        "payment_method": method,
        "subtotal_cents": subtotal,
        "discount_cents": discount,
        "delivery_fee_cents": delivery,
        "total_cents": subtotal - discount + delivery,
        "cogs_cents": 0,
    })
    total_cost = 0
    for line, share in zip(lines, shares):
        product_id, quantity = line["product_id"], line["quantity"]
        stock = find(db, "products", product_id)
        if quantity > stock["stock"]:
            fail(f"Insufficient stock for SKU {line['sku']}", 409)
        cost = round_ratio(stock["stock_value_cents"] * quantity, stock["stock"])
        insert(db, "sales_items", {
            **line, "order_id": order_id, "discount_cents": share,
            "revenue_cents": line["subtotal_cents"] - share, "cogs_cents": cost,
        })
        move_stock(db, product_id, -quantity, -cost, "sale", order_id, fields["date"])
        total_cost += cost
    update(db, "sales_orders", order_id, {"cogs_cents": total_cost})
    return order_detail(db, "sales", order_id)


def void_sale(db, order_id, data):
    order = order_detail(db, "sales", order_id)
    if order["status"] == "voided":
        return order
    reason = string(data.get("reason", ""), "reason", 4000)
    voided_at = timestamp()
    for line in order["items"]:
        move_stock(db, line["product_id"], line["quantity"], line["cogs_cents"],
                   "sale_void", order_id, voided_at[:10])
    update(db, "sales_orders", order_id, {
        "status": "voided",
        "voided_at": voided_at,
        "void_reason": reason,
    })
    return order_detail(db, "sales", order_id)


def inventory_summary(db):
    items = products(db, {})
    low_stock = [item for item in items if item["low_stock"]]
    return present({
        "product_count": len(items),
        "total_units": sum(item["stock"] for item in items),
        "total_value_cents": sum(item["stock_value_cents"] for item in items),
        "low_stock_count": len(low_stock),
        "low_stock_items": low_stock,
        "items": items,
    })


def inventory_logs(db, params):
    clauses, args = date_filter(params, "l.date")
    if "product_id" in params:
        clauses.append("l.product_id = ?")
        args.append(query_int(params["product_id"], "product_id"))
    return [
        present(row)
        for row in db.execute(
            "SELECT l.*, p.sku, p.name AS product_name "
            "FROM inventory_logs l JOIN products p ON p.id = l.product_id"
            + where(clauses) + " ORDER BY l.id DESC",
            args,
        )
    ]


def metrics(revenue, cost, rate, delivery=None, expenses=None):
    gross = revenue - cost
    margin = Decimal(gross) * 100 / revenue if revenue else None
    result = {
        "revenue_cents": revenue,
        "cogs_cents": cost,
        "gross_profit_cents": gross,
        "gross_margin_pct": (
            str(margin.quantize(Decimal("0.01"), rounding=ROUND_HALF_UP))
            if margin is not None else None
        ),
    }
    if delivery is not None:
        result["delivery_fee_cents"] = delivery
        result["merchandise_revenue_cents"] = revenue - delivery
    if expenses is not None:
        result["expenses_cents"] = expenses
        result["net_profit_cents"] = gross - expenses
    if rate is not None:
        result["khr"] = {
            key[:-6]: int(
                (Decimal(value) * rate / 100).to_integral_value(rounding=ROUND_HALF_UP)
            )
            for key, value in result.items() if key.endswith("_cents")
        }
    return present(result)


def report_summary(db, params):
    group = choice(params.get("group_by", "day"), "group_by", {"day", "month"})
    rate = None
    if "rate" in params:
        rate = decimal_value(params["rate"], "rate")
        if not Decimal("0.000001") <= rate <= Decimal("1000000"):
            fail("rate is out of range")
    clauses, args = date_filter(params)
    sales_where = where([*clauses, "status = 'completed'"])
    expense_where = where(clauses)
    periods = {}

    def period(day):
        key = day if group == "day" else day[:7]
        return periods.setdefault(key, {
            "revenue": 0, "cost": 0, "delivery": 0, "expenses": 0, "sale_count": 0,
        })

    for row in db.execute(
        "SELECT date, total_cents, cogs_cents, delivery_fee_cents FROM sales_orders"
        + sales_where, args
    ):
        bucket = period(row["date"])
        bucket["revenue"] += row["total_cents"]
        bucket["cost"] += row["cogs_cents"]
        bucket["delivery"] += row["delivery_fee_cents"]
        bucket["sale_count"] += 1
    for row in db.execute("SELECT date, amount_cents FROM expenses" + expense_where, args):
        period(row["date"])["expenses"] += row["amount_cents"]

    dimensions = {
        "by_category": ("i.category_id", "c.name", "categories", "category_id"),
        "by_product": ("i.product_id", "p.name", "products", "product_id"),
    }
    breakdowns = {}
    for key, (id_sql, name_sql, table, field) in dimensions.items():
        alias = name_sql.split(".")[0]
        rows = db.execute(
            f"""SELECT {id_sql} AS id, {name_sql} AS name, i.quantity,
                       i.revenue_cents, i.cogs_cents
                FROM sales_items i JOIN {table} {alias} ON {alias}.id = {id_sql}
                WHERE i.order_id IN (SELECT id FROM sales_orders{sales_where})
                ORDER BY {id_sql}""",
            args,
        )
        groups = {}
        for row in rows:
            bucket = groups.setdefault(row["id"], [row["name"], 0, 0, 0])
            bucket[1] += row["quantity"]
            bucket[2] += row["revenue_cents"]
            bucket[3] += row["cogs_cents"]
        breakdowns[key] = [
            {field: item_id, "name": name, "quantity": quantity,
             **metrics(revenue, cost, rate)}
            for item_id, (name, quantity, revenue, cost) in groups.items()
        ]

    def totals(bucket):
        return {
            "sale_count": bucket["sale_count"],
            **metrics(bucket["revenue"], bucket["cost"], rate,
                      bucket["delivery"], bucket["expenses"]),
        }

    aggregate = {
        key: sum(bucket[key] for bucket in periods.values())
        for key in ("revenue", "cost", "delivery", "expenses", "sale_count")
    }
    return {
        "currency": "USD",
        "start": params.get("start"),
        "end": params.get("end"),
        "group_by": group,
        "khr_per_usd": format(rate, "f") if rate is not None else None,
        "totals": totals(aggregate),
        "periods": [{"period": key, **totals(periods[key])} for key in sorted(periods)],
        **breakdowns,
    }


EXPORT_COLUMNS = {
    "products": """id sku name category_id category_name description sale_price_cents
        sale_price stock stock_value_cents stock_value avg_cost_cents avg_cost
        low_stock_threshold low_stock""",
    "purchases": """order_id date supplier note allocation shipping_cents other_fee_cents
        order_subtotal_cents order_total_cents line_id product_id sku product_name quantity
        unit_cost_cents subtotal_cents allocated_fee_cents landed_cost_cents""",
    "sales": """order_id date payment_method status note voided_at void_reason
        order_subtotal_cents order_discount_cents delivery_fee_cents order_total_cents
        order_cogs_cents line_id product_id sku product_name category_id category_name
        quantity unit_price_cents subtotal_cents discount_cents revenue_cents cogs_cents""",
    "expenses": "id date category amount_cents amount description",
    "inventory_logs": """id product_id sku product_name date created_at kind reference_id
        quantity_delta stock_after value_delta_cents stock_value_after_cents""",
}


def csv_cell(value):
    # Prevent spreadsheet formula evaluation in text fields.
    if isinstance(value, str) and (
        value.lstrip().startswith(("=", "+", "-", "@"))
        or value.startswith(("\t", "\r", "\n"))
    ):
        if not re.fullmatch(r"-[0-9]+\.[0-9]{2}", value):
            return "'" + value
    return value


def export_csv(db, name):
    if name not in EXPORT_COLUMNS:
        fail("Export not found", 404)
    if name == "products":
        rows = products(db, {})
    elif name == "inventory_logs":
        rows = inventory_logs(db, {})
    elif name == "expenses":
        rows = list_records(db, "expenses", {})
    else:
        kind = "purchase" if name == "purchases" else "sales"
        rows = db.execute(f"""
            SELECT o.*, i.*, o.id AS order_id, i.id AS line_id,
                   o.subtotal_cents AS order_subtotal_cents,
                   o.total_cents AS order_total_cents
                   {', o.discount_cents AS order_discount_cents, o.cogs_cents AS order_cogs_cents,'
                     ' i.discount_cents AS line_discount_cents, i.cogs_cents AS line_cogs_cents'
                     if name == 'sales' else ''}
                   , i.subtotal_cents AS line_subtotal_cents
            FROM {kind}_orders o JOIN {kind}_items i ON i.order_id = o.id
            ORDER BY o.id, i.id
        """)
        rows = (
            {**dict(row), "subtotal_cents": row["line_subtotal_cents"],
             **({"discount_cents": row["line_discount_cents"],
                 "cogs_cents": row["line_cogs_cents"]} if name == "sales" else {})}
            for row in rows
        )
    output = io.StringIO(newline="")
    writer = csv.writer(output)
    columns = EXPORT_COLUMNS[name].split()
    writer.writerow(columns)
    for row in rows:
        writer.writerow([csv_cell(row.get(column)) for column in columns])
    return output.getvalue().encode("utf-8-sig")


CRUD_TABLES = {
    "categories": "categories",
    "products": "products",
    "expenses": "expenses",
}


def crud(db, method, resource, record_id, params, data):
    table = CRUD_TABLES[resource]
    if method == "GET" and record_id is None:
        if resource == "products":
            return 200, {"items": products(db, params)}
        if resource == "expenses":
            return 200, {"items": list_records(db, table, params)}
        return 200, {"items": [dict(row) for row in db.execute(
            "SELECT * FROM categories ORDER BY name, id"
        )]}

    if record_id is not None:
        original = find(db, table, record_id)
        if method == "GET":
            result = product_detail(db, record_id) if resource == "products" else present(original)
            return 200, result
        if method == "DELETE":
            db.execute(f"DELETE FROM {table} WHERE id = ?", (record_id,))
            return 204, None
        if method not in {"PATCH", "PUT"}:
            fail("Method not allowed", 405)
        if method == "PATCH":
            data = {**present(original), **data}
    elif method != "POST":
        fail("Method not allowed", 405)

    if resource == "products":
        fields = product_fields(db, data)
    elif resource == "categories":
        fields = category_fields(data)
    else:
        fields = expense_fields(data)
    if record_id is None:
        record_id = insert(db, table, fields)
        status = 201
    else:
        update(db, table, record_id, fields)
        status = 200
    result = product_detail(db, record_id) if resource == "products" else present(
        find(db, table, record_id)
    )
    return status, result


def route(db, method, path, params, data):
    if method == "GET":
        if path == "/api/inventory/summary":
            return 200, inventory_summary(db)
        if path == "/api/inventory/logs":
            return 200, {"items": inventory_logs(db, params)}
        if path == "/api/reports/summary":
            return 200, report_summary(db, params)

    match = re.fullmatch(r"/api/(categories|products|expenses|purchases|sales)(?:/([0-9]+))?", path)
    if match:
        resource, raw_id = match.groups()
        record_id = query_int(raw_id, "id") if raw_id is not None else None
        if resource in CRUD_TABLES:
            return crud(db, method, resource, record_id, params, data)
        kind = "purchase" if resource == "purchases" else "sales"
        if method == "GET":
            if record_id is not None:
                return 200, order_detail(db, kind, record_id)
            return 200, {"items": list_records(db, f"{kind}_orders", params)}
        if method == "POST" and record_id is None:
            return 201, create_purchase(db, data) if kind == "purchase" else create_sale(db, data)
        fail("Method not allowed", 405)

    match = re.fullmatch(r"/api/sales/([0-9]+)/void", path)
    if match:
        if method != "POST":
            fail("Method not allowed", 405)
        return 200, void_sale(db, query_int(match[1], "id"), data)
    fail("Endpoint not found", 404)


def seed(db):
    categories = {}
    for name in ("手冲器具", "滤纸耗材", "炉具", "研磨器具", "称量工具"):
        categories[name] = insert(db, "categories", category_fields({"name": name}))
    catalog = [
        ("KH-DRIP-01", "手冲滤杯套装", "手冲器具", "滤杯、分享壶和量勺", "19.90", "9.30", 12),
        ("KH-PAPER-02", "锥形滤纸 100 张", "滤纸耗材", "适用 02 号锥形滤杯", "4.50", "1.80", 30),
        ("KH-MOKA-03", "三杯份摩卡壶", "炉具", "铝制炉上咖啡壶", "22.00", "10.40", 10),
        ("KH-GRIND-01", "手摇磨豆机", "研磨器具", "可调研磨刻度", "36.00", "18.00", 8),
        ("KH-SCALE-01", "计时电子秤", "称量工具", "支持计时及 0.1 克称量", "17.50", "7.60", 5),
    ]
    items = []
    for sku, name, category, description, price, cost, qty in catalog:
        product_id = insert(db, "products", product_fields(db, {
            "sku": sku, "name": name, "category_id": categories[category],
            "description": description, "sale_price": price, "low_stock_threshold": 3,
        }))
        items.append({"product_id": product_id, "quantity": qty, "unit_cost": cost})

    first_day = (datetime.now(CAMBODIA).date() - timedelta(days=3)).isoformat()
    create_purchase(db, {
        "date": first_day, "supplier": "金边咖啡器具批发（演示）",
        "allocation": "amount", "shipping": "8.00", "other_fee": "2.00", "items": items,
    })
    create_purchase(db, {
        "date": today(), "supplier": "金边咖啡器具批发（演示）",
        "allocation": "quantity", "shipping": "2.40",
        "items": [{**items[1], "quantity": 10, "unit_cost": "2.00"}],
    })
    create_sale(db, {
        "date": first_day, "payment_method": "aba", "discount": "1.00",
        "items": [{"product_id": items[0]["product_id"], "quantity": 1}],
    })
    create_sale(db, {
        "payment_method": "khqr", "delivery_fee": "1.50",
        "items": [
            {"product_id": items[1]["product_id"], "quantity": 2},
            {"product_id": items[4]["product_id"], "quantity": 2},
        ],
    })
    insert(db, "expenses", expense_fields({
        "category": "packaging", "amount": "3.50", "description": "纸盒和缓冲纸（演示）",
    }))


def initialize(path, with_seed):
    db = connect(path)
    try:
        db.execute("PRAGMA journal_mode = WAL")
        db.executescript(SCHEMA)
        with transaction(db, write=True):
            version = db.execute("PRAGMA user_version").fetchone()[0]
            tables = (*CRUD_TABLES.values(), "purchase_orders", "sales_orders", "inventory_logs")
            empty = all(
                db.execute(f"SELECT 1 FROM {table} LIMIT 1").fetchone() is None
                for table in tables
            )
            if version == 0 and with_seed and empty:
                seed(db)
            if version == 0:
                db.execute("PRAGMA user_version = 1")
    finally:
        db.close()


class Handler(BaseHTTPRequestHandler):
    def reply(self, status, payload=b"", content_type=None, headers=None):
        self.send_response(status)
        self.send_header("Access-Control-Allow-Origin", self.server.cors_origin)
        self.send_header("Access-Control-Allow-Methods", "GET, HEAD, POST, PATCH, PUT, DELETE, OPTIONS")
        self.send_header("Access-Control-Allow-Headers", "Content-Type")
        self.send_header("Access-Control-Expose-Headers", "Content-Disposition")
        self.send_header("X-Content-Type-Options", "nosniff")
        if content_type:
            self.send_header("Content-Type", content_type)
        if status != 204:
            self.send_header("Content-Length", str(len(payload)))
        for key, value in (headers or {}).items():
            self.send_header(key, value)
        self.end_headers()
        if payload and self.command != "HEAD":
            self.wfile.write(payload)

    def reply_json(self, status, payload):
        content = json.dumps(payload, ensure_ascii=False).encode("utf-8")
        self.reply(status, content, "application/json; charset=utf-8")

    def json_body(self):
        raw_length = self.headers.get("Content-Length", "0")
        if not re.fullmatch(r"[0-9]{1,10}", raw_length):
            fail("Invalid Content-Length")
        length = int(raw_length)
        if length > 1_000_000:
            fail("Request body is too large", 413)
        if not length:
            return {}
        try:
            payload = json.loads(self.rfile.read(length).decode("utf-8"), parse_float=Decimal)
        except (ValueError, RecursionError):
            fail("Invalid JSON")
        if not isinstance(payload, dict):
            fail("JSON body must be an object")
        return payload

    def static_file(self, path):
        root = ROOT / "static"
        relative = path.lstrip("/")
        if relative.startswith("static/"):
            relative = relative[len("static/"):]
        target = (root / (relative or "index.html")).resolve()
        if not target.is_relative_to(root.resolve()):
            fail("File not found", 404)
        if not target.is_file():
            fail("Static file not found", 404)
        content_type = mimetypes.guess_type(target.name)[0] or "application/octet-stream"
        self.reply(200, target.read_bytes(), content_type)

    def handle_request(self):
        db = None
        try:
            url = urlsplit(self.path)
            path = unquote(url.path).rstrip("/") or "/"
            if "\x00" in path:
                fail("Invalid path")
            method = "GET" if self.command == "HEAD" else self.command
            if path != "/api" and not path.startswith("/api/"):
                if method != "GET":
                    fail("Method not allowed", 405)
                self.static_file(path)
                return
            params = {
                key: values[-1]
                for key, values in parse_qs(
                    url.query, keep_blank_values=True, max_num_fields=50
                ).items()
            }
            mutating = method in {"POST", "PATCH", "PUT", "DELETE"}
            data = self.json_body() if method in {"POST", "PATCH", "PUT"} else {}
            db = connect(self.server.db_path)
            export = re.fullmatch(r"/api/export/([a-z_]+)\.csv", path)
            if export and method == "GET":
                with transaction(db):
                    content = export_csv(db, export[1])
                self.reply(200, content, "text/csv; charset=utf-8", {
                    "Content-Disposition": f'attachment; filename="{export[1]}.csv"',
                })
                return
            with transaction(db, write=mutating):
                status, result = route(db, method, path, params, data)
            if status == 204:
                self.reply(status)
            else:
                self.reply_json(status, result)
        except APIError as error:
            self.reply_json(error.status, {"error": str(error)})
        except sqlite3.IntegrityError as error:
            if "FOREIGN KEY" in str(error):
                message = "Record is referenced by other records"
            elif "UNIQUE" in str(error):
                message = "A record with that name or SKU already exists"
            else:
                message = "Record conflicts with a database constraint"
            self.reply_json(409, {"error": message})
        except sqlite3.OperationalError as error:
            if "locked" in str(error) or "busy" in str(error):
                self.reply_json(503, {"error": "Database busy. Retry the request."})
            else:
                self.log_error("%s", error)
                self.reply_json(500, {"error": "Database operation failed"})
        except ValueError:
            self.reply_json(400, {"error": "Invalid request"})
        except (BrokenPipeError, ConnectionResetError):
            return
        except Exception as error:
            self.log_error("%s", error)
            self.reply_json(500, {"error": "Internal server error"})
        finally:
            if db is not None:
                db.close()

    def do_OPTIONS(self):
        self.reply(204)

    do_GET = do_HEAD = do_POST = do_PATCH = do_PUT = do_DELETE = handle_request


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--host", default="127.0.0.1")
    parser.add_argument("--port", default=8000, type=int)
    parser.add_argument("--db", default=ROOT / "pos.sqlite3", type=Path)
    parser.add_argument("--cors-origin", default="*")
    parser.add_argument("--no-seed", action="store_true")
    args = parser.parse_args()
    initialize(args.db, with_seed=not args.no_seed)
    with ThreadingHTTPServer((args.host, args.port), Handler) as server:
        server.db_path = os.fspath(args.db)
        server.cors_origin = args.cors_origin
        print(f"POS API: http://{args.host}:{server.server_port}", flush=True)
        try:
            server.serve_forever()
        except KeyboardInterrupt:
            pass


if __name__ == "__main__":
    main()