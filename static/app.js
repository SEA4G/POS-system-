/* UI controller — binds index.html to window.PosStore */
(() => {
  const S = window.PosStore;
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = v => String(v ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const g = (o, ...k) => { for (const x of k) if (o && o[x] != null) return o[x]; };
  const N = v => (isFinite(+v) ? +v : 0);
  const PAYS = ['cash', 'aba', 'khqr', 'transfer'];
  const st = { rate: N(localStorage.getItem('pos.rate')) || 4100, khr: localStorage.getItem('pos.khr') === '1', view: 'pos', cat: 'all', q: '', pay: 'cash', cart: new Map(), cats: [], prods: [], lines: [] };

  /* ---------- formatting ---------- */
  const usd = v => (N(v) < 0 ? '-$' : '$') + Math.abs(N(v)).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
  const riel = v => '៛' + (Math.round(N(v) * st.rate / 100) * 100).toLocaleString('en-US');
  const money = v => usd(v) + (st.khr ? `<span class="khr">${riel(v)}</span>` : '');
  const pct = v => (N(v) * 100).toFixed(1) + '%';
  const empty = (cols, msg = t('noData')) => `<tr><td colspan="${cols}" class="empty">${esc(msg)}</td></tr>`;
  const stockOf = p => N(g(p, 'stock', 'stock_qty', 'quantity', 'on_hand', 'qty'));
  const costOf = p => N(g(p, 'avg_cost', 'average_cost', 'cost'));
  const thrOf = p => N(g(p, 'low_stock_threshold', 'threshold'));
  const catOf = p => g(p, 'category_name') || (st.cats.find(c => c.id == p.category_id) || {}).name || '';
  const prodBy = id => st.prods.find(p => p.id == id);
  const stTag = p => { const s = stockOf(p); return s <= 0 ? `<span class="tag bad">${t('outOfStock')}</span>` : s <= thrOf(p) ? `<span class="tag low">${t('lowStock')}</span>` : `<span class="tag ok">${t('ok')}</span>`; };
  const itemName = i => g(i, 'name', 'product_name') || (prodBy(i.product_id) || {}).name || '#' + i.product_id;
  const saleTs = s => g(s, 'created_at', 'date') || '';

  let toastT;
  function toast(msg, bad) {
    const el = $('#toast'); el.textContent = msg; el.className = bad ? 'err' : ''; el.style.display = 'block';
    clearTimeout(toastT); toastT = setTimeout(() => (el.style.display = 'none'), bad ? 4000 : 2200);
  }
  async function run(fn, okMsg) {
    try { const r = await fn(); if (okMsg) toast(okMsg); return r ?? true; }
    catch (e) { console.error(e); toast(e.message || t('errNetwork'), true); return false; }
  }
  function modal(html) { $('#modalBody').innerHTML = html; $('#modal').classList.add('on'); }
  const closeModal = () => $('#modal').classList.remove('on');
  $('#modal').addEventListener('click', e => { if (e.target.id === 'modal' || e.target.closest('[data-close]')) closeModal(); });
  document.addEventListener('keydown', e => e.key === 'Escape' && closeModal());

  async function loadBase() {
    const [c, p] = await Promise.all([S.categories(), S.products()]);
    st.cats = c; st.prods = p;
  }

  /* ---------- header ---------- */
  function renderHeader() {
    $('#shopTitle').textContent = localStorage.getItem('pos.shop') || t('appName');
    const b = $('#modeBadge'); b.className = 'badge ' + S.mode;
    b.textContent = t(S.mode === 'api' ? 'modeApi' : 'modeLocal'); b.title = t(S.mode === 'api' ? 'apiHint' : 'modeHint');
  }
  $('#langSel').innerHTML = Object.keys(I18N).map(k => `<option value="${k}">${esc(I18N[k]._name)}</option>`).join('');
  $('#langSel').value = LANG;
  $('#langSel').onchange = e => setLang(e.target.value);
  $('#khrToggle').checked = st.khr;
  $('#khrToggle').onchange = e => { st.khr = e.target.checked; localStorage.setItem('pos.khr', st.khr ? '1' : '0'); render(); };
  $('#rateInput').value = st.rate;
  $('#rateInput').onchange = e => { st.rate = N(e.target.value) || 4100; e.target.value = st.rate; localStorage.setItem('pos.rate', st.rate); render(); };
  document.addEventListener('langchange', () => { renderHeader(); render(); });

  $('#settingsBtn').onclick = () => {
    const c = S.getConfig(), loc = S.mode === 'local';
    modal(`<h3>${t('settings')}</h3>
      <div class="form">
        <label class="wide"><span>${t('shopName')}</span><input id="setShop" value="${esc(localStorage.getItem('pos.shop') || '')}" placeholder="${esc(t('appName'))}"></label>
        <label class="wide"><span>${t('apiBase')}</span><input id="setApi" value="${esc(c.apiBase || '')}" placeholder="http://127.0.0.1:8000"></label>
        <label class="wide" style="flex-direction:row;align-items:center"><input type="checkbox" id="setLocal" style="width:auto" ${c.forceLocal ? 'checked' : ''}> ${t('forceLocal')}</label>
      </div>
      <p class="hint">${esc(t(loc ? 'modeHint' : 'apiHint'))}</p>
      <div class="row" style="margin-top:10px"><button class="btn pri" id="setSave">${t('reconnect')}</button><button class="btn" data-close>${t('close')}</button></div>
      <h3 style="margin-top:18px">${t('backup')}</h3>
      <div class="row">
        <button class="btn" id="bkExp" ${loc ? '' : 'disabled'}>${t('backupExport')}</button>
        <button class="btn" id="bkImp" ${loc ? '' : 'disabled'}>${t('backupImport')}</button>
        <button class="btn dan" id="bkReset" ${loc ? '' : 'disabled'}>${t('resetDemo')}</button>
      </div>${loc ? '' : `<p class="hint">${t('localOnly')}</p>`}`);
    $('#setSave').onclick = async () => {
      const shop = $('#setShop').value.trim();
      shop ? localStorage.setItem('pos.shop', shop) : localStorage.removeItem('pos.shop');
      S.setConfig({ apiBase: $('#setApi').value.trim(), forceLocal: $('#setLocal').checked });
      closeModal(); await boot();
    };
    $('#bkExp').onclick = () => run(() => S.exportBackup());
    $('#bkImp').onclick = () => $('#importFile').click();
    $('#bkReset').onclick = async () => { if (confirm(t('confirmReset')) && await run(() => S.resetDemo(), t('saved'))) { closeModal(); await refreshAll(); } };
  };
  $('#importFile').onchange = async e => {
    const f = e.target.files[0]; e.target.value = '';
    if (!f || !confirm(t('confirmImport'))) return;
    if (await run(async () => S.importBackup(await f.text()), t('imported'))) { closeModal(); await refreshAll(); }
  };

  /* ---------- navigation ---------- */
  $('#nav').onclick = e => {
    const b = e.target.closest('button[data-view]'); if (!b) return;
    st.view = b.dataset.view;
    $$('#nav button').forEach(x => x.classList.toggle('on', x === b));
    $$('.view').forEach(v => v.classList.toggle('on', v.id === 'view-' + st.view));
    refreshAll();
  };
  async function refreshAll() { await run(loadBase); render(); }
  function render() {
    ({ pos: renderPos, catalog: renderCatalog, purchase: renderPurchase, inventory: renderInventory, reports: renderReports })[st.view]();
  }

  /* ---------- POS ---------- */
  function renderPos() {
    $('#catChips').innerHTML = [{ id: 'all', name: t('all') }, ...st.cats].map(c => `<button class="chip ${String(st.cat) === String(c.id) ? 'on' : ''}" data-cat="${c.id}">${esc(c.name)}</button>`).join('');
    renderGrid(); renderCart(); renderRecent();
    $('#payMethods').innerHTML = PAYS.map(p => `<label class="${p === st.pay ? 'on' : ''}"><input type="radio" name="pay" value="${p}" ${p === st.pay ? 'checked' : ''}>${t('pay_' + p)}</label>`).join('');
  }
  function renderGrid() {
    const q = st.q.toLowerCase();
    const list = st.prods.filter(p => (st.cat === 'all' || p.category_id == st.cat) && (!q || [p.sku, p.name, p.description].join(' ').toLowerCase().includes(q)));
    $('#productGrid').innerHTML = list.map(p => {
      const s = stockOf(p);
      return `<button class="pcard ${s <= 0 ? 'dis' : ''}" data-pid="${p.id}"><span class="nm">${esc(p.name)}</span><span class="ds">${esc(p.description || '')}</span><span class="muted">${esc(p.sku)} · ${t('stock')}: ${s} ${s <= thrOf(p) ? stTag(p) : ''}</span><span class="pr">${money(p.sale_price)}</span></button>`;
    }).join('') || `<div class="empty">${t('noData')}</div>`;
  }
  $('#catChips').onclick = e => { const b = e.target.closest('[data-cat]'); if (b) { st.cat = b.dataset.cat; renderPos(); } };
  $('#posSearch').oninput = e => { st.q = e.target.value; renderGrid(); };
  $('#productGrid').onclick = e => {
    const b = e.target.closest('[data-pid]'); if (!b) return;
    const p = prodBy(b.dataset.pid), cur = st.cart.get(p.id) || 0;
    if (cur + 1 > stockOf(p)) return toast(t('errStock', `${p.name} (${stockOf(p)})`), true);
    st.cart.set(p.id, cur + 1); renderCart();
  };
  function cartCalc() {
    const sub = [...st.cart].reduce((a, [id, q]) => a + q * N((prodBy(id) || {}).sale_price), 0);
    const disc = N($('#discountInput').value), del = N($('#deliveryInput').value);
    return { sub, disc, del, total: Math.max(0, sub - disc + del) };
  }
  function renderCart() {
    $('#cartLines').innerHTML = [...st.cart].map(([id, q]) => {
      const p = prodBy(id); if (!p) return '';
      return `<div class="cl" data-id="${id}"><div><div>${esc(p.name)}</div><div class="muted">${usd(p.sale_price)} · ${t('stock')} ${stockOf(p)}</div></div>
        <div class="qty"><button data-d="-1">−</button><input value="${q}" type="number" min="0" step="1"><button data-d="1">+</button></div><div class="n" style="text-align:right">${money(q * p.sale_price)}</div></div>`;
    }).join('') || `<div class="empty">${t('emptyCart')}</div>`;
    renderTotals();
  }
  function renderTotals() {
    const c = cartCalc();
    $('#cartTotals').innerHTML = `<div class="tot"><span>${t('subtotal')}</span><span>${money(c.sub)}</span></div>
      ${c.disc ? `<div class="tot"><span>${t('discount')}</span><span>-${money(c.disc)}</span></div>` : ''}
      ${c.del ? `<div class="tot"><span>${t('delivery')}</span><span>${money(c.del)}</span></div>` : ''}
      <div class="tot big"><span>${t('total')}</span><span>${usd(c.total)}<span class="khr">${riel(c.total)}</span></span></div>`;
    $('#checkoutBtn').disabled = !st.cart.size;
  }
  function setQty(id, q) {
    const p = prodBy(id); q = Math.max(0, Math.floor(N(q)));
    if (q > stockOf(p)) { toast(t('errStock', `${p.name} (${stockOf(p)})`), true); q = stockOf(p); }
    q ? st.cart.set(p.id, q) : st.cart.delete(p.id); renderCart();
  }
  $('#cartLines').onclick = e => { const b = e.target.closest('[data-d]'); if (b) { const id = b.closest('.cl').dataset.id; setQty(id, (st.cart.get(prodBy(id).id) || 0) + +b.dataset.d); } };
  $('#cartLines').onchange = e => { if (e.target.matches('input')) setQty(e.target.closest('.cl').dataset.id, e.target.value); };
  $('#discountInput').oninput = renderTotals; $('#deliveryInput').oninput = renderTotals;
  $('#payMethods').onchange = e => { st.pay = e.target.value; $$('#payMethods label').forEach(l => l.classList.toggle('on', l.querySelector('input').checked)); };
  $('#clearCartBtn').onclick = () => { st.cart.clear(); renderCart(); };
  $('#checkoutBtn').onclick = async () => {
    const c = cartCalc();
    if (c.disc > c.sub) return toast(t('errDiscount'), true);
    const btn = $('#checkoutBtn'); btn.disabled = true;
    const sale = await run(() => S.addSale({ items: [...st.cart].map(([product_id, quantity]) => ({ product_id, quantity, unit_price: N(prodBy(product_id).sale_price) })), payment_method: st.pay, discount: c.disc, delivery_fee: c.del, date: S.today(), note: $('#noteInput').value.trim() }), t('saleDone'));
    btn.disabled = false;
    if (!sale) return;
    st.cart.clear(); ['#discountInput', '#deliveryInput', '#noteInput'].forEach(s => ($(s).value = ''));
    await refreshAll();
    showReceipt(sale.items ? sale : (await S.sales()).find(s => s.id == g(sale, 'id', 'sale_id')) || sale);
  };
  async function renderRecent() {
    const sales = await run(() => S.sales()); if (!sales) return;
    $('#recentTable').innerHTML = sales.slice(0, 20).map(s => {
      const vd = s.status === 'voided';
      return `<tr class="${vd ? 'vd' : ''}"><td>#${s.id}</td><td>${esc(saleTs(s))}</td><td>${t('pay_' + s.payment_method)}</td><td class="n">${money(s.total)}</td><td>${vd ? `<span class="tag bad">${t('voided')}</span>` : `<span class="tag ok">${t('completed')}</span>`}</td>
        <td><button class="btn sm" data-view-sale="${s.id}">${t('view')}</button> ${vd ? '' : `<button class="btn sm dan" data-void="${s.id}">${t('void')}</button>`}</td></tr>`;
    }).join('') || empty(6);
    st.sales = sales;
  }
  $('#recentTable').onclick = async e => {
    const v = e.target.closest('[data-view-sale]'), d = e.target.closest('[data-void]');
    if (v) showReceipt(st.sales.find(s => s.id == v.dataset.viewSale));
    if (d) {
      const id = d.dataset.void; if (!confirm(t('confirmVoid', id))) return;
      const reason = prompt(t('voidReason'), ''); if (reason === null) return;
      if (await run(() => S.voidSale(id, reason), t('voidDone'))) refreshAll();
    }
  };
  function showReceipt(s) {
    if (!s) return;
    const items = s.items || [];
    modal(`<div class="receipt" id="receipt"><h4>${esc(localStorage.getItem('pos.shop') || t('appName'))}</h4><div class="c">${t('receipt')} #${s.id}</div>
      <div class="c muted">${esc(saleTs(s))}</div>${s.status === 'voided' ? `<div class="c"><b>** ${t('voided')} **</b></div>` : ''}<hr>
      <table><thead><tr><th>${t('items')}</th><th class="n">${t('qty')}</th><th class="n">${t('amount')}</th></tr></thead><tbody>
      ${items.map(i => `<tr><td>${esc(itemName(i))}<br><span class="muted">@ ${usd(i.unit_price)}</span></td><td class="n">${i.quantity}</td><td class="n">${usd(g(i, 'line_total') ?? i.quantity * i.unit_price)}</td></tr>`).join('')}</tbody></table><hr>
      <div class="tot"><span>${t('subtotal')}</span><span>${usd(s.subtotal)}</span></div>
      ${N(s.discount) ? `<div class="tot"><span>${t('discount')}</span><span>-${usd(s.discount)}</span></div>` : ''}
      ${N(s.delivery_fee) ? `<div class="tot"><span>${t('delivery')}</span><span>${usd(s.delivery_fee)}</span></div>` : ''}
      <div class="tot" style="font-weight:700;font-size:16px"><span>${t('total')}</span><span>${usd(s.total)}</span></div>
      <div class="tot"><span>${t('khrEq')}</span><span>${riel(s.total)}</span></div>
      <div class="tot"><span>${t('payment')}</span><span>${t('pay_' + s.payment_method)}</span></div>
      ${s.note ? `<div class="muted">${t('note')}: ${esc(s.note)}</div>` : ''}<hr><div class="c">${t('thanks')}</div></div>
      <div class="row" style="margin-top:12px"><button class="btn pri" onclick="window.print()">${t('print')}</button><button class="btn" data-close>${t('close')}</button></div>`);
  }

  /* ---------- Catalog ---------- */
  function renderCatalog() {
    $('#catTable').innerHTML = st.cats.map(c => `<tr><td>${esc(c.name)}</td><td>${esc(c.description || '')}</td><td class="n">${g(c, 'product_count') ?? st.prods.filter(p => p.category_id == c.id).length}</td>
      <td><button class="btn sm" data-ecat="${c.id}">${t('edit')}</button> <button class="btn sm dan" data-dcat="${c.id}">${t('delete')}</button></td></tr>`).join('') || empty(4);
    const sel = $('#prodForm [name=category_id]'), cur = sel.value;
    sel.innerHTML = `<option value="">${t('selectCategory')}</option>` + st.cats.map(c => `<option value="${c.id}">${esc(c.name)}</option>`).join('');
    sel.value = cur;
    $('#prodTable').innerHTML = st.prods.map(p => `<tr><td>${esc(p.sku)}</td><td>${esc(p.name)}</td><td>${esc(catOf(p))}</td><td>${esc(p.description || '')}</td><td class="n">${money(p.sale_price)}</td><td class="n">${money(costOf(p))}</td><td class="n">${stockOf(p)}</td><td class="n">${thrOf(p)}</td>
      <td><button class="btn sm" data-eprod="${p.id}">${t('edit')}</button> <button class="btn sm dan" data-dprod="${p.id}">${t('delete')}</button></td></tr>`).join('') || empty(9);
    $('#catFormTitle').textContent = t($('#catForm [name=id]').value ? 'editCategory' : 'addCategory');
    $('#prodFormTitle').textContent = t($('#prodForm [name=id]').value ? 'editProduct' : 'addProduct');
  }
  const formData = f => Object.fromEntries(new FormData(f));
  const resetForm = (f, title, key) => { f.reset(); f.elements.id.value = ''; $(title).textContent = t(key); };
  $('#catForm').onsubmit = async e => {
    e.preventDefault(); const { id, ...d } = formData(e.target);
    if (await run(() => (id ? S.updCategory(id, d) : S.addCategory(d)), t('saved'))) { resetForm(e.target, '#catFormTitle', 'addCategory'); refreshAll(); }
  };
  $('#catCancel').onclick = () => resetForm($('#catForm'), '#catFormTitle', 'addCategory');
  $('#prodForm').onsubmit = async e => {
    e.preventDefault(); const { id, ...d } = formData(e.target);
    Object.assign(d, { category_id: +d.category_id, sale_price: N(d.sale_price), low_stock_threshold: Math.floor(N(d.low_stock_threshold)) });
    if (await run(() => (id ? S.updProduct(id, d) : S.addProduct(d)), t('saved'))) { resetForm(e.target, '#prodFormTitle', 'addProduct'); refreshAll(); }
  };
  $('#prodCancel').onclick = () => resetForm($('#prodForm'), '#prodFormTitle', 'addProduct');
  $('#view-catalog').addEventListener('click', async e => {
    const b = e.target.closest('[data-ecat],[data-dcat],[data-eprod],[data-dprod]'); if (!b) return;
    const ds = b.dataset;
    if (ds.ecat) { const c = st.cats.find(x => x.id == ds.ecat), f = $('#catForm'); ['id', 'name', 'description'].forEach(k => (f.elements[k].value = c[k] ?? '')); $('#catFormTitle').textContent = t('editCategory'); f.scrollIntoView({ behavior: 'smooth' }); }
    if (ds.eprod) { const p = prodBy(ds.eprod), f = $('#prodForm'); ['id', 'sku', 'name', 'category_id', 'sale_price', 'description', 'low_stock_threshold'].forEach(k => (f.elements[k].value = p[k] ?? '')); $('#prodFormTitle').textContent = t('editProduct'); f.scrollIntoView({ behavior: 'smooth' }); }
    if (ds.dcat) { const c = st.cats.find(x => x.id == ds.dcat); if (confirm(t('confirmDelete', c.name)) && await run(() => S.delCategory(c.id), t('deleted'))) refreshAll(); }
    if (ds.dprod) { const p = prodBy(ds.dprod); if (confirm(t('confirmDelete', p.name)) && await run(() => S.delProduct(p.id), t('deleted'))) refreshAll(); }
  });

  /* ---------- Purchasing ---------- */
  const pf = $('#purForm');
  const newLine = () => ({ product_id: '', quantity: 1, unit_cost: '' });
  function renderPurchase() {
    if (!pf.elements.date.value) pf.elements.date.value = S.today();
    if (!st.lines.length) st.lines.push(newLine());
    renderPurLines(); renderPurHistory();
  }
  function renderPurLines() {
    const opts = `<option value="">${t('selectProduct')}</option>` + st.prods.map(p => `<option value="${p.id}">${esc(p.sku)} · ${esc(p.name)}</option>`).join('');
    $('#purLines').innerHTML = st.lines.map((l, i) => `<tr data-i="${i}"><td><select data-f="product_id">${opts}</select></td>
      <td class="n"><input data-f="quantity" type="number" min="1" step="1" value="${esc(l.quantity)}" style="width:80px"></td>
      <td class="n"><input data-f="unit_cost" type="number" min="0" step="0.01" value="${esc(l.unit_cost)}" style="width:100px"></td>
      <td class="n" data-c="sub"></td><td class="n" data-c="fee"></td><td class="n" data-c="landed"></td><td><button type="button" class="btn sm dan" data-rm="${i}">×</button></td></tr>`).join('');
    $$('#purLines tr').forEach((tr, i) => (tr.querySelector('select').value = st.lines[i].product_id));
    purPreview();
  }
  function purPreview() {
    const fee = N(pf.elements.shipping.value) + N(pf.elements.other_fee.value);
    const valid = st.lines.map((l, i) => ({ ...l, i })).filter(l => l.product_id && N(l.quantity) > 0);
    const alloc = S.allocate(valid, fee, pf.elements.allocation.value);
    $$('#purLines tr').forEach(tr => { tr.querySelectorAll('[data-c]').forEach(td => (td.innerHTML = '')); });
    alloc.forEach(a => {
      const tr = $(`#purLines tr[data-i="${a.i}"]`);
      tr.querySelector('[data-c=sub]').innerHTML = money(a.subtotal);
      tr.querySelector('[data-c=fee]').innerHTML = money(a.allocated_fee);
      tr.querySelector('[data-c=landed]').innerHTML = money(a.landed_unit_cost);
    });
    const sub = alloc.reduce((s, a) => s + a.subtotal, 0);
    $('#purSummary').innerHTML = `${t('subtotal')} <b>${usd(sub)}</b> + ${t('feeTotal')} <b>${usd(fee)}</b> = ${t('landedCost')} <b>${usd(sub + fee)}</b>`;
  }
  $('#purLines').addEventListener('input', e => { const f = e.target.dataset.f; if (!f) return; st.lines[e.target.closest('tr').dataset.i][f] = e.target.value; purPreview(); });
  $('#purLines').addEventListener('change', e => {
    if (e.target.dataset.f !== 'product_id') return;
    const i = e.target.closest('tr').dataset.i, p = prodBy(e.target.value);
    if (p && st.lines[i].unit_cost === '' && costOf(p)) { st.lines[i].unit_cost = costOf(p).toFixed(2); e.target.closest('tr').querySelector('[data-f=unit_cost]').value = st.lines[i].unit_cost; }
    purPreview();
  });
  $('#purLines').addEventListener('click', e => { const b = e.target.closest('[data-rm]'); if (b) { st.lines.splice(+b.dataset.rm, 1); if (!st.lines.length) st.lines.push(newLine()); renderPurLines(); } });
  $('#addLineBtn').onclick = () => { st.lines.push(newLine()); renderPurLines(); };
  ['shipping', 'other_fee', 'allocation'].forEach(n => pf.elements[n].addEventListener('input', purPreview));
  pf.onsubmit = async e => {
    e.preventDefault();
    const d = formData(pf);
    const items = st.lines.filter(l => l.product_id && N(l.quantity) > 0).map(l => ({ product_id: +l.product_id, quantity: Math.floor(N(l.quantity)), unit_cost: N(l.unit_cost) }));
    if (!items.length) return toast(t('errLines'), true);
    if (await run(() => S.addPurchase({ items, shipping: N(d.shipping), other_fee: N(d.other_fee), allocation: d.allocation, supplier: d.supplier, date: d.date, note: d.note }), t('purchaseDone'))) {
      pf.reset(); pf.elements.date.value = S.today(); st.lines = [newLine()]; refreshAll();
    }
  };
  async function renderPurHistory() {
    const list = await run(() => S.purchases()); if (!list) return;
    st.purchases = list;
    $('#purHistory').innerHTML = list.map(p => {
      const sub = g(p, 'subtotal') ?? (p.items || []).reduce((a, i) => a + i.quantity * i.unit_cost, 0), fee = g(p, 'fee_total') ?? N(p.shipping) + N(p.other_fee);
      return `<tr><td>#${p.id}</td><td>${esc(p.date)}</td><td>${esc(p.supplier || '')}</td><td>${t(p.allocation === 'quantity' ? 'allocQty' : 'allocAmount')}</td><td class="n">${money(sub)}</td><td class="n">${money(fee)}</td><td class="n">${money(g(p, 'total') ?? sub + fee)}</td><td><button type="button" class="btn sm" data-vp="${p.id}">${t('view')}</button></td></tr>`;
    }).join('') || empty(8);
  }
  $('#purHistory').onclick = e => {
    const b = e.target.closest('[data-vp]'); if (!b) return;
    const p = st.purchases.find(x => x.id == b.dataset.vp);
    modal(`<h3>${t('purchaseHistory')} #${p.id}</h3><p class="muted">${esc(p.date)} · ${esc(p.supplier || '')} · ${t('shipping')} ${usd(p.shipping)} · ${t('otherFee')} ${usd(p.other_fee)}</p>
      <div class="tw"><table><thead><tr><th>${t('products')}</th><th class="n">${t('qty')}</th><th class="n">${t('unitCost')}</th><th class="n">${t('allocatedFee')}</th><th class="n">${t('landedUnit')}</th></tr></thead><tbody>
      ${(p.items || []).map(i => `<tr><td>${esc(itemName(i))}</td><td class="n">${i.quantity}</td><td class="n">${usd(i.unit_cost)}</td><td class="n">${usd(g(i, 'allocated_fee'))}</td><td class="n">${usd(g(i, 'landed_unit_cost', 'landed_cost'))}</td></tr>`).join('')}</tbody></table></div>
      ${p.note ? `<p class="muted">${t('note')}: ${esc(p.note)}</p>` : ''}<div class="row" style="margin-top:10px"><button class="btn" data-close>${t('close')}</button></div>`);
  };

  /* ---------- Inventory ---------- */
  async function renderInventory() {
    const [sum, logs] = await Promise.all([run(() => S.invSummary()), run(() => S.invLogs())]);
    const P = st.prods, s = sum || {};
    const low = P.filter(p => stockOf(p) <= thrOf(p));
    const kv = [['totalSku', g(s, 'sku_count', 'total_skus', 'product_count') ?? P.length, ''],
      ['totalUnits', g(s, 'total_units', 'total_qty', 'units') ?? P.reduce((a, p) => a + stockOf(p), 0), ''],
      ['totalValue', money(g(s, 'total_value', 'stock_value', 'value') ?? P.reduce((a, p) => a + stockOf(p) * costOf(p), 0)), ''],
      ['lowCount', g(s, 'low_stock_count', 'low_count') ?? low.length, 'alert']];
    $('#invCards').innerHTML = kv.map(([k, v, c]) => `<div class="kpi ${c}"><div class="k">${t(k)}</div><div class="v">${v}</div></div>`).join('');
    $('#invTable').innerHTML = [...P].sort((a, b) => (stockOf(a) - thrOf(a)) - (stockOf(b) - thrOf(b))).map(p => `<tr><td>${esc(p.sku)}</td><td>${esc(p.name)}</td><td>${esc(catOf(p))}</td><td class="n">${stockOf(p)}</td><td class="n">${thrOf(p)}</td><td class="n">${money(costOf(p))}</td><td class="n">${money(g(p, 'value', 'stock_value') ?? stockOf(p) * costOf(p))}</td><td>${stTag(p)}</td></tr>`).join('') || empty(8);
    $('#logTable').innerHTML = (logs || []).slice(0, 500).map(l => {
      const q = N(g(l, 'qty_delta', 'quantity_delta', 'change', 'qty')), p = prodBy(l.product_id) || {};
      return `<tr><td>${esc(g(l, 'created_at', 'time', 'date'))}</td><td>${esc(g(l, 'sku') || p.sku)}</td><td>${esc(g(l, 'name', 'product_name') || p.name)}</td><td>${t('kind_' + l.kind)}</td><td>${esc(g(l, 'ref_id', 'ref', 'order_id') ?? '')}</td>
        <td class="n" style="color:${q < 0 ? 'var(--bad)' : 'var(--ok)'}">${q > 0 ? '+' : ''}${q}</td><td class="n">${g(l, 'stock_after', 'balance', 'qty_after') ?? ''}</td><td class="n">${money(g(l, 'value_delta', 'amount') ?? 0)}</td></tr>`;
    }).join('') || empty(8);
  }

  /* ---------- Reports ---------- */
  const rq = () => ({ start: $('#repStart').value, end: $('#repEnd').value, group_by: $('#repGroup').value, rate: st.rate });
  function setRange(r) {
    const T = S.today();
    const start = r === 'today' ? T : r === '7' ? S.addDays(T, -6) : r === 'month' ? T.slice(0, 8) + '01' : T.slice(0, 5) + '01-01';
    $('#repStart').value = start; $('#repEnd').value = T; $('#repGroup').value = r === 'year' ? 'month' : 'day';
  }
  $$('[data-range]').forEach(b => (b.onclick = () => { setRange(b.dataset.range); renderReports(); }));
  $('#repQuery').onclick = () => renderReports();
  async function renderReports() {
    if (!$('#repStart').value) setRange('month');
    if (!$('#expForm').elements.date.value) $('#expForm').elements.date.value = S.today();
    const q = rq();
    if (q.start && q.end && q.start > q.end) return toast(t('errDate'), true);
    renderExpenses(q);
    const r = await run(() => S.report(q)); if (!r) return;
    const T = r.totals || r.summary || r;
    const rev = N(g(T, 'revenue')), cogs = N(g(T, 'cogs')), gp = N(g(T, 'gross_profit') ?? rev - cogs), ex = N(g(T, 'expenses', 'expense')), np = N(g(T, 'net_profit') ?? gp - ex);
    const cards = [['revenue', money(rev)], ['cogs', money(cogs)], ['grossProfit', money(gp), gp < 0], ['grossMargin', pct(g(T, 'gross_margin') ?? (rev ? gp / rev : 0))], ['expenses', money(ex)], ['netProfit', money(np), np < 0], ['saleCount', g(T, 'sale_count', 'orders', 'count') ?? 0]];
    $('#repCards').innerHTML = cards.map(([k, v, neg]) => `<div class="kpi ${neg ? 'neg' : ''}"><div class="k">${t(k)}</div><div class="v">${v}</div></div>`).join('');
    drawChart(r.series || r.rows || r.periods || r.groups || []);
    const rowsOf = (arr, nameK) => (arr || []).map(x => {
      const rv = N(x.revenue), cg = N(x.cogs), gp2 = N(g(x, 'gross_profit') ?? rv - cg);
      return `<tr><td>${esc(g(x, ...nameK))}</td><td class="n">${N(g(x, 'qty', 'quantity'))}</td><td class="n">${money(rv)}</td><td class="n">${money(cg)}</td><td class="n">${money(gp2)}</td><td class="n">${pct(g(x, 'gross_margin') ?? (rv ? gp2 / rv : 0))}</td></tr>`;
    }).join('') || empty(6);
    $('#catProfit').innerHTML = rowsOf(r.by_category || r.categories, ['name', 'category', 'category_name']);
    $('#prodProfit').innerHTML = rowsOf(r.by_product || r.products, ['name', 'product_name', 'sku']);
  }
  function drawChart(series) {
    const el = $('#chart');
    if (!series.length) { el.innerHTML = `<div class="empty">${t('noData')}</div>`; return; }
    const pts = series.map(s => ({ k: String(g(s, 'period', 'date', 'label', 'key')), rev: N(s.revenue), net: N(g(s, 'net_profit') ?? N(s.revenue) - N(s.cogs) - N(s.expenses)) }));
    const W = Math.max(el.clientWidth || 600, pts.length * 26 + 70), H = 260, L = 60, R = 10, TP = 12, B = 30;
    const max = Math.max(1, ...pts.map(p => Math.max(p.rev, p.net))), min = Math.min(0, ...pts.map(p => p.net));
    const y = v => TP + (max - v) / (max - min) * (H - TP - B), bw = (W - L - R) / pts.length, x = i => L + bw * i + bw / 2;
    const ticks = [0, 1, 2, 3, 4].map(i => min + (max - min) * i / 4);
    const every = Math.ceil(pts.length / Math.max(1, Math.floor((W - L) / 70)));
    const tip = (p) => esc(`${p.k}\n${t('revenue')}: ${usd(p.rev)}\n${t('netProfit')}: ${usd(p.net)}`);
    el.innerHTML = `<svg width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-size="11" fill="#8a7462">
      ${ticks.map(v => `<line x1="${L}" x2="${W - R}" y1="${y(v)}" y2="${y(v)}" stroke="#e8dccd"/><text x="${L - 6}" y="${y(v) + 4}" text-anchor="end">${usd(v).replace('.00', '')}</text>`).join('')}
      <line x1="${L}" x2="${W - R}" y1="${y(0)}" y2="${y(0)}" stroke="#8a7462"/>
      ${pts.map((p, i) => `<rect class="bar" x="${x(i) - bw * 0.35}" y="${y(Math.max(0, p.rev))}" width="${bw * 0.7}" height="${Math.abs(y(p.rev) - y(0))}" fill="#b5651d" rx="2" data-tip="${tip(p)}"/>`).join('')}
      <polyline fill="none" stroke="#008fa6" stroke-width="2" points="${pts.map((p, i) => `${x(i)},${y(p.net)}`).join(' ')}"/>
      ${pts.map((p, i) => `<circle cx="${x(i)}" cy="${y(p.net)}" r="3" fill="#008fa6" data-tip="${tip(p)}"/>`).join('')}
      ${pts.map((p, i) => (i % every ? '' : `<text x="${x(i)}" y="${H - 10}" text-anchor="middle">${esc(p.k.length > 7 ? p.k.slice(5) : p.k)}</text>`)).join('')}
    </svg>`;
  }
  $('#chart').addEventListener('mousemove', e => {
    const tp = $('#tip'), tg = e.target.closest('[data-tip]');
    if (!tg) { tp.style.display = 'none'; return; }
    tp.textContent = tg.dataset.tip; tp.style.display = 'block'; tp.style.left = e.clientX + 12 + 'px'; tp.style.top = e.clientY + 12 + 'px';
  });
  $('#chart').addEventListener('mouseleave', () => ($('#tip').style.display = 'none'));

  async function renderExpenses(q) {
    const list = await run(() => S.expenses(q)); if (!list) return;
    const rows = list.filter(e => (!q.start || e.date >= q.start) && (!q.end || e.date <= q.end));
    $('#expTable').innerHTML = rows.map(e => `<tr><td>${esc(e.date)}</td><td>${t('exp_' + e.category)}</td><td class="n">${money(e.amount)}</td><td>${esc(e.description || '')}</td><td><button class="btn sm dan" data-dexp="${e.id}">${t('delete')}</button></td></tr>`).join('') || empty(5);
  }
  $('#expForm').onsubmit = async e => {
    e.preventDefault(); const d = formData(e.target);
    if (N(d.amount) <= 0) return toast(t('errAmount'), true);
    if (await run(() => S.addExpense({ ...d, amount: N(d.amount) }), t('saved'))) { const dt = d.date; e.target.reset(); e.target.elements.date.value = dt; renderReports(); }
  };
  $('#expTable').onclick = async e => {
    const b = e.target.closest('[data-dexp]');
    if (b && confirm(t('confirmDelete', '#' + b.dataset.dexp)) && await run(() => S.delExpense(b.dataset.dexp), t('deleted'))) renderReports();
  };
  document.addEventListener('click', e => {
    const b = e.target.closest('[data-export]'); if (!b) return;
    const q = rq(); if (!$('#repStart').value) { delete q.start; delete q.end; }
    run(() => S.download(b.dataset.export, ['products', 'inventory_logs'].includes(b.dataset.export) ? {} : q));
  });

  /* ---------- boot ---------- */
  async function boot() {
    applyI18n();
    await S.init();
    renderHeader();
    await refreshAll();
  }
  boot();
})();
