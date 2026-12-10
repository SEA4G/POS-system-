const I18N = {
  zh: {
    _name: '中文', appName: '咖啡器具 POS', modeApi: '后端模式', modeLocal: '本地离线模式', showKhr: '显示 KHR', rate: '汇率', settings: '设置',
    navPos: '收银台', navCatalog: '商品与分类', navPurchase: '进货入库', navInventory: '库存看板', navReports: '收入与盈利',
    all: '全部', search: '搜索 SKU / 名称 / 说明', stock: '库存', outOfStock: '缺货', lowStock: '低库存', ok: '正常',
    cart: '购物车', emptyCart: '购物车为空，点击左侧商品添加', clear: '清空', subtotal: '小计', discount: '折扣', delivery: '配送费', total: '合计',
    payment: '支付方式', pay_cash: '现金', pay_aba: 'ABA', pay_khqr: 'KHQR', pay_transfer: '银行转账', note: '备注', checkout: '结算收款',
    recentOrders: '近期订单', order: '单号', date: '日期', items: '商品', status: '状态', actions: '操作',
    completed: '已完成', voided: '已作废', void: '作废', view: '查看', voidReason: '作废原因（可选）', confirmVoid: '确定作废订单 #{0}？库存将自动回补。',
    saleDone: '收款成功', voidDone: '订单已作废，库存已回补', qty: '数量', price: '单价', amount: '金额',
    receipt: '销售小票', print: '打印', close: '关闭', thanks: '谢谢惠顾，欢迎再来！', khrEq: '约合瑞尔', time: '时间',
    categories: '分类', products: '商品', name: '名称', description: '说明', sku: 'SKU', category: '分类', salePrice: '售价', threshold: '预警阈值',
    save: '保存', cancel: '取消', edit: '编辑', delete: '删除', addCategory: '新增分类', editCategory: '编辑分类', addProduct: '新增商品', editProduct: '编辑商品',
    avgCost: '平均成本', confirmDelete: '确定删除「{0}」？', saved: '已保存', deleted: '已删除', selectCategory: '请选择分类',
    newPurchase: '新建进货单', supplier: '供应商', allocation: '费用分摊', allocAmount: '按金额', allocQty: '按数量', shipping: '运费', otherFee: '杂费',
    addLine: '+ 添加一行', unitCost: '进价', allocatedFee: '分摊费用', landedUnit: '到岸单价', landedCost: '到岸成本', submitPurchase: '确认入库',
    purchaseHistory: '历史进货单', feeTotal: '费用合计', selectProduct: '选择商品', purchaseDone: '入库成功，库存与加权成本已更新', allocPreview: '分摊预览',
    totalSku: 'SKU 总数', totalUnits: '库存总件数', totalValue: '库存总货值', lowCount: '低库存预警', stockTable: '全量库存', logs: '出入库流水',
    kind: '类型', kind_purchase: '进货入库', kind_sale: '销售出库', kind_sale_void: '作废回补', qtyDelta: '数量变动', stockAfter: '结存',
    valueDelta: '货值变动', value: '货值', noLow: '暂无低库存商品',
    start: '开始日期', end: '结束日期', groupBy: '分组', byDay: '按日', byMonth: '按月', query: '查询', today: '今天', last7: '近 7 天', thisMonth: '本月', thisYear: '今年',
    revenue: '收入', cogs: '销货成本', grossProfit: '毛利', grossMargin: '毛利率', expenses: '费用', netProfit: '净利', saleCount: '订单数',
    trend: '收入与净利趋势', byCategory: '按分类盈利', byProduct: '按商品盈利', expenseEntry: '杂费录入', expenseList: '费用明细',
    exp_advertising: '广告', exp_packaging: '包装', exp_misc: '杂项', add: '添加', exportCsv: '导出 CSV', exportTitle: '一键导出',
    csv_sales: '销售明细', csv_purchases: '进货明细', csv_expenses: '费用', csv_products: '商品库存', csv_inventory_logs: '库存流水', csv_report: '报表汇总',
    noData: '暂无数据', shopName: '店铺名称', apiBase: '后端地址（留空 = 同源自动检测）', forceLocal: '强制使用本地模式', reconnect: '保存并重新连接',
    backup: '数据备份', backupExport: '导出 JSON 备份', backupImport: '导入 JSON 备份', resetDemo: '重置为演示数据',
    confirmImport: '导入会覆盖当前本地数据，继续？', confirmReset: '将清空本地数据并恢复演示数据，继续？', imported: '导入成功', localOnly: '该功能仅在本地模式可用',
    errStock: '库存不足：{0}', errRequired: '{0} 不能为空', errNumber: '{0} 必须是不超过两位小数的非负数', errDiscount: '折扣不能超过商品小计',
    errRef: '该记录已被其他数据引用，无法删除', errDup: '名称或 SKU 已存在', errLines: '请至少添加一行有效商品', errNotFound: '记录不存在',
    errNetwork: '网络错误，请检查后端', errFile: '备份文件格式无效', errAmount: '金额必须大于 0', errDate: '开始日期不能晚于结束日期',
    modeHint: '本地模式：数据保存在当前浏览器 localStorage，请定期导出 JSON 备份。', apiHint: '已连接 pos_server.py，数据保存在 SQLite。',
  },
  en: {
    _name: 'English', appName: 'Coffee Gear POS', modeApi: 'Server mode', modeLocal: 'Local mode', showKhr: 'Show KHR', rate: 'Rate', settings: 'Settings',
    navPos: 'Checkout', navCatalog: 'Catalog', navPurchase: 'Purchasing', navInventory: 'Inventory', navReports: 'Revenue & Profit',
    all: 'All', search: 'Search SKU / name / description', stock: 'Stock', outOfStock: 'Out of stock', lowStock: 'Low stock', ok: 'OK',
    cart: 'Cart', emptyCart: 'Cart is empty — tap a product to add', clear: 'Clear', subtotal: 'Subtotal', discount: 'Discount', delivery: 'Delivery fee', total: 'Total',
    payment: 'Payment', pay_cash: 'Cash', pay_aba: 'ABA', pay_khqr: 'KHQR', pay_transfer: 'Bank transfer', note: 'Note', checkout: 'Checkout',
    recentOrders: 'Recent orders', order: 'Order', date: 'Date', items: 'Items', status: 'Status', actions: 'Actions',
    completed: 'Completed', voided: 'Voided', void: 'Void', view: 'View', voidReason: 'Void reason (optional)', confirmVoid: 'Void order #{0}? Stock will be restored.',
    saleDone: 'Payment received', voidDone: 'Order voided, stock restored', qty: 'Qty', price: 'Price', amount: 'Amount',
    receipt: 'Sales receipt', print: 'Print', close: 'Close', thanks: 'Thank you, see you again!', khrEq: 'Approx. KHR', time: 'Time',
    categories: 'Categories', products: 'Products', name: 'Name', description: 'Description', sku: 'SKU', category: 'Category', salePrice: 'Sale price', threshold: 'Alert threshold',
    save: 'Save', cancel: 'Cancel', edit: 'Edit', delete: 'Delete', addCategory: 'New category', editCategory: 'Edit category', addProduct: 'New product', editProduct: 'Edit product',
    avgCost: 'Avg cost', confirmDelete: 'Delete "{0}"?', saved: 'Saved', deleted: 'Deleted', selectCategory: 'Select a category',
    newPurchase: 'New purchase order', supplier: 'Supplier', allocation: 'Fee allocation', allocAmount: 'By amount', allocQty: 'By quantity', shipping: 'Shipping', otherFee: 'Other fees',
    addLine: '+ Add line', unitCost: 'Unit cost', allocatedFee: 'Allocated fee', landedUnit: 'Landed unit cost', landedCost: 'Landed cost', submitPurchase: 'Receive stock',
    purchaseHistory: 'Purchase history', feeTotal: 'Total fees', selectProduct: 'Select product', purchaseDone: 'Stock received, weighted cost updated', allocPreview: 'Allocation preview',
    totalSku: 'Total SKUs', totalUnits: 'Total units', totalValue: 'Stock value', lowCount: 'Low-stock alerts', stockTable: 'All stock', logs: 'Stock movements',
    kind: 'Type', kind_purchase: 'Purchase in', kind_sale: 'Sale out', kind_sale_void: 'Void restock', qtyDelta: 'Qty change', stockAfter: 'Balance',
    valueDelta: 'Value change', value: 'Value', noLow: 'No low-stock items',
    start: 'Start', end: 'End', groupBy: 'Group by', byDay: 'Day', byMonth: 'Month', query: 'Apply', today: 'Today', last7: 'Last 7 days', thisMonth: 'This month', thisYear: 'This year',
    revenue: 'Revenue', cogs: 'COGS', grossProfit: 'Gross profit', grossMargin: 'Gross margin', expenses: 'Expenses', netProfit: 'Net profit', saleCount: 'Orders',
    trend: 'Revenue & net profit trend', byCategory: 'Profit by category', byProduct: 'Profit by product', expenseEntry: 'Add expense', expenseList: 'Expenses',
    exp_advertising: 'Advertising', exp_packaging: 'Packaging', exp_misc: 'Misc', add: 'Add', exportCsv: 'Export CSV', exportTitle: 'Export',
    csv_sales: 'Sales lines', csv_purchases: 'Purchase lines', csv_expenses: 'Expenses', csv_products: 'Products & stock', csv_inventory_logs: 'Stock movements', csv_report: 'Report summary',
    noData: 'No data', shopName: 'Shop name', apiBase: 'Server URL (blank = auto-detect same origin)', forceLocal: 'Force local mode', reconnect: 'Save & reconnect',
    backup: 'Backup', backupExport: 'Export JSON backup', backupImport: 'Import JSON backup', resetDemo: 'Reset to demo data',
    confirmImport: 'Importing replaces all local data. Continue?', confirmReset: 'Clear local data and restore demo data?', imported: 'Import complete', localOnly: 'Available in local mode only',
    errStock: 'Insufficient stock: {0}', errRequired: '{0} is required', errNumber: '{0} must be a non-negative number with up to 2 decimals', errDiscount: 'Discount cannot exceed subtotal',
    errRef: 'Record is referenced by other data and cannot be deleted', errDup: 'Name or SKU already exists', errLines: 'Add at least one valid line', errNotFound: 'Record not found',
    errNetwork: 'Network error — check the server', errFile: 'Invalid backup file', errAmount: 'Amount must be greater than 0', errDate: 'Start date must be on or before end date',
    modeHint: 'Local mode: data lives in this browser\'s localStorage. Export JSON backups regularly.', apiHint: 'Connected to pos_server.py; data is stored in SQLite.',
  },
  km: {
    _name: 'ភាសាខ្មែរ', appName: 'POS ឧបករណ៍កាហ្វេ', modeApi: 'របៀបម៉ាស៊ីនមេ', modeLocal: 'របៀបក្នុងម៉ាស៊ីន', showKhr: 'បង្ហាញរៀល', rate: 'អត្រាប្តូរ', settings: 'ការកំណត់',
    navPos: 'គិតលុយ', navCatalog: 'ទំនិញ និងប្រភេទ', navPurchase: 'ទិញចូលស្តុក', navInventory: 'ស្តុកទំនិញ', navReports: 'ចំណូល និងប្រាក់ចំណេញ',
    all: 'ទាំងអស់', search: 'ស្វែងរក SKU / ឈ្មោះ / ការពិពណ៌នា', stock: 'ស្តុក', outOfStock: 'អស់ស្តុក', lowStock: 'ស្តុកទាប', ok: 'ធម្មតា',
    cart: 'កន្ត្រកទំនិញ', emptyCart: 'កន្ត្រកទទេ — ចុចលើទំនិញដើម្បីបន្ថែម', clear: 'សម្អាត', subtotal: 'សរុបរង', discount: 'បញ្ចុះតម្លៃ', delivery: 'ថ្លៃដឹកជញ្ជូន', total: 'សរុប',
    payment: 'វិធីបង់ប្រាក់', pay_cash: 'សាច់ប្រាក់', pay_aba: 'ABA', pay_khqr: 'KHQR', pay_transfer: 'ផ្ទេរប្រាក់តាមធនាគារ', note: 'កំណត់ចំណាំ', checkout: 'គិតលុយ',
    recentOrders: 'ការបញ្ជាទិញថ្មីៗ', order: 'លេខវិក្កយបត្រ', date: 'កាលបរិច្ឆេទ', items: 'ទំនិញ', status: 'ស្ថានភាព', actions: 'សកម្មភាព',
    completed: 'បានបញ្ចប់', voided: 'បានលុបចោល', void: 'លុបចោល', view: 'មើល', voidReason: 'មូលហេតុលុបចោល (ស្រេចចិត្ត)', confirmVoid: 'លុបចោលការបញ្ជាទិញ #{0}? ស្តុកនឹងត្រូវបង្វិលត្រឡប់។',
    saleDone: 'ទទួលប្រាក់បានជោគជ័យ', voidDone: 'បានលុបចោល ហើយស្តុកត្រូវបានបង្វិលត្រឡប់', qty: 'ចំនួន', price: 'តម្លៃឯកតា', amount: 'ទឹកប្រាក់',
    receipt: 'វិក្កយបត្រលក់', print: 'បោះពុម្ព', close: 'បិទ', thanks: 'សូមអរគុណ សូមអញ្ជើញមកម្តងទៀត!', khrEq: 'ប្រហែលជារៀល', time: 'ពេលវេលា',
    categories: 'ប្រភេទ', products: 'ទំនិញ', name: 'ឈ្មោះ', description: 'ការពិពណ៌នា', sku: 'SKU', category: 'ប្រភេទ', salePrice: 'តម្លៃលក់', threshold: 'កម្រិតព្រមាន',
    save: 'រក្សាទុក', cancel: 'បោះបង់', edit: 'កែសម្រួល', delete: 'លុប', addCategory: 'បន្ថែមប្រភេទ', editCategory: 'កែប្រភេទ', addProduct: 'បន្ថែមទំនិញ', editProduct: 'កែទំនិញ',
    avgCost: 'ថ្លៃដើមមធ្យម', confirmDelete: 'លុប «{0}»?', saved: 'បានរក្សាទុក', deleted: 'បានលុប', selectCategory: 'សូមជ្រើសរើសប្រភេទ',
    newPurchase: 'បញ្ជីទិញចូលថ្មី', supplier: 'អ្នកផ្គត់ផ្គង់', allocation: 'ការបែងចែកថ្លៃ', allocAmount: 'តាមទឹកប្រាក់', allocQty: 'តាមចំនួន', shipping: 'ថ្លៃដឹក', otherFee: 'ថ្លៃផ្សេងៗ',
    addLine: '+ បន្ថែមជួរ', unitCost: 'ថ្លៃទិញឯកតា', allocatedFee: 'ថ្លៃបែងចែក', landedUnit: 'ថ្លៃដើមឯកតាពិត', landedCost: 'ថ្លៃដើមពិត', submitPurchase: 'បញ្ចូលស្តុក',
    purchaseHistory: 'ប្រវត្តិទិញចូល', feeTotal: 'ថ្លៃសរុប', selectProduct: 'ជ្រើសរើសទំនិញ', purchaseDone: 'បានបញ្ចូលស្តុក និងធ្វើបច្ចុប្បន្នភាពថ្លៃដើម', allocPreview: 'មើលការបែងចែកជាមុន',
    totalSku: 'ចំនួន SKU', totalUnits: 'ចំនួនស្តុកសរុប', totalValue: 'តម្លៃស្តុកសរុប', lowCount: 'ព្រមានស្តុកទាប', stockTable: 'ស្តុកទាំងអស់', logs: 'ចលនាស្តុក',
    kind: 'ប្រភេទ', kind_purchase: 'ទិញចូល', kind_sale: 'លក់ចេញ', kind_sale_void: 'បង្វិលពីការលុបចោល', qtyDelta: 'ការប្រែប្រួលចំនួន', stockAfter: 'សមតុល្យ',
    valueDelta: 'ការប្រែប្រួលតម្លៃ', value: 'តម្លៃ', noLow: 'គ្មានទំនិញស្តុកទាប',
    start: 'ចាប់ពី', end: 'ដល់', groupBy: 'ដាក់ជាក្រុម', byDay: 'តាមថ្ងៃ', byMonth: 'តាមខែ', query: 'ស្វែងរក', today: 'ថ្ងៃនេះ', last7: '៧ ថ្ងៃចុងក្រោយ', thisMonth: 'ខែនេះ', thisYear: 'ឆ្នាំនេះ',
    revenue: 'ចំណូល', cogs: 'ថ្លៃដើមទំនិញលក់', grossProfit: 'ប្រាក់ចំណេញដុល', grossMargin: 'អត្រាចំណេញដុល', expenses: 'ចំណាយ', netProfit: 'ប្រាក់ចំណេញសុទ្ធ', saleCount: 'ចំនួនការលក់',
    trend: 'និន្នាការចំណូល និងប្រាក់ចំណេញសុទ្ធ', byCategory: 'ប្រាក់ចំណេញតាមប្រភេទ', byProduct: 'ប្រាក់ចំណេញតាមទំនិញ', expenseEntry: 'បញ្ចូលចំណាយ', expenseList: 'បញ្ជីចំណាយ',
    exp_advertising: 'ផ្សព្វផ្សាយ', exp_packaging: 'វេចខ្ចប់', exp_misc: 'ផ្សេងៗ', add: 'បន្ថែម', exportCsv: 'នាំចេញ CSV', exportTitle: 'នាំចេញ',
    csv_sales: 'ការលក់លម្អិត', csv_purchases: 'ការទិញលម្អិត', csv_expenses: 'ចំណាយ', csv_products: 'ទំនិញ និងស្តុក', csv_inventory_logs: 'ចលនាស្តុក', csv_report: 'សង្ខេបរបាយការណ៍',
    noData: 'គ្មានទិន្នន័យ', shopName: 'ឈ្មោះហាង', apiBase: 'អាសយដ្ឋានម៉ាស៊ីនមេ (ទុកទទេ = រកដោយស្វ័យប្រវត្តិ)', forceLocal: 'បង្ខំប្រើរបៀបក្នុងម៉ាស៊ីន', reconnect: 'រក្សាទុក និងភ្ជាប់ឡើងវិញ',
    backup: 'បម្រុងទុកទិន្នន័យ', backupExport: 'នាំចេញឯកសារបម្រុង JSON', backupImport: 'នាំចូលឯកសារបម្រុង JSON', resetDemo: 'កំណត់ទិន្នន័យសាកល្បងឡើងវិញ',
    confirmImport: 'ការនាំចូលនឹងជំនួសទិន្នន័យទាំងអស់។ បន្ត?', confirmReset: 'លុបទិន្នន័យ ហើយស្តារទិន្នន័យសាកល្បង?', imported: 'នាំចូលបានជោគជ័យ', localOnly: 'អាចប្រើបានតែក្នុងរបៀបក្នុងម៉ាស៊ីន',
    errStock: 'ស្តុកមិនគ្រប់គ្រាន់៖ {0}', errRequired: 'ត្រូវបំពេញ {0}', errNumber: '{0} ត្រូវជាលេខមិនអវិជ្ជមាន មិនលើសពីទសភាគ ២ ខ្ទង់', errDiscount: 'បញ្ចុះតម្លៃមិនអាចលើសសរុបរង',
    errRef: 'ទិន្នន័យនេះកំពុងត្រូវបានប្រើ មិនអាចលុបបានទេ', errDup: 'ឈ្មោះ ឬ SKU មានរួចហើយ', errLines: 'សូមបន្ថែមទំនិញយ៉ាងហោចណាស់មួយជួរ', errNotFound: 'រកមិនឃើញទិន្នន័យ',
    errNetwork: 'បញ្ហាបណ្តាញ សូមពិនិត្យម៉ាស៊ីនមេ', errFile: 'ឯកសារបម្រុងមិនត្រឹមត្រូវ', errAmount: 'ទឹកប្រាក់ត្រូវធំជាង 0', errDate: 'ថ្ងៃចាប់ផ្តើមមិនអាចក្រោយថ្ងៃបញ្ចប់',
    modeHint: 'របៀបក្នុងម៉ាស៊ីន៖ ទិន្នន័យរក្សាទុកក្នុង localStorage នៃកម្មវិធីរុករកនេះ។ សូមនាំចេញឯកសារបម្រុង JSON ជាប្រចាំ។', apiHint: 'បានភ្ជាប់ pos_server.py ទិន្នន័យរក្សាទុកក្នុង SQLite។',
  },
};

let LANG = localStorage.getItem('pos.lang') || ((navigator.language || '').startsWith('km') ? 'km' : (navigator.language || '').startsWith('zh') ? 'zh' : 'en');
if (!I18N[LANG]) LANG = 'zh';

function t(key, ...args) {
  const s = I18N[LANG][key] ?? I18N.en[key] ?? key;
  return args.length ? s.replace(/\{(\d+)\}/g, (_, i) => args[i] ?? '') : s;
}

function applyI18n(root = document) {
  document.documentElement.lang = LANG;
  document.title = t('appName');
  root.querySelectorAll('[data-i18n]').forEach(el => { el.textContent = t(el.dataset.i18n); });
  root.querySelectorAll('[data-i18n-ph]').forEach(el => { el.placeholder = t(el.dataset.i18nPh); });
  root.querySelectorAll('[data-i18n-title]').forEach(el => { el.title = t(el.dataset.i18nTitle); });
}

function setLang(lang) {
  if (!I18N[lang]) return;
  LANG = lang;
  localStorage.setItem('pos.lang', lang);
  applyI18n();
  document.dispatchEvent(new CustomEvent('langchange', { detail: lang }));
}
