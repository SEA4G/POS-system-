/* PosStore — dual-mode data engine: backend API (pos_server.py) or localStorage fallback */
(() => {
  const CFG_KEY = 'pos.cfg', DB_KEY = 'pos.db.v1';
  const tr = (k, ...a) => (typeof t === 'function' ? t(k, ...a) : k);
  const fail = (k, ...a) => { const e = new Error(tr(k, ...a)); e.key = k; throw e; };
  const N = v => (v === '' || v == null || !isFinite(+v) ? 0 : +v);
  const r2 = n => Math.round((N(n) + Number.EPSILON) * 100) / 100;
  const r4 = n => Math.round((N(n) + Number.EPSILON) * 10000) / 10000;
  const today = () => new Date().toLocaleDateString('sv');
  const nowTs = () => new Date().toLocaleString('sv').slice(0, 19);
  const addDays = (d, n) => { const x = new Date(d + 'T00:00:00'); x.setDate(x.getDate() + n); return x.toLocaleDateString('sv'); };
  const list = (r, k) => (Array.isArray(r) ? r : (r && (r[k] || r.items || r.data || r.rows)) || []);
  const getCfg = () => { try { return JSON.parse(localStorage.getItem(CFG_KEY)) || {}; } catch { return {}; } };

  /* ---------- shared helpers ---------- */
  function allocate(items, fee, mode) {
    const subs = items.map(i => r2(N(i.quantity) * N(i.unit_cost)));
    const base = mode === 'quantity' ? items.map(i => N(i.quantity)) : subs;
    const tot = base.reduce((a, b) => a + b, 0);
    let left = r2(fee);
    return items.map((i, k) => {
      const w = tot ? base[k] / tot : 1 / items.length;
      const f = k === items.length - 1 ? left : r2(N(fee) * w);
      left = r2(left - f);
      const q = N(i.quantity);
      return { ...i, subtotal: subs[k], allocated_fee: f, landed_unit_cost: q ? r4((subs[k] + f) / q) : 0 };
    });
  }
  const csvCell = v => { const s = String(v ?? ''); return /[",\n\r]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s; };
  const toCsv = (head, rows) => [head, ...rows].map(r => r.map(csvCell).join(',')).join('\r\n');
  function saveBlob(blob, filename) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob); a.download = filename;
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  }

  /* ---------- API adapter ---------- */
  let base = '';
  async function req(method, path, body) {
    let res;
    try {
      res = await fetch(base + path, { method, headers: body ? { 'Content-Type': 'application/json' } : {}, body: body ? JSON.stringify(body) : undefined });
    } catch { fail('errNetwork'); }
    const ct = res.headers.get('content-type') || '';
    const data = res.status === 204 ? null : ct.includes('json') ? await res.json() : await res.text();
    if (!res.ok) {
      const m = data && (data.detail || data.error || data.message);
      throw new Error(typeof m === 'string' ? m : Array.isArray(m) ? m.map(x => x.msg || JSON.stringify(x)).join('; ') : (typeof data === 'string' && data) || `HTTP ${res.status}`);
    }
    return data;
  }
  const qs = q => { const p = new URLSearchParams(); Object.entries(q || {}).forEach(([k, v]) => v !== '' && v != null && p.set(k, v)); const s = p.toString(); return s ? '?' + s : ''; };
  const api = {
    categories: () => req('GET', '/api/categories').then(r => list(r, 'categories')),
    addCategory: d => req('POST', '/api/categories', d),
    updCategory: (id, d) => req('PATCH', `/api/categories/${id}`, d),
    delCategory: id => req('DELETE', `/api/categories/${id}`),
    products: () => req('GET', '/api/products').then(r => list(r, 'products')),
    addProduct: d => req('POST', '/api/products', d),
    updProduct: (id, d) => req('PATCH', `/api/products/${id}`, d),
    delProduct: id => req('DELETE', `/api/products/${id}`),
    purchases: () => req('GET', '/api/purchases').then(r => list(r, 'purchases')),
    addPurchase: d => req('POST', '/api/purchases', d),
    sales: () => req('GET', '/api/sales').then(r => list(r, 'sales')),
    addSale: d => req('POST', '/api/sales', d),
    voidSale: (id, reason) => req('POST', `/api/sales/${id}/void`, { reason: reason || '' }),
    expenses: () => req('GET', '/api/expenses').then(r => list(r, 'expenses')),
    addExpense: d => req('POST', '/api/expenses', d),
    delExpense: id => req('DELETE', `/api/expenses/${id}`),
    invSummary: () => req('GET', '/api/inventory/summary'),
    invLogs: () => req('GET', '/api/inventory/logs').then(r => list(r, 'logs')),
    report: q => req('GET', '/api/reports/summary' + qs(q)),
    async download(name, q) {
      let res;
      try { res = await fetch(base + `/api/export/${name}.csv` + qs(q)); } catch { fail('errNetwork'); }
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      saveBlob(await res.blob(), `${name}_${today()}.csv`);
    },
  };

  /* ---------- Local engine ---------- */
  let db;
  const save = () => localStorage.setItem(DB_KEY, JSON.stringify(db));
  const nid = k => (db.seq[k] = (db.seq[k] || 0) + 1);
  const emptyDb = () => ({ version: 1, seq: {}, categories: [], products: [], purchases: [], sales: [], expenses: [], logs: [] });
  const findP = id => db.products.find(p => p.id == id) || fail('errNotFound');
  const catName = id => (db.categories.find(c => c.id == id) || {}).name || '';
  const money = (v, label) => { const n = v === '' || v == null ? 0 : +v; if (!isFinite(n) || n < 0 || Math.abs(n * 100 - Math.round(n * 100)) > 1e-6) fail('errNumber', tr(label)); return r2(n); };
  const need = (v, label) => { const s = String(v ?? '').trim(); if (!s) fail('errRequired', tr(label)); return s; };
  const pview = p => ({ ...p, category_name: catName(p.category_id), value: r2(p.stock * p.avg_cost) });
  const log = (p, kind, ref, qty, value, ts) => db.logs.push({ id: nid('logs'), created_at: ts || nowTs(), product_id: p.id, sku: p.sku, name: p.name, kind, ref_id: ref, qty_delta: qty, stock_after: p.stock, value_delta: r2(value) });
  const commit = fn => { const snap = JSON.stringify(db); try { const r = fn(); save(); return Promise.resolve(JSON.parse(JSON.stringify(r ?? null))); } catch (e) { db = JSON.parse(snap); return Promise.reject(e); } };
  const inRange = (d, q) => (!q.start || d >= q.start) && (!q.end || d <= q.end);

  const local = {
    categories: () => commit(() => db.categories.map(c => ({ ...c, product_count: db.products.filter(p => p.category_id == c.id).length }))),
    addCategory: d => commit(() => {
      const name = need(d.name, 'name');
      if (db.categories.some(c => c.name === name)) fail('errDup');
      const c = { id: nid('categories'), name, description: String(d.description || '').trim() };
      db.categories.push(c); return c;
    }),
    updCategory: (id, d) => commit(() => {
      const c = db.categories.find(x => x.id == id) || fail('errNotFound');
      if (d.name != null) { const n = need(d.name, 'name'); if (db.categories.some(x => x.name === n && x.id != id)) fail('errDup'); c.name = n; }
      if (d.description != null) c.description = String(d.description).trim();
      return c;
    }),
    delCategory: id => commit(() => {
      if (db.products.some(p => p.category_id == id)) fail('errRef');
      db.categories = db.categories.filter(c => c.id != id); return { ok: true };
    }),
    products: () => commit(() => db.products.map(pview)),
    addProduct: d => commit(() => {
      const sku = need(d.sku, 'sku'), name = need(d.name, 'name');
      if (!db.categories.some(c => c.id == d.category_id)) fail('selectCategory');
      if (db.products.some(p => p.sku === sku)) fail('errDup');
      const p = { id: nid('products'), sku, name, category_id: +d.category_id, sale_price: money(d.sale_price, 'salePrice'), description: String(d.description || '').trim(), low_stock_threshold: Math.floor(N(d.low_stock_threshold)), stock: 0, avg_cost: 0 };
      db.products.push(p); return pview(p);
    }),
    updProduct: (id, d) => commit(() => {
      const p = findP(id);
      if (d.sku != null) { const s = need(d.sku, 'sku'); if (db.products.some(x => x.sku === s && x.id != id)) fail('errDup'); p.sku = s; }
      if (d.name != null) p.name = need(d.name, 'name');
      if (d.category_id != null) { if (!db.categories.some(c => c.id == d.category_id)) fail('selectCategory'); p.category_id = +d.category_id; }
      if (d.sale_price != null) p.sale_price = money(d.sale_price, 'salePrice');
      if (d.description != null) p.description = String(d.description).trim();
      if (d.low_stock_threshold != null) p.low_stock_threshold = Math.floor(N(d.low_stock_threshold));
      return pview(p);
    }),
    delProduct: id => commit(() => {
      const used = db.logs.some(l => l.product_id == id) || db.sales.some(s => s.items.some(i => i.product_id == id)) || db.purchases.some(s => s.items.some(i => i.product_id == id));
      if (used) fail('errRef');
      db.products = db.products.filter(p => p.id != id); return { ok: true };
    }),
    purchases: () => commit(() => [...db.purchases].reverse()),
    addPurchase: d => commit(() => {
      const raw = (d.items || []).filter(i => i.product_id && N(i.quantity) > 0);
      if (!raw.length) fail('errLines');
      raw.forEach(i => { findP(i.product_id); if (!Number.isInteger(+i.quantity)) fail('errNumber', tr('qty')); money(i.unit_cost, 'unitCost'); });
      const shipping = money(d.shipping, 'shipping'), other_fee = money(d.other_fee, 'otherFee');
      const allocation = d.allocation === 'quantity' ? 'quantity' : 'amount';
      const date = d.date || today(), id = nid('purchases'), ts = date + nowTs().slice(10);
      const items = allocate(raw.map(i => ({ product_id: +i.product_id, quantity: +i.quantity, unit_cost: r2(i.unit_cost) })), shipping + other_fee, allocation).map(i => {
        const p = findP(i.product_id), val = i.subtotal + i.allocated_fee;
        p.avg_cost = r4((p.stock * p.avg_cost + val) / (p.stock + i.quantity));
        p.stock += i.quantity;
        log(p, 'purchase', id, i.quantity, val, ts);
        return { ...i, sku: p.sku, name: p.name };
      });
      const subtotal = r2(items.reduce((a, i) => a + i.subtotal, 0)), fee_total = r2(shipping + other_fee);
      const po = { id, date, supplier: String(d.supplier || '').trim(), allocation, shipping, other_fee, subtotal, fee_total, total: r2(subtotal + fee_total), note: String(d.note || '').trim(), created_at: ts, items };
      db.purchases.push(po); return po;
    }),
    sales: () => commit(() => [...db.sales].reverse()),
    addSale: d => commit(() => {
      const raw = (d.items || []).filter(i => i.product_id && N(i.quantity) > 0);
      if (!raw.length) fail('errLines');
      const want = {};
      raw.forEach(i => { if (!Number.isInteger(+i.quantity)) fail('errNumber', tr('qty')); want[i.product_id] = (want[i.product_id] || 0) + +i.quantity; });
      Object.entries(want).forEach(([pid, q]) => { const p = findP(pid); if (p.stock < q) fail('errStock', `${p.name} (${p.stock})`); });
      const id = nid('sales'), date = d.date || today(), ts = d.date && d.date !== today() ? d.date + ' 12:00:00' : nowTs();
      const items = raw.map(i => {
        const p = findP(i.product_id), q = +i.quantity, price = i.unit_price == null ? p.sale_price : money(i.unit_price, 'price');
        const unit_cost = p.avg_cost;
        p.stock -= q; log(p, 'sale', id, -q, -q * unit_cost, ts);
        return { product_id: p.id, sku: p.sku, name: p.name, category_id: p.category_id, quantity: q, unit_price: price, line_total: r2(q * price), unit_cost, cogs: r2(q * unit_cost) };
      });
      const subtotal = r2(items.reduce((a, i) => a + i.line_total, 0)), discount = money(d.discount, 'discount'), delivery_fee = money(d.delivery_fee, 'delivery');
      if (discount > subtotal) fail('errDiscount');
      const s = { id, date, created_at: ts, payment_method: d.payment_method || 'cash', subtotal, discount, delivery_fee, total: r2(subtotal - discount + delivery_fee), cogs: r2(items.reduce((a, i) => a + i.cogs, 0)), status: 'completed', note: String(d.note || '').trim(), items };
      db.sales.push(s); return s;
    }),
    voidSale: (id, reason) => commit(() => {
      const s = db.sales.find(x => x.id == id) || fail('errNotFound');
      if (s.status === 'voided') return s;
      s.items.forEach(i => {
        const p = findP(i.product_id);
        p.avg_cost = r4((p.stock * p.avg_cost + i.quantity * i.unit_cost) / (p.stock + i.quantity));
        p.stock += i.quantity; log(p, 'sale_void', s.id, i.quantity, i.quantity * i.unit_cost);
      });
      Object.assign(s, { status: 'voided', void_reason: String(reason || ''), voided_at: nowTs() });
      return s;
    }),
    expenses: q => commit(() => db.expenses.filter(e => inRange(e.date, q || {})).sort((a, b) => b.date.localeCompare(a.date) || b.id - a.id)),
    addExpense: d => commit(() => {
      const amount = money(d.amount, 'amount'); if (amount <= 0) fail('errAmount');
      const e = { id: nid('expenses'), date: d.date || today(), category: d.category || 'misc', amount, description: String(d.description || '').trim() };
      db.expenses.push(e); return e;
    }),
    delExpense: id => commit(() => { db.expenses = db.expenses.filter(e => e.id != id); return { ok: true }; }),
    invSummary: () => commit(() => {
      const items = db.products.map(pview);
      return { sku_count: items.length, total_units: items.reduce((a, p) => a + p.stock, 0), total_value: r2(items.reduce((a, p) => a + p.value, 0)), low_stock_count: items.filter(p => p.stock <= p.low_stock_threshold).length, items };
    }),
    invLogs: () => commit(() => [...db.logs].reverse()),
    report: (q = {}) => commit(() => {
      if (q.start && q.end && q.start > q.end) fail('errDate');
      const gb = q.group_by === 'month' ? 'month' : 'day', key = d => (gb === 'month' ? d.slice(0, 7) : d);
      const B = {}, bucket = k => B[k] || (B[k] = { period: k, revenue: 0, cogs: 0, gross_profit: 0, expenses: 0, net_profit: 0, sale_count: 0 });
      if (q.start && q.end) for (let d = q.start, n = 0; d <= q.end && n < 800; d = addDays(d, 1), n++) bucket(key(d));
      const C = {}, P = {}, add = (M, k, name, qty, rev, cogs) => { const o = M[k] || (M[k] = { name, qty: 0, revenue: 0, cogs: 0 }); o.qty += qty; o.revenue += rev; o.cogs += cogs; };
      db.sales.filter(s => s.status === 'completed' && inRange(s.date, q)).forEach(s => {
        const b = bucket(key(s.date)); b.revenue += s.total; b.cogs += s.cogs; b.sale_count++;
        const f = s.subtotal ? 1 - s.discount / s.subtotal : 1;
        s.items.forEach(i => {
          const p = db.products.find(x => x.id == i.product_id), cid = p ? p.category_id : i.category_id;
          add(C, cid, catName(cid) || '-', i.quantity, i.line_total * f, i.cogs);
          add(P, i.product_id, `${i.sku} ${i.name}`, i.quantity, i.line_total * f, i.cogs);
        });
      });
      const exps = db.expenses.filter(e => inRange(e.date, q));
      exps.forEach(e => { bucket(key(e.date)).expenses += e.amount; });
      const fin = o => { o.revenue = r2(o.revenue); o.cogs = r2(o.cogs); o.gross_profit = r2(o.revenue - o.cogs); o.gross_margin = o.revenue ? r4(o.gross_profit / o.revenue) : 0; if ('expenses' in o) { o.expenses = r2(o.expenses); o.net_profit = r2(o.gross_profit - o.expenses); } return o; };
      const series = Object.values(B).sort((a, b) => a.period.localeCompare(b.period)).map(fin);
      const totals = fin(series.reduce((a, s) => { ['revenue', 'cogs', 'expenses', 'sale_count'].forEach(k => (a[k] += s[k])); return a; }, { revenue: 0, cogs: 0, expenses: 0, sale_count: 0 }));
      const sortRev = M => Object.values(M).map(fin).sort((a, b) => b.revenue - a.revenue);
      return { start: q.start || null, end: q.end || null, group_by: gb, rate: N(q.rate) || null, totals, series, by_category: sortRev(C), by_product: sortRev(P) };
    }),
    async download(name, q = {}) {
      let csv;
      const sales = () => db.sales.filter(s => inRange(s.date, q));
      if (name === 'sales') csv = toCsv(['sale_id', 'date', 'created_at', 'status', 'payment_method', 'sku', 'name', 'quantity', 'unit_price', 'line_total', 'unit_cost', 'cogs', 'subtotal', 'discount', 'delivery_fee', 'order_total', 'note'],
        sales().flatMap(s => s.items.map(i => [s.id, s.date, s.created_at, s.status, s.payment_method, i.sku, i.name, i.quantity, i.unit_price, i.line_total, i.unit_cost, i.cogs, s.subtotal, s.discount, s.delivery_fee, s.total, s.note])));
      else if (name === 'purchases') csv = toCsv(['purchase_id', 'date', 'supplier', 'allocation', 'sku', 'name', 'quantity', 'unit_cost', 'subtotal', 'allocated_fee', 'landed_unit_cost', 'shipping', 'other_fee', 'order_total', 'note'],
        db.purchases.filter(p => inRange(p.date, q)).flatMap(p => p.items.map(i => [p.id, p.date, p.supplier, p.allocation, i.sku, i.name, i.quantity, i.unit_cost, i.subtotal, i.allocated_fee, i.landed_unit_cost, p.shipping, p.other_fee, p.total, p.note])));
      else if (name === 'expenses') csv = toCsv(['id', 'date', 'category', 'amount', 'description'], db.expenses.filter(e => inRange(e.date, q)).map(e => [e.id, e.date, e.category, e.amount, e.description]));
      else if (name === 'products') csv = toCsv(['sku', 'name', 'category', 'sale_price', 'avg_cost', 'stock', 'low_stock_threshold', 'value', 'description'], db.products.map(pview).map(p => [p.sku, p.name, p.category_name, p.sale_price, p.avg_cost, p.stock, p.low_stock_threshold, p.value, p.description]));
      else if (name === 'inventory_logs') csv = toCsv(['created_at', 'sku', 'name', 'kind', 'ref_id', 'qty_delta', 'stock_after', 'value_delta'], db.logs.map(l => [l.created_at, l.sku, l.name, l.kind, l.ref_id, l.qty_delta, l.stock_after, l.value_delta]));
      else if (name === 'report') { const r = await local.report(q); csv = toCsv(['period', 'revenue', 'cogs', 'gross_profit', 'expenses', 'net_profit', 'sale_count'], [...r.series, { ...r.totals, period: 'TOTAL' }].map(s => [s.period, s.revenue, s.cogs, s.gross_profit, s.expenses, s.net_profit, s.sale_count])); }
      else fail('errNotFound');
      saveBlob(new Blob(['﻿' + csv], { type: 'text/csv;charset=utf-8' }), `${name}_${today()}.csv`);
    },
  };

  function seed() {
    db = emptyDb();
    const C = {};
    [['手冲器具 Pour-over', 'Drippers, kettles, filters'], ['磨豆机 Grinders', 'Hand & electric grinders'], ['咖啡豆 Beans', 'Cambodian single origin'], ['配件 Accessories', 'Scales, moka pots, phin']]
      .forEach(([n, d], i) => { C[i] = nid('categories'); db.categories.push({ id: C[i], name: n, description: d }); });
    const prods = [
      ['PO-001', 'Ceramic Cone Dripper 02', 0, 14.5, 'Ceramic, 1-4 cups', 3, 6.2],
      ['PO-002', 'Gooseneck Kettle 600ml', 0, 32, 'Stainless steel', 2, 15.5],
      ['PO-003', 'Paper Filters 100pcs', 0, 4.5, 'Cone 02 size', 10, 1.6],
      ['GR-001', 'Hand Grinder Steel Burr', 1, 45, '38mm conical burr', 2, 21],
      ['GR-002', 'Electric Burr Grinder', 1, 89, '40 settings', 1, 52],
      ['BN-001', 'Mondulkiri Robusta 250g', 2, 7.5, 'Dark roast, chocolate notes', 8, 3.1],
      ['BN-002', 'Ratanakiri Arabica 250g', 2, 9.8, 'Medium roast, fruity', 8, 4.2],
      ['AC-001', 'Digital Scale 0.1g + Timer', 3, 19, 'USB rechargeable', 2, 8.4],
      ['AC-002', 'Moka Pot 3-cup', 3, 24, 'Aluminium stovetop', 2, 11],
      ['AC-003', 'Phin Filter Stainless', 3, 5.5, 'Single-cup drip', 5, 1.9],
    ];
    prods.forEach(([sku, name, ci, price, desc, thr]) => db.products.push({ id: nid('products'), sku, name, category_id: C[ci], sale_price: price, description: desc, low_stock_threshold: thr, stock: 0, avg_cost: 0 }));
    const T = today(), d0 = addDays(T, -45);
    const ids = db.products.map(p => p.id);
    local.addPurchase({ date: d0, supplier: 'Phnom Penh Coffee Supply', allocation: 'amount', shipping: 18, other_fee: 6, note: 'Demo opening stock',
      items: prods.map((p, k) => ({ product_id: ids[k], quantity: [12, 6, 40, 6, 3, 30, 30, 6, 6, 20][k], unit_cost: p[6] })) });
    local.addPurchase({ date: addDays(T, -20), supplier: 'Mondulkiri Farm Co-op', allocation: 'quantity', shipping: 5, other_fee: 0, items: [{ product_id: ids[5], quantity: 20, unit_cost: 3.3 }, { product_id: ids[6], quantity: 15, unit_cost: 4.4 }] });
    let seedN = 7; const rnd = n => (seedN = (seedN * 9301 + 49297) % 233280) % n;
    const pays = ['cash', 'aba', 'khqr', 'transfer'];
    for (let d = -40; d <= 0; d++) {
      const n = rnd(3);
      for (let j = 0; j < n; j++) {
        const items = [];
        for (let k = 0, m = 1 + rnd(2); k < m; k++) {
          const p = db.products[rnd(ids.length)];
          if (p.stock > 1 && !items.some(i => i.product_id === p.id)) items.push({ product_id: p.id, quantity: 1 + rnd(2), unit_price: p.sale_price });
        }
        if (items.length) local.addSale({ date: addDays(T, d), payment_method: pays[rnd(4)], discount: rnd(5) === 0 ? 1 : 0, delivery_fee: rnd(3) === 0 ? 1.5 : 0, items }).catch(() => {});
      }
      if (d % 10 === 0) local.addExpense({ date: addDays(T, d), category: ['advertising', 'packaging', 'misc'][rnd(3)], amount: 5 + rnd(20), description: 'Demo expense' });
    }
    const last = db.sales[db.sales.length - 1];
    if (last) local.voidSale(last.id, 'Demo void');
    save();
  }
  function loadDb() {
    try { db = JSON.parse(localStorage.getItem(DB_KEY)); } catch { db = null; }
    if (!db || !Array.isArray(db.products)) seed();
  }

  /* ---------- public facade ---------- */
  const Store = {
    mode: null, allocate, today, addDays, r2,
    getConfig: getCfg,
    setConfig: c => localStorage.setItem(CFG_KEY, JSON.stringify({ ...getCfg(), ...c })),
    async init() {
      const c = getCfg();
      base = String(c.apiBase || '').trim().replace(/\/+$/, '');
      let ok = false;
      if (!c.forceLocal && (base || /^https?:$/.test(location.protocol))) {
        const ctl = new AbortController(), tm = setTimeout(() => ctl.abort(), 2500);
        try {
          const r = await fetch(base + '/api/categories', { signal: ctl.signal, headers: { Accept: 'application/json' } });
          ok = r.ok && (r.headers.get('content-type') || '').includes('json');
          if (ok) await r.json();
        } catch { ok = false; }
        clearTimeout(tm);
      }
      this.mode = ok ? 'api' : 'local';
      if (!ok) loadDb();
      const impl = ok ? api : local;
      Object.keys(api).forEach(k => (this[k] = (...a) => impl[k](...a)));
      return this.mode;
    },
    exportBackup() {
      if (this.mode !== 'local') fail('localOnly');
      const json = JSON.stringify({ app: 'coffee-gear-pos', version: 1, exported_at: nowTs(), data: db }, null, 1);
      saveBlob(new Blob([json], { type: 'application/json' }), `pos_backup_${today()}.json`);
    },
    importBackup(text) {
      if (this.mode !== 'local') fail('localOnly');
      let o; try { o = JSON.parse(text); } catch { fail('errFile'); }
      const d = o && (o.data || o);
      if (!d || !['categories', 'products', 'purchases', 'sales', 'expenses', 'logs'].every(k => Array.isArray(d[k]))) fail('errFile');
      db = { ...emptyDb(), ...d, seq: d.seq || {} };
      ['categories', 'products', 'purchases', 'sales', 'expenses', 'logs'].forEach(k => (db.seq[k] = Math.max(db.seq[k] || 0, ...db[k].map(x => +x.id || 0))));
      save();
    },
    resetDemo() { if (this.mode !== 'local') fail('localOnly'); seed(); },
  };
  window.PosStore = Store;
})();
