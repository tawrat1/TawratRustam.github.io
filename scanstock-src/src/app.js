/* ScanStock — production app logic. Bundled with esbuild into a single HTML file. */
import { createClient } from '@supabase/supabase-js';
import { BrowserMultiFormatReader, BarcodeFormat, DecodeHintType } from '@zxing/library';

// ---------------- Config ----------------
const SUPABASE_URL = 'https://cynvjtxxrbbjfehchqhe.supabase.co';
const SUPABASE_KEY = 'sb_publishable_tuJmdu-WtnOg1SuvwOWwCA_99BLWYxw';
// Stripe Payment Link comes from the <meta name="ss-payment-link"> tag in the HTML head,
// so it can be edited on GitHub without rebuilding. Empty = subscribe screen shows "contact us".
const PAYMENT_LINK = document.querySelector('meta[name="ss-payment-link"]')?.content?.trim() || '';
const PRICE_TEXT = { en: '$9.99 / month', ps: '9.99$ / میاشت' };
const TRIAL_DAYS = 14;

const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

// ---------------- i18n ----------------
const I18N = {
  en: {
    tagline: 'Scan a barcode. See the picture, price and stock — instantly.',
    heroSub: 'Made for shops and warehouses where workers should not need to read invoices. One scan shows everything.',
    startTrial: 'Start 14-day free trial', ownerLogin: 'Owner log in', workerLogin: 'Worker log in',
    feat1t: 'Scan & see', feat1d: 'Point the phone at any barcode. The product photo, price and stock appear.',
    feat2t: 'Every warehouse', feat2d: 'Out of stock? The app shows which other warehouse has it, and its price.',
    feat3t: 'No reading needed', feat3d: 'Pictures and numbers first. Workers log in with just a code and a PIN.',
    pricingT: 'Simple pricing', pricingTrial: '14 days free — no card needed',
    signupT: 'Create your business', loginT: 'Owner log in',
    email: 'Email', password: 'Password', bizName: 'Business name', yourName: 'Your name',
    createAccount: 'Create account', logIn: 'Log in', forgotPw: 'Forgot password?',
    haveAccount: 'Already have an account? Log in', noAccount: 'New here? Create your business',
    checkEmail: 'Check your email and click the confirmation link, then log in.',
    workerT: 'Worker log in', bizCode: 'BUSINESS CODE', pin: 'PIN',
    workerHint: 'Ask your boss for the code and your PIN',
    enter: 'ENTER', wrongLogin: 'Wrong code or PIN',
    scanBtn: 'SCAN BARCODE', searchPh: 'Search product…', typeBarcode: 'Type barcode number',
    products: 'Products', noProducts: 'No products yet. Open Manage to add your first product.',
    noProductsWorker: 'No products yet. Ask the owner to add products.',
    navHome: 'Home', navManage: 'Manage', scanHint: 'Point camera at the barcode',
    camError: 'Camera not available. You can type the barcode number instead.',
    keypadPh: 'Enter number…', productInfo: 'Product', notFoundTitle: 'Not found',
    notFoundMsg: 'This barcode is not in the system:', addThis: 'Add this product', scanAgain: 'Scan again',
    manage: 'Manage', warehouses: 'Warehouses', workers: 'Workers', settings: 'Settings',
    addProduct: 'Add product', editProduct: 'Edit product', takePhoto: 'Take a photo',
    barcode: 'Barcode', prodName: 'Product name', priceStockPerWh: 'Price & stock per warehouse',
    save: 'Save', delete: 'Delete product', chooseWh: 'Choose warehouse', newWhPh: 'New warehouse name…',
    inStock: 'IN STOCK', lowStock: 'LOW', outStock: 'OUT OF STOCK', noPrice: 'Not sold here',
    otherWh: 'Other warehouses', price: 'Price', stock: 'Stock',
    saved: 'Saved ✔', needName: 'Please add a name', needBarcode: 'Please add a barcode',
    dupBarcode: 'This barcode already exists', confirmDelete: 'Delete this product?',
    confirmDeleteWh: 'Delete this warehouse?', needOneWh: 'You need at least 1 warehouse',
    confirmDeleteWorker: 'Remove this worker?',
    addWorker: 'Add worker', workerName: 'Worker name', workerPin: 'PIN (4-6 numbers)',
    workerCreated: 'Worker added ✔ Give them the business code + their PIN',
    yourCode: 'Your business code', codeHint: 'Workers use this code + their PIN to log in',
    currency: 'Currency symbol', logout: 'Log out',
    trialLeft: (d) => `Free trial: ${d} day${d === 1 ? '' : 's'} left`,
    trialOver: 'Your free trial has ended',
    subT: 'Subscribe to keep using ScanStock',
    subMsg: 'Your 14-day free trial has ended. Subscribe to keep your products, warehouses and workers.',
    subBtn: 'Subscribe now', subAfter: 'After payment your account is activated within 24 hours.',
    subContact: 'Payment setup is being finished. Contact us to activate your account.',
    active: 'Subscription active ✔', offline: 'No connection — showing last saved data',
    loading: 'Loading…', errGeneric: 'Something went wrong. Try again.',
    pwShort: 'Password must be at least 8 characters', pinFormat: 'PIN must be 4-6 numbers',
    uploadingPhoto: 'Uploading photo…', readOnly: 'Only the owner can change products',
    importCsv: 'Import CSV', importT: 'Import products from CSV',
    importHint: 'Columns: barcode, name, warehouse, price, stock — one row per product per warehouse. Warehouse names must match exactly. Re-importing the same barcode + warehouse updates it.',
    downloadTemplate: 'Download template', chooseFile: 'Choose CSV file',
    importPreviewCount: (n) => `${n} row${n === 1 ? '' : 's'} ready to import`,
    importErrorsCount: (n) => `${n} row${n === 1 ? '' : 's'} skipped`,
    importConfirm: 'Import', importDone: (n) => `Imported ${n} row${n === 1 ? '' : 's'} ✔`,
    whNotFound: (name) => `Warehouse "${name}" not found`,
    invalidPrice: 'Invalid price', invalidStock: 'Invalid stock',
    missingBarcode: 'Missing barcode', missingName: 'Missing name', missingWarehouse: 'Missing warehouse',
    noValidRows: 'No rows found in this file', csvColumnsMissing: 'CSV must have columns: barcode, name, warehouse, price',
    row: 'Row',
    sellMode: 'SELL MODE', sellScanHint: 'Scan to sell',
    sellNotFound: 'Not found — nothing sold',
    sellNoPrice: (name) => `${name} has no price here — nothing sold`,
    soldToast: (qty, name, left) => `Sold ${qty}× ${name} — ${left} left`,
    soldOutToast: (qty, name) => `Sold ${qty}× ${name} — OUT OF STOCK`,
    // Deliveries tab
    navDeliv: 'Deliveries', deliveries: 'Deliveries',
    lowStockBanner: (n) => `${n} item${n === 1 ? '' : 's'} low on stock`, orderNow: 'Order now ›',
    newOrder: 'New order', stockTake: 'Stock take', suppliers: 'Suppliers', comparePrices: 'Compare prices',
    orders: 'Orders', noOrders: 'No orders yet. Tap "New order" to make one.',
    stockTakes: 'Stock takes', noStockTakes: 'No stock takes yet.',
    st_draft: 'Draft', st_sent: 'Sent', st_delivered: 'Delivered', st_cancelled: 'Cancelled',
    itemsN: (n) => `${n} item${n === 1 ? '' : 's'}`,
    mySuppliers: 'My suppliers', noSuppliers: 'No suppliers yet. Add your own, or pick a UK wholesaler below.',
    addSupplier: 'Add supplier', ukWholesalers: 'UK wholesalers', findNearMe: 'Find cash & carry near me',
    add: 'Add', added: 'Added ✔', openWebsite: 'Website', call: 'Call',
    supplier: 'Supplier', supName: 'Supplier name', branch: 'Branch / area', website: 'Website',
    phone: 'Phone', whatsapp: 'WhatsApp number', notes: 'Notes',
    deleteSupplier: 'Delete supplier', confirmDeleteSupplier: 'Delete this supplier and its prices?',
    supplierPrices: 'Supplier prices', supplierPricesHint: 'What this supplier charges you. Leave blank if they don\'t sell it.',
    importPrices: 'Import prices CSV', pricesCsvHint: 'CSV columns: barcode, price',
    pricesImported: (n, bad) => `${n} price${n === 1 ? '' : 's'} saved ✔${bad ? ` · ${bad} barcode${bad === 1 ? '' : 's'} not found` : ''}`,
    cheapest: 'CHEAPEST', noSupplierPrices: 'No supplier prices yet — add them in Deliveries › Suppliers.',
    order: 'Order', chooseSupplier: 'Choose supplier…', deliverTo: 'Deliver to', items: 'Items',
    addLowStock: 'Add low-stock items', addItemPh: 'Search product to add…', noItems: 'No items yet', total: 'Total',
    saveDraft: 'Save draft', sendWhatsapp: 'Send by WhatsApp', sendEmail: 'Send by email', shareOrder: 'Share / copy order',
    markDelivered: 'Delivery arrived — add to stock', cancelOrder: 'Cancel order', deleteOrder: 'Delete order',
    confirmDelivered: 'Add every item in this order to stock?', deliveredToast: (n) => `Stock added for ${n} item${n === 1 ? '' : 's'} ✔`,
    needSupplier: 'Choose a supplier first', needItems: 'Add at least one item',
    confirmCancelOrder: 'Cancel this order?', confirmDeleteOrder: 'Delete this order?',
    orderMsgTitle: (biz) => `Order from ${biz}`, orderMsgDeliver: (wh) => `Deliver to: ${wh}`, orderMsgThanks: 'Thank you',
    copied: 'Order copied ✔ — paste it into a message', noContactInfo: 'Add a WhatsApp number or email to this supplier',
    scanToCount: 'SCAN TO COUNT', countScanHint: 'Scan each item to count it',
    expected: 'Expected', counted: 'Counted', addPhoto: 'Add photo', photos: 'Photos',
    finishStockTake: 'Finish & save stock take',
    confirmStockTake: (n) => `Save ${n} counted item${n === 1 ? '' : 's'}? Stock will be set to the counted numbers.`,
    nothingCounted: 'Count at least one item first', countedToast: (name, n) => `${name}: ${n} counted`,
    stockTakeSaved: 'Stock take saved ✔', clearCount: 'Clear', confirmClearCount: 'Clear all counts and photos?',
    report: 'Stock take report', matched: 'Match', over: 'Over', short: 'Short',
    downloadCsv: 'Download CSV', savePdf: 'Save as PDF / print', by: 'By', difference: 'Diff',
    // Assistant
    pcTitle: 'Prices in other shops', pcCheck: 'Check Poundland, Yorkshire Trading & Home Bargains', pcCheckAgain: 'Check again',
    pcChecking: 'Checking other shops… (up to a minute)', pcSameBarcode: 'Same barcode', pcSimilar: 'Similar item',
    pcNotFoundAt: (list) => `Not found at ${list}`, pcChecked: (d) => `Checked ${d}`,
    pcDearer: (d, shop) => `You are ${d} dearer than ${shop}`, pcCheaper: (d, shop) => `You are ${d} cheaper than ${shop}`,
    pcSame: (shop) => `Same price as ${shop}`, pcLimit: 'Daily price-check limit reached — try again tomorrow.',
    pcNotReady: 'Price checking is not switched on yet.',
    autofillLooking: 'Looking up this barcode…', autofillFound: 'Name and photo filled in from an open product database — check they are right.',
    photoCredit: 'Photo: Open Food Facts contributors, CC BY-SA',
    navAi: 'Assistant', aiNewChat: 'New', aiPlaceholder: 'Ask anything, in any language…',
    aiHello: 'Your shop assistant', aiIntro: 'Ask about stock, sales, prices, VAT, staff pay or offers — in English, پښتو, دری, اردو or العربية. Tap the camera to read an invoice.',
    aiS1: 'What is low on stock?', aiS2: 'How were sales this week?',
    aiS3: 'A case of 24 cans costs £9.60 ex VAT. What should I sell them for?', aiS4: 'Write a Facebook post for a weekend offer',
    aiCopy: 'Copy', aiOpenOrder: 'Open draft order',
    aiNotReady: 'The assistant is not switched on yet. The owner of ScanStock needs to add the AI key.',
    aiLimit: 'This month\'s assistant limit is reached. It resets on the 1st.',
    aiTooLong: 'This chat is long — tap New to start a fresh one.',
    aiReadingInvoice: 'Reading invoice…', aiInvoiceT: 'Invoice', aiNoLines: 'No product lines found on this photo.',
    aiNotMatched: 'not in your products', aiUnitCost: 'Cost/unit', aiShelf: 'Shelf price',
    aiSavePrices: 'Save as supplier prices', aiReceive: 'Delivery arrived — add to stock', aiSetShelf: 'Set shelf prices',
    aiPricesSaved: (n) => `${n} supplier price${n === 1 ? '' : 's'} saved ✔`,
    aiShelfSaved: (n) => `${n} shelf price${n === 1 ? '' : 's'} updated ✔`,
    aiConfirmShelf: (n, wh) => `Set ${n} shelf price${n === 1 ? '' : 's'} in ${wh}?`,
    aiConfirmReceive: (n, wh) => `Add ${n} item${n === 1 ? '' : 's'} to stock in ${wh}?`,
    aiPickSupplier: 'Which supplier is this invoice from?', aiExVat: 'ex VAT',
  },
  ps: {
    tagline: 'بارکوډ سکن کړئ. عکس، نرخ او موجودي — سملاسي وګورئ.',
    heroSub: 'د هغو دکانونو او ګدامونو لپاره چې کارګرانو ته د رسیدونو لوستل اړین نه وي. یو سکن ټول څه ښیي.',
    startTrial: '14 ورځې وړیا آزموینه پیل کړئ', ownerLogin: 'د مالک ننوتل', workerLogin: 'د کارګر ننوتل',
    feat1t: 'سکن او وګورئ', feat1d: 'ګرځنی هر بارکوډ ته ونیسئ. د توکي عکس، نرخ او موجودي ښکاره کیږي.',
    feat2t: 'هر ګدام', feat2d: 'موجودي ختمه شوې؟ اپلیکیشن ښیي چې کوم بل ګدام یې لري، او یې نرخ.',
    feat3t: 'لوستل ته اړتیا نشته', feat3d: 'لومړی عکسونه او شمیرې. کارګران یوازې د کوډ او پین سره ننوځي.',
    pricingT: 'ساده نرخونه', pricingTrial: '14 ورځې وړیا — کارت ته اړتیا نشته',
    signupT: 'خپل کاروبار جوړ کړئ', loginT: 'د مالک ننوتل',
    email: 'بریښنالیک', password: 'پټنوم', bizName: 'د کاروبار نوم', yourName: 'ستاسو نوم',
    createAccount: 'حساب جوړ کړئ', logIn: 'ننوتل', forgotPw: 'پټنوم مو هیر شوی؟',
    haveAccount: 'حساب مو شته؟ ننوځئ', noAccount: 'نوی یاست؟ خپل کاروبار جوړ کړئ',
    checkEmail: 'خپل بریښنالیک وګورئ او د تایید لینک کېکاږئ، بیا ننوځئ.',
    workerT: 'د کارګر ننوتل', bizCode: 'د کاروبار کوډ', pin: 'پین',
    workerHint: 'له خپل مشر څخه کوډ او خپل پین وغواړئ',
    enter: 'ننوتل', wrongLogin: 'غلط کوډ یا پین',
    scanBtn: 'بارکوډ سکن کړئ', searchPh: 'توکی ولټوئ…', typeBarcode: 'د بارکوډ شمیره ولیکئ',
    products: 'توکي', noProducts: 'تر اوسه توکي نشته. لومړی توکی د اضافه کولو لپاره "مدیریت" پرانیزئ.',
    noProductsWorker: 'تر اوسه توکي نشته. له مالک وغواړئ چې توکي اضافه کړي.',
    navHome: 'کور', navManage: 'مدیریت', scanHint: 'کامره بارکوډ ته ونیسئ',
    camError: 'کامره شتون نلري. تاسو کولی شئ د بارکوډ شمیره ولیکئ.',
    keypadPh: 'شمیره ولیکئ…', productInfo: 'توکی', notFoundTitle: 'ونه موندل شو',
    notFoundMsg: 'دا بارکوډ په سیسټم کې نشته:', addThis: 'دا توکی اضافه کړئ', scanAgain: 'بیا سکن کړئ',
    manage: 'مدیریت', warehouses: 'ګدامونه', workers: 'کارګران', settings: 'تنظیمات',
    addProduct: 'توکی اضافه کړئ', editProduct: 'توکی سم کړئ', takePhoto: 'عکس واخلئ',
    barcode: 'بارکوډ', prodName: 'د توکي نوم', priceStockPerWh: 'د هر ګدام نرخ او موجودي',
    save: 'خوندي کړئ', delete: 'توکی ړنګ کړئ', chooseWh: 'ګدام غوره کړئ', newWhPh: 'د نوي ګدام نوم…',
    inStock: 'شتون لري', lowStock: 'لږ', outStock: 'ختم شوی', noPrice: 'دلته نه پلورل کیږي',
    otherWh: 'نور ګدامونه', price: 'نرخ', stock: 'موجودي',
    saved: 'خوندي شو ✔', needName: 'مهرباني وکړئ نوم ولیکئ', needBarcode: 'مهرباني وکړئ بارکوډ ولیکئ',
    dupBarcode: 'دا بارکوډ مخکې شتون لري', confirmDelete: 'دا توکی ړنګ شي؟',
    confirmDeleteWh: 'دا ګدام ړنګ شي؟', needOneWh: 'تاسو ته لږ تر لږه یو ګدام په کار دی',
    confirmDeleteWorker: 'دا کارګر لرې شي؟',
    addWorker: 'کارګر اضافه کړئ', workerName: 'د کارګر نوم', workerPin: 'پین (4-6 شمیرې)',
    workerCreated: 'کارګر اضافه شو ✔ ورته د کاروبار کوډ + خپل پین ورکړئ',
    yourCode: 'ستاسو د کاروبار کوډ', codeHint: 'کارګران دا کوډ + خپل پین د ننوتلو لپاره کاروي',
    currency: 'د پیسو نښه', logout: 'وتل',
    trialLeft: (d) => `وړیا آزموینه: ${d} ورځې پاتې دي`,
    trialOver: 'ستاسو وړیا آزموینه پای ته رسیدلې',
    subT: 'د ScanStock دوامداره کارولو لپاره ګډون وکړئ',
    subMsg: 'ستاسو 14 ورځنۍ وړیا آزموینه پای ته رسیدلې. د خپلو توکو، ګدامونو او کارګرانو ساتلو لپاره ګډون وکړئ.',
    subBtn: 'همدا اوس ګډون وکړئ', subAfter: 'د تادیې وروسته ستاسو حساب به د 24 ساعتونو دننه فعال شي.',
    subContact: 'د تادیې سیسټم بشپړیږي. د خپل حساب فعالولو لپاره موږ سره اړیکه ونیسئ.',
    active: 'ګډون فعال دی ✔', offline: 'اړیکه نشته — وروستي خوندي شوي معلومات ښودل کیږي',
    loading: 'بارېږي…', errGeneric: 'یوه ستونزه رامنځته شوه. بیا هڅه وکړئ.',
    pwShort: 'پټنوم باید لږ تر لږه 8 توري ولري', pinFormat: 'پین باید 4-6 شمیرې وي',
    uploadingPhoto: 'عکس اپلوډ کیږي…', readOnly: 'یوازې مالک کولی شي توکي بدل کړي',
    importCsv: 'CSV ننویستل', importT: 'له CSV څخه توکي ننویستل',
    importHint: 'کالمونه: barcode, name, warehouse, price, stock — د هر توکي او ګدام لپاره یوه کرښه. د ګدام نومونه باید سمې مطابقت ولري. د ورته بارکوډ + ګدام بیا ننویستل یې تازه کوي.',
    downloadTemplate: 'نمونه ډاونلوډ کړئ', chooseFile: 'د CSV فایل غوره کړئ',
    importPreviewCount: (n) => `${n} کرښې د ننویستلو لپاره چمتو دي`,
    importErrorsCount: (n) => `${n} کرښې پرېښودل شوې`,
    importConfirm: 'ننویستل', importDone: (n) => `${n} کرښې ننویستل شوې ✔`,
    whNotFound: (name) => `ګدام "${name}" ونه موندل شو`,
    invalidPrice: 'ناسم نرخ', invalidStock: 'ناسمه موجودي',
    missingBarcode: 'بارکوډ نشته', missingName: 'نوم نشته', missingWarehouse: 'ګدام نشته',
    noValidRows: 'په دې فایل کې کومه کرښه ونه موندل شوه', csvColumnsMissing: 'CSV باید دا کالمونه ولري: barcode, name, warehouse, price',
    row: 'کرښه',
    sellMode: 'د پلورلو حالت', sellScanHint: 'د پلورلو لپاره سکن کړئ',
    sellNotFound: 'ونه موندل شو — هېڅ ونه پلورل شو',
    sellNoPrice: (name) => `${name} دلته نرخ نلري — هېڅ ونه پلورل شو`,
    soldToast: (qty, name, left) => `${qty}× ${name} وپلورل شو — ${left} پاتې دي`,
    soldOutToast: (qty, name) => `${qty}× ${name} وپلورل شو — ختم شوی`,
    navDeliv: 'سپارښتنې', deliveries: 'سپارښتنې',
    lowStockBanner: (n) => `${n} توکي لږ پاتې دي`, orderNow: 'اوس یې وغواړئ ›',
    newOrder: 'نوې غوښتنه', stockTake: 'د موجودي شمېرنه', suppliers: 'عرضه کوونکي', comparePrices: 'نرخونه پرتله کړئ',
    orders: 'غوښتنې', noOrders: 'تر اوسه غوښتنه نشته. "نوې غوښتنه" کېکاږئ.',
    stockTakes: 'شمېرنې', noStockTakes: 'تر اوسه شمېرنه نشته.',
    st_draft: 'مسوده', st_sent: 'لېږل شوې', st_delivered: 'رسېدلې', st_cancelled: 'لغوه شوې',
    itemsN: (n) => `${n} توکي`,
    mySuppliers: 'زما عرضه کوونکي', noSuppliers: 'تر اوسه عرضه کوونکی نشته. خپل اضافه کړئ، یا لاندې د انګلستان عمده پلورونکی غوره کړئ.',
    addSupplier: 'عرضه کوونکی اضافه کړئ', ukWholesalers: 'د انګلستان عمده پلورونکي', findNearMe: 'نږدې عمده پلورنځی ومومئ',
    add: 'اضافه', added: 'اضافه شو ✔', openWebsite: 'ویب پاڼه', call: 'زنګ',
    supplier: 'عرضه کوونکی', supName: 'د عرضه کوونکي نوم', branch: 'څانګه / سیمه', website: 'ویب پاڼه',
    phone: 'تلیفون', whatsapp: 'د واټساپ شمېره', notes: 'یادښتونه',
    deleteSupplier: 'عرضه کوونکی ړنګ کړئ', confirmDeleteSupplier: 'دا عرضه کوونکی او نرخونه یې ړنګ شي؟',
    supplierPrices: 'د عرضه کوونکو نرخونه', supplierPricesHint: 'دا عرضه کوونکی تاسو ته څومره نرخ اخلي. که یې نه پلوري، خالي یې پرېږدئ.',
    importPrices: 'د نرخونو CSV ننویستل', pricesCsvHint: 'د CSV کالمونه: barcode, price',
    pricesImported: (n, bad) => `${n} نرخونه خوندي شول ✔${bad ? ` · ${bad} بارکوډونه ونه موندل شول` : ''}`,
    cheapest: 'تر ټولو ارزان', noSupplierPrices: 'تر اوسه د عرضه کوونکو نرخونه نشته — په سپارښتنې › عرضه کوونکي کې یې اضافه کړئ.',
    order: 'غوښتنه', chooseSupplier: 'عرضه کوونکی غوره کړئ…', deliverTo: 'چېرته ورسېږي', items: 'توکي',
    addLowStock: 'لږ پاتې توکي اضافه کړئ', addItemPh: 'د اضافه کولو لپاره توکی ولټوئ…', noItems: 'تر اوسه توکي نشته', total: 'ټول',
    saveDraft: 'مسوده خوندي کړئ', sendWhatsapp: 'په واټساپ ولېږئ', sendEmail: 'په بریښنالیک ولېږئ', shareOrder: 'غوښتنه شریکه / کاپي کړئ',
    markDelivered: 'سامان راورسېد — موجودي ته یې اضافه کړئ', cancelOrder: 'غوښتنه لغوه کړئ', deleteOrder: 'غوښتنه ړنګه کړئ',
    confirmDelivered: 'د دې غوښتنې ټول توکي موجودي ته اضافه شي؟', deliveredToast: (n) => `د ${n} توکو موجودي اضافه شوه ✔`,
    needSupplier: 'لومړی عرضه کوونکی غوره کړئ', needItems: 'لږ تر لږه یو توکی اضافه کړئ',
    confirmCancelOrder: 'دا غوښتنه لغوه شي؟', confirmDeleteOrder: 'دا غوښتنه ړنګه شي؟',
    copied: 'غوښتنه کاپي شوه ✔ — په پیغام کې یې ولګوئ', noContactInfo: 'دې عرضه کوونکي ته د واټساپ شمېره یا بریښنالیک اضافه کړئ',
    scanToCount: 'د شمېرلو لپاره سکن کړئ', countScanHint: 'هر توکی سکن کړئ ترڅو وشمېرل شي',
    expected: 'اټکل شوې', counted: 'شمېرل شوي', addPhoto: 'عکس اضافه کړئ', photos: 'عکسونه',
    finishStockTake: 'شمېرنه پای ته ورسوئ او خوندي یې کړئ',
    confirmStockTake: (n) => `${n} شمېرل شوي توکي خوندي شي؟ موجودي به شمېرل شوو شمېرو ته بدله شي.`,
    nothingCounted: 'لومړی لږ تر لږه یو توکی وشمېرئ', countedToast: (name, n) => `${name}: ${n} شمېرل شوي`,
    stockTakeSaved: 'شمېرنه خوندي شوه ✔', clearCount: 'پاک کړئ', confirmClearCount: 'ټولې شمېرې او عکسونه پاک شي؟',
    report: 'د شمېرنې راپور', matched: 'سم', over: 'زیات', short: 'کم',
    downloadCsv: 'CSV ډاونلوډ کړئ', savePdf: 'د PDF په توګه خوندي / چاپ کړئ', by: 'لخوا', difference: 'توپیر',
    pcTitle: 'په نورو دوکانونو کې نرخونه', pcCheck: 'Poundland، Yorkshire Trading او Home Bargains وګورئ', pcCheckAgain: 'بیا وګورئ',
    pcChecking: 'نور دوکانونه کتل کیږي… (تر یوې دقیقې پورې)', pcSameBarcode: 'ورته بارکوډ', pcSimilar: 'ورته توکی',
    pcNotFoundAt: (list) => `په ${list} کې ونه موندل شو`, pcChecked: (d) => `کتل شوی ${d}`,
    pcDearer: (d, shop) => `تاسو له ${shop} څخه ${d} ګران یاست`, pcCheaper: (d, shop) => `تاسو له ${shop} څخه ${d} ارزان یاست`,
    pcSame: (shop) => `له ${shop} سره ورته نرخ`, pcLimit: 'د نن ورځې د نرخ کتلو حد پوره شو — سبا بیا هڅه وکړئ.',
    pcNotReady: 'د نرخ کتل لا فعال شوي نه دي.',
    autofillLooking: 'دا بارکوډ لټول کیږي…', autofillFound: 'نوم او عکس له یوه خلاص ډیټابیس څخه ډک شول — وګورئ چې سم دي.',
    photoCredit: 'عکس: Open Food Facts contributors, CC BY-SA',
    navAi: 'مرستیال', aiNewChat: 'نوی', aiPlaceholder: 'په هره ژبه هر څه وپوښتئ…',
    aiHello: 'ستاسو د دوکان مرستیال', aiIntro: 'د موجودي، پلور، نرخونو، VAT، د کارګرانو معاش یا اعلانونو په اړه وپوښتئ — په پښتو، دری، اردو، العربية یا English. د رسید لوستلو لپاره کامره کېکاږئ.',
    aiS1: 'کوم توکي لږ پاتې دي؟', aiS2: 'په دې اونۍ کې پلور څنګه و؟',
    aiS3: 'د ۲۴ قطیو یو کارټن £9.60 ex VAT دی. په څو یې وپلورم؟', aiS4: 'د اونۍ پای د تخفیف لپاره د فیسبوک پوسټ ولیکه',
    aiCopy: 'کاپي', aiOpenOrder: 'مسوده غوښتنه پرانیزئ',
    aiNotReady: 'مرستیال لا فعال شوی نه دی. د ScanStock مالک باید د AI کیلي اضافه کړي.',
    aiLimit: 'د دې میاشتې د مرستیال حد پوره شو. د میاشتې په لومړۍ نېټه بیا پیلېږي.',
    aiTooLong: 'دا خبرې اترې اوږدې دي — د نوي پیل لپاره "نوی" کېکاږئ.',
    aiReadingInvoice: 'رسید لوستل کیږي…', aiInvoiceT: 'رسید', aiNoLines: 'په دې عکس کې د توکو کرښې ونه موندل شوې.',
    aiNotMatched: 'ستاسو په توکو کې نشته', aiUnitCost: 'د یوه بیه', aiShelf: 'د پلور نرخ',
    aiSavePrices: 'د عرضه کوونکي نرخونه خوندي کړئ', aiReceive: 'سامان راورسېد — موجودي ته یې اضافه کړئ', aiSetShelf: 'د پلور نرخونه وټاکئ',
    aiPricesSaved: (n) => `${n} د عرضه کوونکي نرخونه خوندي شول ✔`,
    aiShelfSaved: (n) => `${n} د پلور نرخونه تازه شول ✔`,
    aiConfirmShelf: (n, wh) => `په ${wh} کې ${n} د پلور نرخونه وټاکل شي؟`,
    aiConfirmReceive: (n, wh) => `په ${wh} کې ${n} توکي موجودي ته اضافه شي؟`,
    aiPickSupplier: 'دا رسید د کوم عرضه کوونکي دی؟', aiExVat: 'ex VAT',
  },
};
const LANG_NAMES = { en: 'English', ps: 'پښتو' };
let lang = localStorage.getItem('ss_lang') || 'en';
function t(key, ...args) {
  const v = (I18N[lang] && I18N[lang][key]) ?? I18N.en[key] ?? key;
  return typeof v === 'function' ? v(...args) : v;
}
function applyLang() {
  document.documentElement.lang = lang;
  document.documentElement.dir = lang === 'ps' ? 'rtl' : 'ltr';
  document.querySelectorAll('[data-i18n]').forEach((el) => (el.textContent = t(el.dataset.i18n)));
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => (el.placeholder = t(el.dataset.i18nPh)));
  document.querySelectorAll('.price-text').forEach((el) => (el.textContent = PRICE_TEXT[lang] || PRICE_TEXT.en));
  document.querySelectorAll('.lang-row').forEach(renderLangRowIn);
}
function setLang(l) { lang = l; localStorage.setItem('ss_lang', l); applyLang(); renderAll(); }
function renderLangRowIn(row) {
  row.innerHTML = '';
  for (const code of Object.keys(I18N)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.textContent = LANG_NAMES[code];
    if (code === lang) b.classList.add('on');
    b.onclick = () => setLang(code);
    row.appendChild(b);
  }
}

// ---------------- State ----------------
const WH_COLORS = ['#2554D4', '#B8790A', '#D6478F', '#1A9E6B', '#7C5CFA', '#E0692E'];
const ICON = (name) => `<svg class="icon"><use href="#i-${name}"></use></svg>`;
let session = null;
let member = null;      // { id, display_name, role, business_id }
let business = null;    // ss_businesses row
let warehouses = [];
let products = [];      // ss_products rows
let stock = {};         // `${product_id}|${warehouse_id}` -> {price, stock}
let members = [];
let currentWhId = localStorage.getItem('ss_current_wh') || null;
let currentProductId = null;
let editingProductId = null;
let formPhoto = null;        // data URL for preview / upload
let formPhotoChanged = false;
let lastUnknownBarcode = '';
let scanMode = 'lookup';
let scanReturnTo = 'home';
let sellQty = 1;
let sellBusy = false;
let offline = false;

const $ = (id) => document.getElementById(id);
const isOwner = () => member && member.role === 'owner';
const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const money = (n) => (business?.currency || '$') + Number(n).toFixed(2);
const stKey = (p, w) => `${p}|${w}`;
const getWh = (id) => warehouses.find((w) => w.id === id);
const stockClass = (s) => (s <= 0 ? 'stock-out' : s <= 5 ? 'stock-low' : 'stock-ok');
const stockLabel = (s) => (s <= 0 ? t('outStock') : s <= 5 ? `${t('lowStock')} · ${s}` : `${t('inStock')} · ${s}`);

function toast(msg, ms = 2400) {
  const el = $('toast');
  el.textContent = msg;
  el.classList.add('show');
  clearTimeout(el._t);
  el._t = setTimeout(() => el.classList.remove('show'), ms);
}
function busy(on) { $('busy').style.display = on ? 'flex' : 'none'; }

function showScreen(name) {
  document.querySelectorAll('.screen').forEach((s) => s.classList.remove('active'));
  $('screen-' + name).classList.add('active');
  if (name === 'home') renderHome();
  if (name === 'admin') renderAdmin();
  if (name === 'keypad') { keypadValue = ''; renderKeypadDisplay(); }
  if (name === 'subscribe') renderSubscribe();
  if (name === 'deliveries') renderDeliveries();
  if (name === 'suppliers') renderSuppliers();
  if (name === 'stocktake') renderStocktake();
  if (name === 'assistant') renderAssistant();
  window.scrollTo(0, 0);
}

// ---------------- Data loading ----------------
function cacheSave() {
  try {
    localStorage.setItem('ss_cache', JSON.stringify({ member, business, warehouses, products, stock, members }));
  } catch (e) { /* cache is best-effort */ }
}
function cacheLoad() {
  try {
    const c = JSON.parse(localStorage.getItem('ss_cache'));
    if (!c) return false;
    ({ member, business, warehouses, products, stock, members } = { members: [], ...c });
    return !!(member && business);
  } catch (e) { return false; }
}

async function loadAll() {
  const uid = session.user.id;
  const { data: mem, error: memErr } = await sb.from('ss_members').select('*').eq('user_id', uid).maybeSingle();
  if (memErr) throw memErr;
  if (!mem) return false; // authenticated but no business yet
  member = mem;
  const [bizQ, whQ, prodQ, stockQ, memQ] = await Promise.all([
    sb.from('ss_businesses').select('*').eq('id', mem.business_id).single(),
    sb.from('ss_warehouses').select('*').eq('business_id', mem.business_id).order('created_at'),
    sb.from('ss_products').select('*').eq('business_id', mem.business_id).order('created_at', { ascending: false }),
    sb.from('ss_stock').select('*').eq('business_id', mem.business_id),
    sb.from('ss_members').select('id, display_name, role, created_at').eq('business_id', mem.business_id).order('created_at'),
  ]);
  for (const q of [bizQ, whQ, prodQ, stockQ, memQ]) if (q.error) throw q.error;
  business = bizQ.data;
  warehouses = whQ.data;
  products = prodQ.data;
  members = memQ.data;
  stock = {};
  for (const r of stockQ.data) stock[stKey(r.product_id, r.warehouse_id)] = { price: r.price == null ? null : Number(r.price), stock: r.stock };
  if (!warehouses.find((w) => w.id === currentWhId)) currentWhId = warehouses[0]?.id || null;
  offline = false;
  cacheSave();
  return true;
}

let realtimeChannel = null;
function subscribeRealtime() {
  if (realtimeChannel || !business) return;
  let timer = null;
  const refresh = () => { clearTimeout(timer); timer = setTimeout(async () => { try { await loadAll(); renderAll(); } catch (e) {} }, 400); };
  realtimeChannel = sb.channel('ss-live');
  for (const table of ['ss_products', 'ss_stock', 'ss_warehouses', 'ss_businesses']) {
    realtimeChannel.on('postgres_changes', { event: '*', schema: 'public', table, filter: table === 'ss_businesses' ? `id=eq.${business.id}` : `business_id=eq.${business.id}` }, refresh);
  }
  realtimeChannel.subscribe();
}

// ---------------- Subscription / trial ----------------
function trialDaysLeft() {
  if (!business) return 0;
  return Math.max(0, Math.ceil((new Date(business.trial_ends_at) - Date.now()) / 86400000));
}
function subscriptionOk() {
  return business && (business.subscription_status === 'active' || (business.subscription_status === 'trial' && trialDaysLeft() > 0));
}
function renderTrialBanner() {
  const el = $('trial-banner');
  if (!business || business.subscription_status === 'active') { el.style.display = 'none'; return; }
  const d = trialDaysLeft();
  if (d > 0) {
    el.style.display = 'block';
    el.className = 'trial-banner ' + (d <= 3 ? 'warn' : '');
    el.textContent = t('trialLeft', d);
  } else {
    el.style.display = 'block';
    el.className = 'trial-banner over';
    el.textContent = t('trialOver');
  }
}
function enforceSubscription() {
  if (business && !subscriptionOk() && isOwner()) { showScreen('subscribe'); return true; }
  return false;
}

// ---------------- Routing ----------------
async function route() {
  const { data } = await sb.auth.getSession();
  session = data.session;
  if (!session) { showScreen('landing'); return; }
  busy(true);
  try {
    const has = await loadAll();
    busy(false);
    if (!has) {
      // Owner signed up but business not created yet (e.g. closed the tab mid-signup)
      showScreen('createbiz');
      return;
    }
    subscribeRealtime();
    if (enforceSubscription()) return;
    showScreen('home');
    if (isOwner()) {
      // supplier prices for the detail screen, low-stock data. If the Deliveries tables
      // aren't migrated yet, hide the tabs that need them instead of showing errors.
      loadDeliveries().then(() => { if (!delivAvailable) { delivAvailable = true; renderHome(); } })
        .catch((e) => { if (isMissingTableError(e)) { delivAvailable = false; renderHome(); } });
    }
  } catch (e) {
    busy(false);
    if (cacheLoad()) {
      offline = true;
      toast(t('offline'), 4000);
      showScreen('home');
    } else {
      console.error(e);
      toast(t('errGeneric'));
      showScreen('landing');
    }
  }
}

// ---------------- Auth ----------------
async function ownerSignup() {
  const email = $('su-email').value.trim();
  const pw = $('su-password').value;
  const bizName = $('su-bizname').value.trim();
  const myName = $('su-myname').value.trim();
  if (!email || !bizName) { toast(t('errGeneric')); return; }
  if (pw.length < 8) { toast(t('pwShort')); return; }
  busy(true);
  // Signup runs through an edge function that creates the account pre-confirmed
  // plus the business + first warehouse atomically — no email confirmation step.
  const { error } = await callFn('ss-signup', { email, password: pw, business_name: bizName, display_name: myName });
  if (error) { busy(false); toast(error, 4000); return; }
  const { error: liErr } = await sb.auth.signInWithPassword({ email, password: pw });
  busy(false);
  if (liErr) { toast(liErr.message); return; }
  await route();
}

async function createBusinessFlow(bizName, myName) {
  busy(true);
  const { error } = await sb.rpc('ss_create_business', { p_name: bizName, p_display_name: myName || 'Owner' });
  busy(false);
  if (error && !/already a member/.test(error.message)) { toast(error.message); showScreen('createbiz'); return; }
  localStorage.removeItem('ss_pending_biz');
  await route();
}

async function ownerLogin() {
  const email = $('li-email').value.trim();
  const pw = $('li-password').value;
  busy(true);
  const { error } = await sb.auth.signInWithPassword({ email, password: pw });
  busy(false);
  if (error) { toast(error.message); return; }
  await afterLogin();
}

async function afterLogin() {
  const { data } = await sb.auth.getSession();
  session = data.session;
  // finish business creation if signup was interrupted
  const pending = localStorage.getItem('ss_pending_biz');
  const { data: mem } = await sb.from('ss_members').select('id').eq('user_id', session.user.id).maybeSingle();
  if (!mem && pending) {
    const { bizName, myName } = JSON.parse(pending);
    await createBusinessFlow(bizName, myName);
    return;
  }
  await route();
}

async function forgotPassword() {
  const email = $('li-email').value.trim() || prompt(t('email'));
  if (!email) return;
  const { error } = await sb.auth.resetPasswordForEmail(email, { redirectTo: location.origin + location.pathname });
  toast(error ? error.message : t('checkEmail'), 4000);
}

async function workerLogin() {
  const code = $('wl-code').value.trim().toUpperCase();
  const pin = $('wl-pin').value.trim();
  if (code.length !== 6 || !/^\d{4,6}$/.test(pin)) { toast(t('wrongLogin')); return; }
  busy(true);
  const email = `w-${code.toLowerCase()}-${pin}@workers.scanstock.app`;
  const password = `SS-${code}-${pin}`;
  const { error } = await sb.auth.signInWithPassword({ email, password });
  busy(false);
  if (error) { toast(t('wrongLogin')); return; }
  await route();
}

async function logout() {
  if (realtimeChannel) { sb.removeChannel(realtimeChannel); realtimeChannel = null; }
  await sb.auth.signOut();
  member = business = null; products = []; warehouses = []; stock = {}; members = [];
  suppliers = []; supplierPrices = {}; orders = []; stocktakes = []; delivLoaded = false; stDraft = null;
  localStorage.removeItem('ss_cache');
  localStorage.removeItem('ss_stocktake_draft');
  localStorage.removeItem(AI_STORE);
  aiHistory = []; aiView = [];
  showScreen('landing');
}

// Handle "create business" screen (interrupted signup)
async function createBizSubmit() {
  const bizName = $('cb-bizname').value.trim();
  const myName = $('cb-myname').value.trim();
  if (!bizName) { toast(t('errGeneric')); return; }
  await createBusinessFlow(bizName, myName);
}

// ---------------- Home ----------------
function renderHome() {
  const w = getWh(currentWhId);
  $('home-wh-name').textContent = w ? w.name : '—';
  $('home-wh-dot').style.background = w ? w.color : '#9AA3B5';
  $('nav-admin').style.display = isOwner() ? 'flex' : 'none';
  $('nav-deliv').style.display = isOwner() && delivAvailable ? 'flex' : 'none';
  $('nav-ai').style.display = isOwner() && delivAvailable ? 'flex' : 'none';
  $('nav-deliv2').style.display = delivAvailable ? 'flex' : 'none';
  $('nav-ai2').style.display = delivAvailable ? 'flex' : 'none';
  renderTrialBanner();
  renderHomeList();
}
function renderHomeList() {
  const q = $('search-input').value.trim().toLowerCase();
  const grid = $('home-grid');
  const list = products.filter((p) => !q || p.name.toLowerCase().includes(q) || p.barcode.includes(q));
  grid.innerHTML = '';
  const empty = $('home-empty');
  empty.style.display = products.length ? 'none' : 'block';
  empty.querySelector('span[data-i18n]').textContent = isOwner() ? t('noProducts') : t('noProductsWorker');
  for (const p of list) {
    const e = stock[stKey(p.id, currentWhId)];
    const card = document.createElement('button');
    card.type = 'button';
    card.className = 'prod-card';
    card.onclick = () => showProduct(p.id);
    const priceHtml = e && e.price != null
      ? `<div class="price">${money(e.price)}</div><span class="stock-chip ${stockClass(e.stock)}">${stockLabel(e.stock)}</span>`
      : `<div class="price none">${t('noPrice')}</div>`;
    card.innerHTML = `
      <div class="thumb-wrap">${p.photo_url ? `<img class="thumb" loading="lazy" src="${esc(p.photo_url)}" alt="">` : `<div class="thumb ph">${ICON('box')}</div>`}</div>
      <div class="info"><div class="name">${esc(p.name)}</div>${priceHtml}</div>`;
    grid.appendChild(card);
  }
}

// ---------------- Warehouse picker ----------------
function openWhPicker() {
  const list = $('wh-picker-list');
  list.innerHTML = '';
  for (const w of warehouses) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'wh-row';
    b.innerHTML = `<span class="dot" style="background:${w.color}"></span>
      <span class="grow wname">${esc(w.name)}</span>
      ${w.id === currentWhId ? '<span style="color:var(--green); font-size:20px">✔</span>' : ''}`;
    b.onclick = () => {
      currentWhId = w.id;
      localStorage.setItem('ss_current_wh', w.id);
      $('wh-picker').classList.remove('open');
      renderHome();
    };
    list.appendChild(b);
  }
  $('wh-picker').classList.add('open');
}

// ---------------- Product lookup / detail ----------------
function lookupBarcode(code) {
  code = String(code).trim();
  const p = products.find((p) => p.barcode === code);
  if (p) showProduct(p.id);
  else {
    lastUnknownBarcode = code;
    $('notfound-code').textContent = code;
    $('notfound-add').style.display = isOwner() ? 'block' : 'none';
    showScreen('notfound');
  }
}

function showProduct(id) {
  const p = products.find((p) => p.id === id);
  if (!p) return;
  currentProductId = id;
  $('detail-edit').style.display = isOwner() ? 'flex' : 'none';
  const body = $('detail-body');
  const cur = getWh(currentWhId);
  const e = stock[stKey(p.id, currentWhId)];
  let mainBox;
  if (e && e.price != null) {
    mainBox = `
      <div class="price-box" style="border-color:${e.stock > 0 ? 'var(--green)' : 'var(--red)'}">
        <span class="dot" style="background:${cur.color}"></span>
        <div class="grow">
          <div class="wh-name">${esc(cur.name)}</div>
          <div class="amount ${e.stock > 0 ? '' : 'out'}">${money(e.price)}</div>
          <span class="stock-chip ${stockClass(e.stock)}">${stockLabel(e.stock)}</span>
        </div>
      </div>`;
  } else {
    mainBox = `
      <div class="price-box" style="border-color:var(--border)">
        <span class="dot" style="background:${cur ? cur.color : '#9AA3B5'}"></span>
        <div class="grow">
          <div class="wh-name">${esc(cur ? cur.name : '—')}</div>
          <div class="amount out">${t('noPrice')}</div>
        </div>
      </div>`;
  }
  const otherRows = warehouses.filter((w) => w.id !== currentWhId).map((w) => {
    const we = stock[stKey(p.id, w.id)];
    const priceHtml = we && we.price != null
      ? `<div class="wprice">${money(we.price)}</div><span class="stock-chip ${stockClass(we.stock)}">${stockLabel(we.stock)}</span>`
      : `<div class="wprice none">${t('noPrice')}</div>`;
    return `
      <button type="button" class="wh-row" data-wh="${w.id}">
        <span class="dot" style="background:${w.color}"></span>
        <div class="grow"><div class="wname">${esc(w.name)}</div></div>
        <div style="text-align:end">${priceHtml}</div>
      </button>`;
  }).join('');
  body.innerHTML = `
    ${p.photo_url ? `<img class="detail-photo" src="${esc(p.photo_url)}" alt="">` : `<div class="detail-photo ph">${ICON('box')}</div>`}
    ${isOpenDbPhoto(p.photo_url) ? `<div class="photo-credit">${t('photoCredit')}</div>` : ''}
    <div class="detail-info">
      <div>
        <div class="detail-name">${esc(p.name)}</div>
        <div class="detail-barcode">▮▮▮ ${esc(p.barcode)}</div>
      </div>
      ${mainBox}
      ${otherRows ? `<div class="section-label">${t('otherWh')}</div><div class="other-wh-list">${otherRows}</div>` : ''}
      ${supplierCompareHtml(p.id)}
      ${isOwner() && delivAvailable ? '<div id="comp-wrap"></div>' : ''}
    </div>`;
  body.querySelectorAll('[data-wh]').forEach((b) => (b.onclick = () => {
    currentWhId = b.dataset.wh;
    localStorage.setItem('ss_current_wh', currentWhId);
    showProduct(currentProductId);
  }));
  body.querySelectorAll('[data-sup]').forEach((b) => (b.onclick = () => openSupplier(b.dataset.sup)));
  if (isOwner() && delivAvailable) { renderCompetitor(p.id); loadCompetitorCache(p.id); }
  showScreen('detail');
}

// ---------------- Keypad ----------------
let keypadValue = '';
function buildKeypad() {
  const pad = $('keypad');
  const keys = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '⌫', '0', 'GO'];
  pad.innerHTML = '';
  for (const k of keys) {
    const b = document.createElement('button');
    b.type = 'button';
    b.innerHTML = k === 'GO' ? ICON('check') : k;
    if (k === 'GO') b.className = 'go';
    if (k === '⌫') b.className = 'del';
    b.onclick = () => {
      if (k === 'GO') {
        if (!keypadValue) return;
        if (scanMode === 'sell') { handleSell(keypadValue); keypadValue = ''; renderKeypadDisplay(); return; }
        if (scanMode === 'count') { handleCount(keypadValue); keypadValue = ''; renderKeypadDisplay(); return; }
        lookupBarcode(keypadValue);
        return;
      }
      if (k === '⌫') keypadValue = keypadValue.slice(0, -1);
      else if (keypadValue.length < 20) keypadValue += k;
      renderKeypadDisplay();
    };
    pad.appendChild(b);
  }
}
function renderKeypadDisplay() {
  $('keypad-display').innerHTML = keypadValue ? esc(keypadValue) : `<span class="ph">${t('keypadPh')}</span>`;
}

// ---------------- Scanner ----------------
// Two decoders: the browser's native BarcodeDetector (fast, Android Chrome) and the
// bundled ZXing (everything else, notably iPhone Safari). Two real bugs fixed here:
//  1. ZXing's decodeFromVideoElementContinuously() waits for the video's 'playing'
//     event, but we already called video.play() — so the event had fired and ZXing
//     never started decoding. Camera showed, nothing ever scanned (all iPhones).
//     We now run our own decode loop over reader.decode(video).
//  2. Some browsers expose BarcodeDetector but can't decode retail barcodes with it
//     (no ean_13 support, or detect() always returns []). We check supported formats,
//     and start ZXing as well if the native detector hasn't found anything in 3s.
const SCAN_FORMATS_NATIVE = ['ean_13', 'ean_8', 'upc_a', 'upc_e', 'code_128', 'code_39', 'itf', 'qr_code'];
const SCAN_FORMATS_ZXING = [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E,
  BarcodeFormat.CODE_128, BarcodeFormat.CODE_39, BarcodeFormat.ITF, BarcodeFormat.QR_CODE];
const CONTINUOUS_MODES = ['sell', 'count'];
let scanStream = null;
let scanActive = false;
let scanSession = 0;      // bumps on every start/stop so stale loops exit
let zxingSession = -1;
let nativeDetector = null;
let lastHit = { code: '', at: 0 };

async function nativeFormats() {
  if (!('BarcodeDetector' in window)) return null;
  try {
    const supported = await window.BarcodeDetector.getSupportedFormats();
    const f = SCAN_FORMATS_NATIVE.filter((x) => supported.includes(x));
    return f.includes('ean_13') ? f : null;
  } catch (e) { return null; }
}

async function startScan(mode) {
  scanMode = mode;
  scanReturnTo = mode === 'form' ? 'form' : mode === 'count' ? 'stocktake' : 'home';
  $('scan-err').style.display = 'none';
  $('sell-qty-bar').classList.toggle('show', CONTINUOUS_MODES.includes(mode));
  $('scan-hint').textContent = mode === 'sell' ? t('sellScanHint') : mode === 'count' ? t('countScanHint') : t('scanHint');
  showScreen('scan');
  const video = $('scan-video');
  const session = ++scanSession;
  lastHit = { code: '', at: 0 };
  try {
    scanStream = await navigator.mediaDevices.getUserMedia({
      video: { facingMode: 'environment', width: { ideal: 1280 }, height: { ideal: 720 } },
      audio: false,
    });
    if (session !== scanSession) { scanStream.getTracks().forEach((tr) => tr.stop()); return; } // closed while asking permission
    video.srcObject = scanStream;
    await video.play();
    scanActive = true;
    const formats = await nativeFormats();
    if (formats) {
      try {
        nativeDetector = new window.BarcodeDetector({ formats });
        nativeLoop(video, session);
        setTimeout(() => { if (scanActive && session === scanSession && !lastHit.at) zxingLoop(video, session); }, 3000);
        return;
      } catch (e) { /* fall through to ZXing */ }
    }
    zxingLoop(video, session);
  } catch (err) {
    if (session === scanSession) $('scan-err').style.display = 'flex';
  }
}
async function nativeLoop(video, session) {
  let failures = 0;
  while (scanActive && session === scanSession) {
    try {
      const codes = await nativeDetector.detect(video);
      failures = 0;
      if (codes.length && codes[0].rawValue) onScanResult(codes[0].rawValue);
    } catch (e) {
      if (++failures >= 5) { zxingLoop(video, session); return; } // native detector is broken here
    }
    await new Promise((r) => setTimeout(r, 160));
  }
}
function zxingLoop(video, session) {
  if (zxingSession === session) return; // already running for this scan
  zxingSession = session;
  const hints = new Map([[DecodeHintType.POSSIBLE_FORMATS, SCAN_FORMATS_ZXING], [DecodeHintType.TRY_HARDER, true]]);
  const reader = new BrowserMultiFormatReader(hints); // fresh reader: its capture canvas is sized to this stream
  const tick = () => {
    if (!scanActive || session !== scanSession) return;
    if (video.readyState >= 2 && video.videoWidth > 0) {
      try {
        const r = reader.decode(video);
        if (r) onScanResult(r.getText());
      } catch (e) { /* NotFound on most frames — keep going */ }
    }
    setTimeout(tick, 120);
  };
  tick();
}
function onScanResult(code) {
  if (!scanActive) return;
  code = String(code).trim();
  if (CONTINUOUS_MODES.includes(scanMode)) {
    // camera keeps seeing the same barcode for a while — one hit per item
    const now = Date.now();
    if (code === lastHit.code && now - lastHit.at < 1800) return;
    if (scanMode === 'sell' && sellBusy) return;
    lastHit = { code, at: now };
    if (navigator.vibrate) navigator.vibrate(80);
    if (scanMode === 'sell') handleSell(code); else handleCount(code);
    return;
  }
  lastHit = { code, at: Date.now() };
  stopScan();
  if (navigator.vibrate) navigator.vibrate(80);
  if (scanMode === 'form') { $('form-barcode').value = code; showScreen('form'); maybeAutofill(); }
  else lookupBarcode(code);
}
function stopScan() {
  scanActive = false;
  scanSession++;
  if (scanStream) { scanStream.getTracks().forEach((tr) => tr.stop()); scanStream = null; }
  $('scan-video').srcObject = null;
}

// ---------------- Sell mode ----------------
function startSellMode() {
  if (enforceSubscription()) return;
  sellQty = 1;
  updateSellQtyUI();
  startScan('sell');
}
function updateSellQtyUI() { $('sell-qty-val').textContent = '×' + sellQty; }
async function handleSell(code) {
  sellBusy = true;
  try {
    code = String(code).trim();
    const p = products.find((p) => p.barcode === code);
    if (!p) { toast(t('sellNotFound')); return; }
    const e = stock[stKey(p.id, currentWhId)];
    if (!e || e.price == null) { toast(t('sellNoPrice', p.name)); return; }
    const qty = sellQty;
    const { data, error } = await sb.rpc('ss_record_sale', { p_product_id: p.id, p_warehouse_id: currentWhId, p_qty: qty });
    if (error) { toast(error.message || t('errGeneric')); return; }
    const row = Array.isArray(data) ? data[0] : data;
    const newStock = row ? row.new_stock : e.stock - qty;
    stock[stKey(p.id, currentWhId)] = { ...e, stock: newStock };
    cacheSave();
    toast(newStock > 0 ? t('soldToast', qty, p.name, newStock) : t('soldOutToast', qty, p.name));
    sellQty = 1;
    updateSellQtyUI();
  } finally {
    setTimeout(() => { sellBusy = false; }, 700); // brief cooldown so a still-framed barcode isn't re-sold instantly
  }
}

// ---------------- Admin ----------------
function renderAdmin() {
  if (!isOwner()) { showScreen('home'); return; }
  $('admin-code').textContent = business ? business.join_code : '—';
  $('admin-count').textContent = products.length;
  const subEl = $('admin-substatus');
  if (business.subscription_status === 'active') { subEl.textContent = t('active'); subEl.className = 'sub-status ok'; }
  else if (trialDaysLeft() > 0) { subEl.textContent = t('trialLeft', trialDaysLeft()); subEl.className = 'sub-status'; }
  else { subEl.textContent = t('trialOver'); subEl.className = 'sub-status over'; }
  const list = $('admin-list');
  list.innerHTML = '';
  for (const p of products) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'admin-row';
    b.onclick = () => editProduct(p.id);
    const whCount = warehouses.filter((w) => stock[stKey(p.id, w.id)]?.price != null).length;
    b.innerHTML = `
      ${p.photo_url ? `<img loading="lazy" src="${esc(p.photo_url)}" alt="">` : `<div class="mini-ph">${ICON('box')}</div>`}
      <div class="grow">
        <div class="name">${esc(p.name)}</div>
        <div class="sub">▮▮ ${esc(p.barcode)} · ${whCount} ${ICON('factory')}</div>
      </div>
      <span class="chev">›</span>`;
    list.appendChild(b);
  }
}

// Warehouses sheet
function openWhManager() {
  const list = $('wh-manager-list');
  list.innerHTML = '';
  for (const w of warehouses) {
    const row = document.createElement('div');
    row.className = 'wh-row';
    row.innerHTML = `<span class="dot" style="background:${w.color}"></span>`;
    const input = document.createElement('input');
    input.value = w.name;
    input.className = 'inline-edit';
    input.onchange = async () => {
      const name = input.value.trim();
      if (!name) return;
      const { error } = await sb.from('ss_warehouses').update({ name }).eq('id', w.id);
      if (error) toast(error.message); else { w.name = name; renderHome(); }
    };
    const del = document.createElement('button');
    del.type = 'button';
    del.innerHTML = ICON('trash');
    del.className = 'icon-only';
    del.onclick = () => deleteWarehouse(w.id);
    row.appendChild(input);
    row.appendChild(del);
    list.appendChild(row);
  }
  $('wh-manager').classList.add('open');
}
async function addWarehouse() {
  const input = $('new-wh-name');
  const name = input.value.trim();
  if (!name) return;
  const color = WH_COLORS[warehouses.length % WH_COLORS.length];
  const { data, error } = await sb.from('ss_warehouses').insert({ business_id: business.id, name, color }).select().single();
  if (error) { toast(error.message); return; }
  warehouses.push(data);
  input.value = '';
  cacheSave();
  openWhManager();
}
async function deleteWarehouse(id) {
  if (warehouses.length <= 1) { toast(t('needOneWh')); return; }
  if (!confirm(t('confirmDeleteWh'))) return;
  const { error } = await sb.from('ss_warehouses').delete().eq('id', id);
  if (error) { toast(error.message); return; }
  warehouses = warehouses.filter((w) => w.id !== id);
  for (const k of Object.keys(stock)) if (k.endsWith('|' + id)) delete stock[k];
  if (currentWhId === id) currentWhId = warehouses[0].id;
  cacheSave();
  openWhManager();
  renderHome();
}

// Workers sheet
function openWorkers() {
  const list = $('workers-list');
  list.innerHTML = '';
  for (const m of members) {
    const row = document.createElement('div');
    row.className = 'wh-row';
    row.innerHTML = `<span style="font-size:20px;color:var(--accent)">${m.role === 'owner' ? ICON('crown') : ICON('user')}</span>
      <span class="grow wname">${esc(m.display_name)}</span>`;
    if (m.role !== 'owner') {
      const del = document.createElement('button');
      del.type = 'button';
      del.innerHTML = ICON('trash');
      del.className = 'icon-only';
      del.onclick = async () => {
        if (!confirm(t('confirmDeleteWorker'))) return;
        busy(true);
        const { error } = await callWorkersFn({ action: 'delete', member_id: m.id });
        busy(false);
        if (error) { toast(error); return; }
        members = members.filter((x) => x.id !== m.id);
        cacheSave();
        openWorkers();
      };
      row.appendChild(del);
    }
    list.appendChild(row);
  }
  $('workers-sheet').classList.add('open');
}
async function addWorker() {
  const name = $('new-worker-name').value.trim();
  const pin = $('new-worker-pin').value.trim();
  if (!name) { toast(t('needName')); return; }
  if (!/^\d{4,6}$/.test(pin)) { toast(t('pinFormat')); return; }
  busy(true);
  const { error } = await callWorkersFn({ action: 'create', name, pin });
  busy(false);
  if (error) { toast(error); return; }
  $('new-worker-name').value = '';
  $('new-worker-pin').value = '';
  toast(t('workerCreated'), 4000);
  try { await loadAll(); } catch (e) {}
  openWorkers();
}
async function callWorkersFn(body) { return callFn('ss-workers', body); }
async function callFn(name, body) {
  try {
    const { data, error } = await sb.functions.invoke(name, { body });
    if (error) {
      let msg = error.message;
      try { const ctx = await error.context?.json?.(); if (ctx?.error) msg = ctx.error; } catch (e) {}
      return { error: msg };
    }
    return { data };
  } catch (e) {
    return { error: t('errGeneric') };
  }
}

// Settings sheet
function openSettings() {
  $('set-currency').value = business.currency || '$';
  $('settings-sheet').classList.add('open');
}
async function saveCurrency() {
  const c = $('set-currency').value.trim() || '$';
  const { error } = await sb.from('ss_businesses').update({ currency: c }).eq('id', business.id);
  if (error) { toast(error.message); return; }
  business.currency = c;
  cacheSave();
  toast(t('saved'));
  $('settings-sheet').classList.remove('open');
  renderAll();
}

// ---------------- Barcode autofill (open product databases) ----------------
// Open Food Facts / Open Products Facts / Open Beauty Facts: free, open-licensed
// (data ODbL, photos CC BY-SA), CORS-enabled. We link their photo URL directly rather
// than re-hosting it, and show a credit wherever such a photo appears.
const OPEN_DBS = ['https://world.openfoodfacts.org', 'https://world.openproductsfacts.org', 'https://world.openbeautyfacts.org'];
const OPEN_IMG_HOSTS = /^https:\/\/(images|static)\.open(food|products|beauty)facts\.org\//;
const isOpenDbPhoto = (url) => OPEN_IMG_HOSTS.test(String(url || ''));
let formAutoPhoto = null;   // open-database photo URL suggested for the product being edited
let autofillSeq = 0;
async function lookupOpenProduct(barcode) {
  if (!/^\d{8,14}$/.test(barcode)) return null;
  for (const base of OPEN_DBS) {
    try {
      const r = await fetch(`${base}/api/v2/product/${barcode}.json?fields=product_name,product_name_en,brands,quantity,image_front_url,image_url`);
      if (!r.ok) continue;
      const j = await r.json();
      if (j.status !== 1 || !j.product) continue;
      const p = j.product;
      const title = (p.product_name_en || p.product_name || '').trim();
      const brand = String(p.brands || '').split(',')[0].trim();
      const brandWord = brand.split(/\s+/)[0].toLowerCase();
      // brands is often a company name ("COCA-COLA SERVICES SA/NV"): only prefix when the name lacks it
      const name = [brand && title && !title.toLowerCase().includes(brandWord) ? brand : '', title || brand, (p.quantity || '').trim()]
        .filter(Boolean).join(' ').replace(/\s+/g, ' ').slice(0, 120);
      const photo = [p.image_front_url, p.image_url].find((u) => isOpenDbPhoto(u)) || null;
      if (name || photo) return { name, photo };
    } catch (e) { /* offline or blocked: try the next database */ }
  }
  return null;
}
async function maybeAutofill() {
  const barcode = $('form-barcode').value.trim();
  if (!barcode || $('form-name').value.trim() || editingProductId) return;
  const seq = ++autofillSeq;
  $('form-autofill').textContent = t('autofillLooking');
  $('form-autofill').style.display = 'block';
  const hit = await lookupOpenProduct(barcode);
  if (seq !== autofillSeq || $('form-barcode').value.trim() !== barcode) return; // barcode changed meanwhile
  if (!hit) { $('form-autofill').style.display = 'none'; return; }
  if (!$('form-name').value.trim() && hit.name) $('form-name').value = hit.name;
  if (hit.photo && !formPhotoChanged && !formPhoto) {
    formAutoPhoto = hit.photo;
    $('form-photo-credit').style.display = 'block';
    const img = $('photo-preview');
    img.src = hit.photo;
    img.style.display = 'block';
  }
  $('form-autofill').textContent = t('autofillFound');
}

// ---------------- Product form ----------------
function newProduct() {
  editingProductId = null;
  formPhoto = null;
  formPhotoChanged = false;
  formAutoPhoto = null;
  autofillSeq++;
  openForm({ barcode: '', name: '', photo_url: null });
  $('form-title').textContent = t('addProduct');
  $('form-delete').style.display = 'none';
}
function addProductWithBarcode() {
  newProduct();
  $('form-barcode').value = lastUnknownBarcode;
  maybeAutofill();
}
function editProduct(id) {
  const p = products.find((p) => p.id === id);
  if (!p) return;
  editingProductId = id;
  formPhoto = p.photo_url;
  formPhotoChanged = false;
  formAutoPhoto = null;
  autofillSeq++;
  openForm(p);
  $('form-title').textContent = t('editProduct');
  $('form-delete').style.display = 'block';
}
function openForm(p) {
  if (enforceSubscription()) return;
  $('form-barcode').value = p.barcode || '';
  $('form-name').value = p.name || '';
  $('form-autofill').style.display = 'none';
  $('form-photo-credit').style.display = isOpenDbPhoto(p.photo_url) ? 'block' : 'none';
  const img = $('photo-preview');
  if (formPhoto) { img.src = formPhoto; img.style.display = 'block'; }
  else { img.style.display = 'none'; img.removeAttribute('src'); }
  const list = $('form-wh-list');
  list.innerHTML = '';
  for (const w of warehouses) {
    const e = p.id ? stock[stKey(p.id, w.id)] || {} : {};
    const row = document.createElement('div');
    row.className = 'wh-price-row';
    row.dataset.whId = w.id;
    row.innerHTML = `
      <span class="dot" style="background:${w.color}"></span>
      <span class="wname">${esc(w.name)}</span>
      <div><span class="mini-label">${t('price')}</span>
        <input class="price-in" inputmode="decimal" placeholder="—" value="${e.price != null ? e.price : ''}"></div>
      <div><span class="mini-label">${t('stock')}</span>
        <input class="stock-in" inputmode="numeric" placeholder="0" value="${e.stock != null ? e.stock : ''}"></div>`;
    list.appendChild(row);
  }
  showScreen('form');
}
function onPhotoPicked(ev) {
  const file = ev.target.files && ev.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    const img = new Image();
    img.onload = () => {
      const MAX = 800;
      const scale = Math.min(1, MAX / Math.max(img.width, img.height));
      const c = document.createElement('canvas');
      c.width = Math.round(img.width * scale);
      c.height = Math.round(img.height * scale);
      c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
      formPhoto = c.toDataURL('image/jpeg', 0.8);
      formPhotoChanged = true;
      formAutoPhoto = null;
      $('form-photo-credit').style.display = 'none';
      const prev = $('photo-preview');
      prev.src = formPhoto;
      prev.style.display = 'block';
    };
    img.src = reader.result;
  };
  reader.readAsDataURL(file);
  ev.target.value = '';
}
async function uploadPhoto(productId) {
  const blob = await (await fetch(formPhoto)).blob();
  const path = `${business.id}/${productId}.jpg`;
  const { error } = await sb.storage.from('product-photos').upload(path, blob, { upsert: true, contentType: 'image/jpeg' });
  if (error) throw error;
  const { data } = sb.storage.from('product-photos').getPublicUrl(path);
  return `${data.publicUrl}?v=${Date.now()}`; // cache-bust on re-upload
}
async function saveProduct() {
  const barcode = $('form-barcode').value.trim();
  const name = $('form-name').value.trim();
  if (!barcode) { toast(t('needBarcode')); return; }
  if (!name) { toast(t('needName')); return; }
  const dup = products.find((p) => p.barcode === barcode && p.id !== editingProductId);
  if (dup) { toast(t('dupBarcode')); return; }
  busy(true);
  try {
    const id = editingProductId || crypto.randomUUID();
    let photo_url = editingProductId ? (products.find((p) => p.id === id)?.photo_url ?? null) : null;
    if (formPhotoChanged && formPhoto) {
      toast(t('uploadingPhoto'));
      photo_url = await uploadPhoto(id);
    } else if (!photo_url && formAutoPhoto) {
      photo_url = formAutoPhoto; // linked open-database photo (credited in the UI)
    }
    if (editingProductId) {
      const { error } = await sb.from('ss_products').update({ barcode, name, photo_url }).eq('id', id);
      if (error) throw error;
    } else {
      const { error } = await sb.from('ss_products').insert({ id, business_id: business.id, barcode, name, photo_url });
      if (error) throw error;
    }
    // per-warehouse price/stock
    const upserts = [];
    const deletes = [];
    document.querySelectorAll('#form-wh-list .wh-price-row').forEach((row) => {
      const priceRaw = row.querySelector('.price-in').value.trim().replace(',', '.');
      const stockRaw = row.querySelector('.stock-in').value.trim();
      const whId = row.dataset.whId;
      if (priceRaw !== '' && !isNaN(parseFloat(priceRaw))) {
        upserts.push({ product_id: id, warehouse_id: whId, business_id: business.id, price: parseFloat(priceRaw), stock: Math.max(0, parseInt(stockRaw, 10) || 0) });
      } else {
        deletes.push(whId);
      }
    });
    if (upserts.length) {
      const { error } = await sb.from('ss_stock').upsert(upserts);
      if (error) throw error;
    }
    if (deletes.length && editingProductId) {
      await sb.from('ss_stock').delete().eq('product_id', id).in('warehouse_id', deletes);
    }
    await loadAll();
    busy(false);
    toast(t('saved'));
    showScreen('admin');
  } catch (e) {
    busy(false);
    toast(e.message || t('errGeneric'));
  }
}
async function deleteProduct() {
  if (!editingProductId || !confirm(t('confirmDelete'))) return;
  busy(true);
  const { error } = await sb.from('ss_products').delete().eq('id', editingProductId);
  busy(false);
  if (error) { toast(error.message); return; }
  products = products.filter((p) => p.id !== editingProductId);
  cacheSave();
  showScreen('admin');
}

// ---------------- CSV import ----------------
let importValidRows = [];
function openImportSheet() {
  if (enforceSubscription()) return;
  importValidRows = [];
  $('import-file').value = '';
  $('import-summary').innerHTML = '';
  $('import-confirm').style.display = 'none';
  $('import-sheet').classList.add('open');
}
function csvEscape(s) {
  s = String(s ?? '');
  return /[",\n]/.test(s) ? '"' + s.replace(/"/g, '""') + '"' : s;
}
function downloadCsvTemplate() {
  const whName = warehouses[0]?.name || 'Main Warehouse';
  const rows = [
    ['barcode', 'name', 'warehouse', 'price', 'stock'],
    ['5012345678900', 'Rice 5kg', whName, '12.99', '40'],
  ];
  const csv = rows.map((r) => r.map(csvEscape).join(',')).join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'scanstock-products-template.csv';
  a.click();
  URL.revokeObjectURL(a.href);
}
// Minimal RFC4180-ish parser: handles quoted fields, escaped quotes, CRLF/LF.
function parseCsvText(text) {
  const rows = [];
  let row = [], field = '', inQuotes = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (inQuotes) {
      if (c === '"') { if (text[i + 1] === '"') { field += '"'; i++; } else inQuotes = false; }
      else field += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ',') { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && text[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}
function onImportFilePicked(ev) {
  const file = ev.target.files && ev.target.files[0];
  if (!file) return;
  const reader = new FileReader();
  reader.onload = () => {
    try { previewImport(String(reader.result)); }
    catch (e) { $('import-summary').innerHTML = `<div>${esc(e.message)}</div>`; $('import-confirm').style.display = 'none'; }
  };
  reader.readAsText(file);
}
function previewImport(text) {
  const rows = parseCsvText(text).filter((r) => r.some((c) => c.trim() !== ''));
  if (!rows.length) throw new Error(t('noValidRows'));
  const header = rows[0].map((h) => h.trim().toLowerCase());
  const idx = {
    barcode: header.indexOf('barcode'), name: header.indexOf('name'),
    warehouse: header.indexOf('warehouse'), price: header.indexOf('price'), stock: header.indexOf('stock'),
  };
  if (idx.barcode < 0 || idx.name < 0 || idx.warehouse < 0 || idx.price < 0) throw new Error(t('csvColumnsMissing'));
  const whByName = new Map(warehouses.map((w) => [w.name.trim().toLowerCase(), w]));
  const valid = [];
  const errors = [];
  for (let i = 1; i < rows.length; i++) {
    const r = rows[i];
    const lineNo = i + 1;
    const barcode = (r[idx.barcode] || '').trim();
    const name = (r[idx.name] || '').trim();
    const whName = (r[idx.warehouse] || '').trim();
    const priceRaw = (r[idx.price] || '').trim().replace(',', '.');
    const stockRaw = idx.stock >= 0 ? (r[idx.stock] || '').trim() : '';
    if (!barcode) { errors.push(`${t('row')} ${lineNo}: ${t('missingBarcode')}`); continue; }
    if (!name) { errors.push(`${t('row')} ${lineNo}: ${t('missingName')}`); continue; }
    if (!whName) { errors.push(`${t('row')} ${lineNo}: ${t('missingWarehouse')}`); continue; }
    const wh = whByName.get(whName.toLowerCase());
    if (!wh) { errors.push(`${t('row')} ${lineNo}: ${t('whNotFound', whName)}`); continue; }
    const price = parseFloat(priceRaw);
    if (priceRaw === '' || isNaN(price) || price < 0) { errors.push(`${t('row')} ${lineNo}: ${t('invalidPrice')}`); continue; }
    const stock = stockRaw === '' ? 0 : parseInt(stockRaw, 10);
    if (isNaN(stock) || stock < 0) { errors.push(`${t('row')} ${lineNo}: ${t('invalidStock')}`); continue; }
    valid.push({ barcode, name, warehouseId: wh.id, price, stock });
  }
  importValidRows = valid;
  const parts = [`<div>${t('importPreviewCount', valid.length)}</div>`];
  if (errors.length) {
    parts.push(`<div style="color:var(--amber)">${t('importErrorsCount', errors.length)}</div>`);
    parts.push(`<div style="max-height:140px;overflow:auto;opacity:.85">${errors.slice(0, 50).map((e) => `<div>${esc(e)}</div>`).join('')}</div>`);
  }
  $('import-summary').innerHTML = parts.join('');
  $('import-confirm').style.display = valid.length ? 'block' : 'none';
}
function chunk(arr, n) {
  const out = [];
  for (let i = 0; i < arr.length; i += n) out.push(arr.slice(i, i + n));
  return out;
}
async function runImport() {
  if (!importValidRows.length) return;
  busy(true);
  try {
    const nameByBarcode = new Map();
    for (const r of importValidRows) if (!nameByBarcode.has(r.barcode)) nameByBarcode.set(r.barcode, r.name);
    const productUpserts = [...nameByBarcode.entries()].map(([barcode, name]) => ({ business_id: business.id, barcode, name }));
    let allProducts = [];
    for (const c of chunk(productUpserts, 300)) {
      const { data, error } = await sb.from('ss_products').upsert(c, { onConflict: 'business_id,barcode' }).select('id,barcode');
      if (error) throw error;
      allProducts = allProducts.concat(data);
    }
    const idByBarcode = new Map(allProducts.map((p) => [p.barcode, p.id]));
    const stockUpserts = importValidRows.map((r) => ({
      product_id: idByBarcode.get(r.barcode), warehouse_id: r.warehouseId, business_id: business.id, price: r.price, stock: r.stock,
    }));
    for (const c of chunk(stockUpserts, 300)) {
      const { error } = await sb.from('ss_stock').upsert(c, { onConflict: 'product_id,warehouse_id' });
      if (error) throw error;
    }
    await loadAll();
    busy(false);
    toast(t('importDone', stockUpserts.length));
    $('import-sheet').classList.remove('open');
    showScreen('admin');
  } catch (e) {
    busy(false);
    toast(e.message || t('errGeneric'));
  }
}

// ================= DELIVERIES TAB (owner only) =================
// Suppliers + their prices, purchase orders (send by WhatsApp/email, "delivery arrived"
// adds stock via the ss_receive_order RPC) and photo stock takes (ss_submit_stocktake).
const UK_WHOLESALERS = [
  { name: 'Booker', website: 'https://www.booker.co.uk' },
  { name: 'Bestway', website: 'https://www.bestwaywholesale.co.uk' },
  { name: 'Costco UK', website: 'https://www.costco.co.uk' },
  { name: 'JJ Foodservice', website: 'https://www.jjfoodservice.com' },
  { name: 'Parfetts', website: 'https://www.parfetts.co.uk' },
  { name: 'Dhamecha', website: 'https://www.dhamecha.com' },
];
const LOW_STOCK_AT = 5;      // matches stockClass(): <=5 shows as LOW
const REORDER_UP_TO = 20;    // suggested qty tops stock back up to this
const ST_BUCKET = 'ss-stocktake-photos';

let suppliers = [];
let supplierPrices = {};     // `${supplier_id}|${product_id}` -> price
let orders = [];             // ss_orders rows, each with .items [{product_id, qty, unit_price}]
let stocktakes = [];
let delivLoaded = false;
let delivAvailable = true;   // false while the Deliveries tables don't exist on the server yet
// PostgREST "table not in schema cache" / Postgres "relation does not exist"
const isMissingTableError = (e) => ['PGRST205', 'PGRST202', '42P01', '42883'].includes(e?.code);
let editingSupplierId = null;
let editingOrder = null;     // { id, supplier_id, warehouse_id, status, notes, items: [] }
let stDraft = null;          // stock take in progress: { whId, counts: {pid: n}, notes, photos: [dataUrl] }

const spKey = (s, p) => `${s}|${p}`;
const getSupplier = (id) => suppliers.find((s) => s.id === id);
const fmtDate = (iso) => {
  try { return new Date(iso).toLocaleString(lang === 'ps' ? 'ps-AF' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }); }
  catch (e) { return String(iso).slice(0, 16).replace('T', ' '); }
};
const safeUrl = (u) => { u = String(u || '').trim(); if (!u) return ''; if (!/^https?:\/\//i.test(u)) u = 'https://' + u; return u; };
// UK numbers: "07700 900123" -> "447700900123" for wa.me links
function waNumber(raw) {
  let d = String(raw || '').replace(/[^\d+]/g, '');
  if (d.startsWith('+')) d = d.slice(1);
  else if (d.startsWith('00')) d = d.slice(2);
  else if (d.startsWith('0')) d = '44' + d.slice(1);
  return d.replace(/\D/g, '');
}
function downloadFile(name, text, type = 'text/csv') {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(new Blob([text], { type }));
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function downscaleImage(file, max = 1280, quality = 0.78) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = reject;
    reader.onload = () => {
      const img = new Image();
      img.onerror = reject;
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement('canvas');
        c.width = Math.round(img.width * scale);
        c.height = Math.round(img.height * scale);
        c.getContext('2d').drawImage(img, 0, 0, c.width, c.height);
        resolve(c.toDataURL('image/jpeg', quality));
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
// PostgREST caps responses at 1000 rows; supplier prices can exceed that.
async function fetchAllRows(build) {
  const out = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await build().range(from, from + 999);
    if (error) throw error;
    out.push(...data);
    if (data.length < 1000) return out;
  }
}

async function loadDeliveries() {
  if (!isOwner() || !business) return;
  const bid = business.id;
  const [supQ, sp, ordQ, stQ] = await Promise.all([
    sb.from('ss_suppliers').select('*').eq('business_id', bid).order('name'),
    fetchAllRows(() => sb.from('ss_supplier_prices').select('supplier_id,product_id,price').eq('business_id', bid)),
    sb.from('ss_orders').select('*, ss_order_items(product_id,qty,unit_price)').eq('business_id', bid).order('created_at', { ascending: false }).limit(50),
    sb.from('ss_stocktakes').select('*, ss_stocktake_lines(count)').eq('business_id', bid).order('created_at', { ascending: false }).limit(30),
  ]);
  for (const q of [supQ, ordQ, stQ]) if (q.error) throw q.error;
  suppliers = supQ.data || [];
  supplierPrices = {};
  for (const r of sp) supplierPrices[spKey(r.supplier_id, r.product_id)] = Number(r.price);
  orders = (ordQ.data || []).map((o) => ({ ...o, items: o.ss_order_items || [] }));
  stocktakes = (stQ.data || []).map((s) => ({ ...s, lineCount: s.ss_stocktake_lines?.[0]?.count ?? 0 }));
  delivLoaded = true;
}

function lowStockItems(whId) {
  const out = [];
  for (const p of products) {
    const e = stock[stKey(p.id, whId)];
    if (e && e.price != null && e.stock <= LOW_STOCK_AT) out.push({ product: p, stock: e.stock });
  }
  return out;
}
function supplierPricesFor(productId) {
  return suppliers
    .map((s) => ({ supplier: s, price: supplierPrices[spKey(s.id, productId)] }))
    .filter((x) => x.price != null)
    .sort((a, b) => a.price - b.price);
}
const orderTotal = (o) => o.items.reduce((sum, i) => sum + (i.unit_price != null ? Math.round(i.unit_price * 100) * i.qty : 0), 0) / 100;

// ---------- Deliveries home ----------
async function openDeliveries() {
  if (!isOwner()) return;
  showScreen('deliveries');
  if (!delivLoaded) {
    busy(true);
    try { await loadDeliveries(); } catch (e) { toast(e.message || t('errGeneric')); }
    busy(false);
  } else {
    loadDeliveries().then(renderDeliveries).catch(() => {});
  }
  renderDeliveries();
}
function renderDeliveries() {
  const low = lowStockItems(currentWhId);
  const banner = $('deliv-low');
  banner.style.display = low.length ? 'flex' : 'none';
  $('deliv-low-text').textContent = t('lowStockBanner', low.length);
  const ol = $('deliv-orders');
  ol.innerHTML = orders.length ? '' : `<div class="empty-mini">${t('noOrders')}</div>`;
  for (const o of orders) {
    const s = getSupplier(o.supplier_id);
    const w = getWh(o.warehouse_id);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'admin-row';
    b.innerHTML = `
      <div class="mini-ph">${ICON('truck')}</div>
      <div class="grow">
        <div class="name">${esc(s ? s.name : '—')}</div>
        <div class="sub">${w ? `<span class="dot" style="background:${w.color}"></span>${esc(w.name)} · ` : ''}${t('itemsN', o.items.length)}${orderTotal(o) ? ' · ' + money(orderTotal(o)) : ''}</div>
        <div class="sub">${fmtDate(o.created_at)}</div>
      </div>
      <span class="status-chip st-${o.status}">${t('st_' + o.status)}</span>`;
    b.onclick = () => openOrder(o.id);
    ol.appendChild(b);
  }
  const sl = $('deliv-stocktakes');
  sl.innerHTML = stocktakes.length ? '' : `<div class="empty-mini">${t('noStockTakes')}</div>`;
  for (const s of stocktakes) {
    const w = getWh(s.warehouse_id);
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'admin-row';
    b.innerHTML = `
      <div class="mini-ph">${ICON('clipboard')}</div>
      <div class="grow">
        <div class="name">${w ? `<span class="dot" style="background:${w.color}"></span>${esc(w.name)}` : '—'}</div>
        <div class="sub">${fmtDate(s.created_at)} · ${t('itemsN', s.lineCount)}${s.photo_paths?.length ? ` · ${s.photo_paths.length} ${ICON('image')}` : ''}</div>
      </div>
      <span class="chev">›</span>`;
    b.onclick = () => openStocktakeReport(s.id);
    sl.appendChild(b);
  }
}

// ---------- Suppliers ----------
function openSuppliers() { showScreen('suppliers'); }
function contactButtons(s) {
  const parts = [];
  if (s.website) parts.push(`<a class="chip-btn" href="${esc(safeUrl(s.website))}" target="_blank" rel="noopener">${ICON('link')}<span>${t('openWebsite')}</span></a>`);
  if (s.phone) parts.push(`<a class="chip-btn" href="tel:${esc(String(s.phone).replace(/[^\d+]/g, ''))}">${ICON('phone')}<span>${t('call')}</span></a>`);
  if (s.whatsapp) parts.push(`<a class="chip-btn wa" href="https://wa.me/${waNumber(s.whatsapp)}" target="_blank" rel="noopener">${ICON('chat')}<span>WhatsApp</span></a>`);
  if (s.email) parts.push(`<a class="chip-btn" href="mailto:${esc(s.email)}">${ICON('mail')}<span>Email</span></a>`);
  return parts.join('');
}
function renderSuppliers() {
  const list = $('suppliers-list');
  list.innerHTML = suppliers.length ? '' : `<div class="empty-mini">${t('noSuppliers')}</div>`;
  for (const s of suppliers) {
    const priced = products.filter((p) => supplierPrices[spKey(s.id, p.id)] != null).length;
    const card = document.createElement('div');
    card.className = 'sup-card';
    card.innerHTML = `
      <button type="button" class="sup-head">
        <div class="mini-ph">${ICON('store')}</div>
        <div class="grow">
          <div class="name">${esc(s.name)}</div>
          <div class="sub">${s.branch ? esc(s.branch) + ' · ' : ''}${priced}/${products.length} ${t('price').toLowerCase()}</div>
        </div>
        <span class="chev">›</span>
      </button>
      <div class="chip-row">${contactButtons(s)}</div>`;
    card.querySelector('.sup-head').onclick = () => openSupplier(s.id);
    list.appendChild(card);
  }
  const dir = $('wholesaler-list');
  dir.innerHTML = '';
  for (const w of UK_WHOLESALERS) {
    const have = suppliers.some((s) => s.name.trim().toLowerCase() === w.name.toLowerCase());
    const row = document.createElement('div');
    row.className = 'wh-row';
    row.innerHTML = `
      <div class="grow"><div class="wname">${esc(w.name)}</div>
        <a class="link-sm" href="${esc(w.website)}" target="_blank" rel="noopener">${esc(w.website.replace(/^https:\/\/(www\.)?/, ''))} ${ICON('link')}</a></div>`;
    const btn = document.createElement('button');
    btn.type = 'button';
    btn.className = have ? 'pill-btn done' : 'pill-btn';
    btn.innerHTML = have ? t('added') : `${ICON('plus')} ${t('add')}`;
    btn.disabled = have;
    btn.onclick = () => addSupplierQuick(w);
    row.appendChild(btn);
    dir.appendChild(row);
  }
}
async function addSupplierQuick(w) {
  if (enforceSubscription()) return;
  busy(true);
  const { data, error } = await sb.from('ss_suppliers').insert({ business_id: business.id, name: w.name, website: w.website }).select().single();
  busy(false);
  if (error) { toast(error.message); return; }
  suppliers.push(data);
  suppliers.sort((a, b) => a.name.localeCompare(b.name));
  toast(t('added'));
  openSupplier(data.id); // straight to adding branch/phone + prices
}
function openSupplier(id) {
  if (enforceSubscription()) return;
  editingSupplierId = id || null;
  const s = id ? getSupplier(id) : {};
  $('supplier-title').textContent = id ? s.name : t('addSupplier');
  for (const f of ['name', 'branch', 'website', 'phone', 'whatsapp', 'email', 'notes']) $('sup-' + f).value = s[f] || '';
  $('sup-contact').innerHTML = id ? contactButtons(s) : '';
  $('sup-delete').style.display = id ? 'flex' : 'none';
  $('sup-prices-wrap').style.display = id ? 'flex' : 'none';
  $('sup-price-search').value = '';
  $('sup-import-summary').textContent = '';
  renderSupplierPrices();
  showScreen('supplier');
}
function renderSupplierPrices() {
  const list = $('sup-price-list');
  list.innerHTML = '';
  if (!editingSupplierId) return;
  const q = $('sup-price-search').value.trim().toLowerCase();
  for (const p of products) {
    if (q && !p.name.toLowerCase().includes(q) && !p.barcode.includes(q)) continue;
    const v = supplierPrices[spKey(editingSupplierId, p.id)];
    const row = document.createElement('div');
    row.className = 'wh-price-row';
    row.dataset.pid = p.id;
    row.innerHTML = `
      ${p.photo_url ? `<img class="tiny-thumb" loading="lazy" src="${esc(p.photo_url)}" alt="">` : `<span class="tiny-thumb ph">${ICON('box')}</span>`}
      <span class="wname">${esc(p.name)}<span class="sub-bc">${esc(p.barcode)}</span></span>
      <input class="price-in sp-in" inputmode="decimal" placeholder="—" value="${v != null ? v : ''}">`;
    list.appendChild(row);
  }
}
async function saveSupplier() {
  const rec = {};
  for (const f of ['name', 'branch', 'website', 'phone', 'whatsapp', 'email', 'notes']) rec[f] = $('sup-' + f).value.trim() || null;
  if (!rec.name) { toast(t('needName')); return; }
  busy(true);
  try {
    let id = editingSupplierId;
    if (id) {
      const { error } = await sb.from('ss_suppliers').update(rec).eq('id', id);
      if (error) throw error;
    } else {
      const { data, error } = await sb.from('ss_suppliers').insert({ ...rec, business_id: business.id }).select().single();
      if (error) throw error;
      id = data.id;
    }
    // price changes (only rows whose value differs from what we have)
    const upserts = [];
    const deletes = [];
    document.querySelectorAll('#sup-price-list .wh-price-row').forEach((row) => {
      const raw = row.querySelector('.sp-in').value.trim().replace(',', '.').replace(/^£/, '');
      const pid = row.dataset.pid;
      const old = supplierPrices[spKey(id, pid)];
      if (raw === '') { if (old != null) deletes.push(pid); return; }
      const n = parseFloat(raw);
      if (!isNaN(n) && n >= 0 && n !== old) upserts.push({ supplier_id: id, product_id: pid, business_id: business.id, price: n, updated_at: new Date().toISOString() });
    });
    for (const c of chunk(upserts, 300)) {
      const { error } = await sb.from('ss_supplier_prices').upsert(c, { onConflict: 'supplier_id,product_id' });
      if (error) throw error;
    }
    if (deletes.length) {
      const { error } = await sb.from('ss_supplier_prices').delete().eq('supplier_id', id).in('product_id', deletes);
      if (error) throw error;
    }
    await loadDeliveries();
    busy(false);
    toast(t('saved'));
    if (!editingSupplierId) openSupplier(id); // new supplier: now show the prices section
    else showScreen('suppliers');
  } catch (e) {
    busy(false);
    toast(e.message || t('errGeneric'));
  }
}
async function deleteSupplier() {
  if (!editingSupplierId || !confirm(t('confirmDeleteSupplier'))) return;
  busy(true);
  const { error } = await sb.from('ss_suppliers').delete().eq('id', editingSupplierId);
  busy(false);
  if (error) { toast(error.message); return; }
  suppliers = suppliers.filter((s) => s.id !== editingSupplierId);
  for (const k of Object.keys(supplierPrices)) if (k.startsWith(editingSupplierId + '|')) delete supplierPrices[k];
  showScreen('suppliers');
}
function onSupplierPricesCsv(ev) {
  const file = ev.target.files && ev.target.files[0];
  ev.target.value = '';
  if (!file || !editingSupplierId) return;
  const reader = new FileReader();
  reader.onload = async () => {
    const rows = parseCsvText(String(reader.result)).filter((r) => r.some((c) => c.trim() !== ''));
    if (!rows.length) { toast(t('noValidRows')); return; }
    const header = rows[0].map((h) => h.trim().toLowerCase());
    const bi = header.indexOf('barcode');
    const pi = header.indexOf('price');
    if (bi < 0 || pi < 0) { toast(t('pricesCsvHint'), 4000); return; }
    const byBarcode = new Map(products.map((p) => [p.barcode, p]));
    const upserts = new Map();
    let bad = 0;
    for (const r of rows.slice(1)) {
      const p = byBarcode.get((r[bi] || '').trim());
      const n = parseFloat((r[pi] || '').trim().replace(',', '.').replace(/^£/, ''));
      if (!p || isNaN(n) || n < 0) { bad++; continue; }
      upserts.set(p.id, { supplier_id: editingSupplierId, product_id: p.id, business_id: business.id, price: n, updated_at: new Date().toISOString() });
    }
    busy(true);
    try {
      for (const c of chunk([...upserts.values()], 300)) {
        const { error } = await sb.from('ss_supplier_prices').upsert(c, { onConflict: 'supplier_id,product_id' });
        if (error) throw error;
      }
      await loadDeliveries();
      busy(false);
      $('sup-import-summary').textContent = t('pricesImported', upserts.size, bad);
      renderSupplierPrices();
    } catch (e) { busy(false); toast(e.message || t('errGeneric')); }
  };
  reader.readAsText(file);
}

// ---------- Price comparison (shown on the product detail screen for owners) ----------
function supplierCompareHtml(productId) {
  if (!isOwner() || !delivLoaded) return '';
  const rows = supplierPricesFor(productId);
  if (!rows.length) return `<div class="section-label">${t('supplierPrices')}</div><div class="empty-mini">${t('noSupplierPrices')}</div>`;
  return `<div class="section-label">${t('supplierPrices')}</div>
    <div class="other-wh-list">${rows.map((r, i) => `
      <button type="button" class="wh-row" data-sup="${r.supplier.id}">
        <span class="sup-ico">${ICON('store')}</span>
        <div class="grow"><div class="wname">${esc(r.supplier.name)}</div>${r.supplier.branch ? `<div class="sub-bc">${esc(r.supplier.branch)}</div>` : ''}</div>
        <div style="text-align:end"><div class="wprice">${money(r.price)}</div>${i === 0 && rows.length > 1 ? `<span class="stock-chip stock-ok">${t('cheapest')}</span>` : ''}</div>
      </button>`).join('')}</div>`;
}

// ---------- Orders ----------
function newOrder({ prefillLow = false } = {}) {
  if (enforceSubscription()) return;
  const whId = currentWhId || warehouses[0]?.id;
  editingOrder = { id: null, supplier_id: suppliers.length === 1 ? suppliers[0].id : '', warehouse_id: whId, status: 'draft', notes: '', items: [] };
  if (prefillLow) addLowStockToOrder(false);
  renderOrder();
  showScreen('order');
}
function openOrder(id) {
  const o = orders.find((x) => x.id === id);
  if (!o) return;
  editingOrder = { ...o, items: o.items.map((i) => ({ ...i })) };
  renderOrder();
  showScreen('order');
}
const orderEditable = () => editingOrder && ['draft', 'sent'].includes(editingOrder.status);
function priceForOrderItem(pid) {
  const v = editingOrder.supplier_id ? supplierPrices[spKey(editingOrder.supplier_id, pid)] : undefined;
  return v != null ? v : null;
}
function addItemToOrder(pid, qty = 1) {
  const ex = editingOrder.items.find((i) => i.product_id === pid);
  if (ex) ex.qty += qty;
  else editingOrder.items.push({ product_id: pid, qty, unit_price: priceForOrderItem(pid) });
}
function addLowStockToOrder(rerender = true) {
  for (const { product, stock: s } of lowStockItems(editingOrder.warehouse_id)) {
    if (!editingOrder.items.some((i) => i.product_id === product.id)) addItemToOrder(product.id, Math.max(1, REORDER_UP_TO - Math.max(0, s)));
  }
  if (rerender) renderOrder();
}
function renderOrder() {
  const o = editingOrder;
  const editable = orderEditable();
  $('order-status').className = `status-chip st-${o.status}`;
  $('order-status').textContent = t('st_' + o.status);
  const supSel = $('order-supplier');
  supSel.innerHTML = `<option value="">${esc(t('chooseSupplier'))}</option>` +
    suppliers.map((s) => `<option value="${s.id}" ${s.id === o.supplier_id ? 'selected' : ''}>${esc(s.name)}${s.branch ? ' — ' + esc(s.branch) : ''}</option>`).join('');
  supSel.disabled = !editable;
  const whSel = $('order-wh');
  whSel.innerHTML = warehouses.map((w) => `<option value="${w.id}" ${w.id === o.warehouse_id ? 'selected' : ''}>${esc(w.name)}</option>`).join('');
  whSel.disabled = !editable;
  $('order-notes').value = o.notes || '';
  $('order-notes').disabled = !editable;
  const list = $('order-items');
  list.innerHTML = o.items.length ? '' : `<div class="empty-mini">${t('noItems')}</div>`;
  o.items.forEach((it, idx) => {
    const p = products.find((x) => x.id === it.product_id);
    const e = stock[stKey(it.product_id, o.warehouse_id)];
    const row = document.createElement('div');
    row.className = 'order-row';
    row.innerHTML = `
      ${p?.photo_url ? `<img class="tiny-thumb" loading="lazy" src="${esc(p.photo_url)}" alt="">` : `<span class="tiny-thumb ph">${ICON('box')}</span>`}
      <div class="grow">
        <div class="name">${esc(p ? p.name : '—')}</div>
        <div class="sub-bc">${it.unit_price != null ? money(it.unit_price) + ' · ' : ''}${t('stock')}: ${e ? e.stock : 0}</div>
      </div>
      <div class="qty-step">
        ${editable ? `<button type="button" data-act="minus">${ICON('minus')}</button>` : ''}
        <input class="qty-in" inputmode="numeric" value="${it.qty}" ${editable ? '' : 'disabled'}>
        ${editable ? `<button type="button" data-act="plus">${ICON('plus')}</button>` : ''}
      </div>
      ${editable ? `<button type="button" class="icon-only" data-act="del">${ICON('close')}</button>` : ''}`;
    row.querySelector('.qty-in').onchange = (ev) => { it.qty = Math.max(1, parseInt(ev.target.value, 10) || 1); renderOrder(); };
    row.querySelectorAll('[data-act]').forEach((b) => (b.onclick = () => {
      if (b.dataset.act === 'minus') it.qty = Math.max(1, it.qty - 1);
      if (b.dataset.act === 'plus') it.qty += 1;
      if (b.dataset.act === 'del') o.items.splice(idx, 1);
      renderOrder();
    }));
    list.appendChild(row);
  });
  $('order-total').textContent = money(orderTotal(o));
  $('order-add-wrap').style.display = editable ? 'flex' : 'none';
  $('order-add-results').innerHTML = '';
  $('order-add-search').value = '';
  const s = getSupplier(o.supplier_id);
  $('order-save').style.display = editable ? 'flex' : 'none';
  $('order-wa').style.display = editable && s?.whatsapp ? 'flex' : 'none';
  $('order-email').style.display = editable && s?.email ? 'flex' : 'none';
  $('order-share').style.display = editable ? 'flex' : 'none';
  $('order-delivered').style.display = editable && o.items.length ? 'flex' : 'none';
  $('order-cancel').style.display = editable && o.id ? 'flex' : 'none';
  $('order-delete').style.display = o.id && ['draft', 'cancelled'].includes(o.status) ? 'flex' : 'none';
}
function renderOrderSearch() {
  const q = $('order-add-search').value.trim().toLowerCase();
  const box = $('order-add-results');
  box.innerHTML = '';
  if (!q) return;
  for (const p of products.filter((p) => p.name.toLowerCase().includes(q) || p.barcode.includes(q)).slice(0, 6)) {
    const b = document.createElement('button');
    b.type = 'button';
    b.className = 'search-hit';
    const sp = priceForOrderItem(p.id);
    b.innerHTML = `${ICON('plus')}<span class="grow">${esc(p.name)}</span>${sp != null ? `<span class="sub-bc">${money(sp)}</span>` : ''}`;
    b.onclick = () => { addItemToOrder(p.id); renderOrder(); };
    box.appendChild(b);
  }
}
function readOrderForm() {
  const o = editingOrder;
  const newSup = $('order-supplier').value || '';
  if (newSup !== o.supplier_id) {
    o.supplier_id = newSup;
    for (const it of o.items) it.unit_price = priceForOrderItem(it.product_id);
  }
  o.warehouse_id = $('order-wh').value || o.warehouse_id;
  o.notes = $('order-notes').value.trim();
}
async function persistOrder(extra = {}) {
  readOrderForm();
  const o = editingOrder;
  if (!o.supplier_id) throw new Error(t('needSupplier'));
  if (!o.items.length) throw new Error(t('needItems'));
  const fields = { supplier_id: o.supplier_id, warehouse_id: o.warehouse_id, notes: o.notes || null, ...extra };
  let id = o.id;
  if (!id) {
    const { data, error } = await sb.from('ss_orders').insert({ ...fields, business_id: business.id, created_by: member.id }).select().single();
    if (error) throw error;
    id = data.id;
  } else {
    const { error } = await sb.from('ss_orders').update(fields).eq('id', id);
    if (error) throw error;
    const { error: delErr } = await sb.from('ss_order_items').delete().eq('order_id', id);
    if (delErr) throw delErr;
  }
  const { error: itErr } = await sb.from('ss_order_items').insert(o.items.map((i) => ({
    order_id: id, business_id: business.id, product_id: i.product_id, qty: i.qty, unit_price: i.unit_price,
  })));
  if (itErr) throw itErr;
  Object.assign(o, extra, { id });
  await loadDeliveries();
  return id;
}
function orderMessage() {
  const o = editingOrder;
  const en = I18N.en; // suppliers get the order in English
  const w = getWh(o.warehouse_id);
  const lines = o.items.map((i) => {
    const p = products.find((x) => x.id === i.product_id);
    return `${i.qty} x ${p ? p.name : '?'}${p ? ` (barcode ${p.barcode})` : ''}`;
  });
  return [en.orderMsgTitle(business.name), w ? en.orderMsgDeliver(w.name) : '', '', ...lines, o.notes ? `\n${o.notes}` : '', '', en.orderMsgThanks]
    .filter((l, i, arr) => !(l === '' && arr[i - 1] === '')).join('\n').trim();
}
async function saveOrderDraft() {
  busy(true);
  try { await persistOrder(); busy(false); toast(t('saved')); renderOrder(); }
  catch (e) { busy(false); toast(e.message || t('errGeneric')); }
}
async function sendOrder(via) {
  readOrderForm();
  const o = editingOrder;
  if (!o.supplier_id) { toast(t('needSupplier')); return; }
  if (!o.items.length) { toast(t('needItems')); return; }
  const s = getSupplier(o.supplier_id);
  const msg = orderMessage();
  // Anything that needs the user's tap (new window, share sheet, clipboard) must start
  // before the first await, or Safari blocks it. Saving happens after.
  let win = null;
  if (via === 'wa') win = window.open('', '_blank');
  else if (via === 'share') {
    if (navigator.share) navigator.share({ text: msg }).catch(() => {});
    else if (navigator.clipboard) navigator.clipboard.writeText(msg).then(() => toast(t('copied'), 3500)).catch(() => {});
  }
  busy(true);
  try {
    await persistOrder({ status: 'sent', sent_at: new Date().toISOString() });
    busy(false);
    if (via === 'wa') {
      const url = `https://wa.me/${waNumber(s.whatsapp)}?text=${encodeURIComponent(msg)}`;
      if (win) win.location.href = url; else location.href = url;
    } else if (via === 'email') {
      location.href = `mailto:${encodeURIComponent(s.email)}?subject=${encodeURIComponent(I18N.en.orderMsgTitle(business.name))}&body=${encodeURIComponent(msg)}`;
    }
    renderOrder();
  } catch (e) {
    busy(false);
    if (win) win.close();
    toast(e.message || t('errGeneric'));
  }
}
async function markOrderDelivered() {
  if (!confirm(t('confirmDelivered'))) return;
  busy(true);
  try {
    const id = await persistOrder();
    const { data, error } = await sb.rpc('ss_receive_order', { p_order_id: id });
    if (error) throw error;
    await loadAll();
    await loadDeliveries();
    busy(false);
    toast(t('deliveredToast', typeof data === 'number' ? data : editingOrder.items.length), 3500);
    openOrder(id);
  } catch (e) {
    busy(false);
    toast(e.message || t('errGeneric'));
  }
}
async function cancelOrder() {
  if (!editingOrder.id || !confirm(t('confirmCancelOrder'))) return;
  busy(true);
  const { error } = await sb.from('ss_orders').update({ status: 'cancelled' }).eq('id', editingOrder.id);
  if (!error) await loadDeliveries().catch(() => {});
  busy(false);
  if (error) { toast(error.message); return; }
  openOrder(editingOrder.id);
}
async function deleteOrder() {
  if (!editingOrder.id || !confirm(t('confirmDeleteOrder'))) return;
  busy(true);
  const { error } = await sb.from('ss_orders').delete().eq('id', editingOrder.id);
  busy(false);
  if (error) { toast(error.message); return; }
  orders = orders.filter((o) => o.id !== editingOrder.id);
  openDeliveries();
}

// ---------- Stock take ----------
function stDraftSave() {
  try { localStorage.setItem('ss_stocktake_draft', JSON.stringify({ whId: stDraft.whId, counts: stDraft.counts, notes: stDraft.notes })); } catch (e) {}
}
function openStocktake() {
  if (enforceSubscription()) return;
  const whId = currentWhId || warehouses[0]?.id;
  if (!stDraft || stDraft.whId !== whId) {
    let saved = null;
    try { saved = JSON.parse(localStorage.getItem('ss_stocktake_draft')); } catch (e) {}
    stDraft = saved && saved.whId === whId ? { photos: [], ...saved } : { whId, counts: {}, notes: '', photos: [] };
  }
  $('st-search').value = '';
  showScreen('stocktake');
}
function handleCount(code) {
  const p = products.find((x) => x.barcode === String(code).trim());
  if (!p) { toast(`${t('notFoundTitle')}: ${code}`); return; }
  stDraft.counts[p.id] = (Number(stDraft.counts[p.id]) || 0) + sellQty;
  stDraftSave();
  toast(t('countedToast', p.name, stDraft.counts[p.id]));
  sellQty = 1;
  updateSellQtyUI();
}
function renderStocktake() {
  if (!stDraft) return;
  const w = getWh(stDraft.whId);
  $('st-wh-name').textContent = w ? w.name : '—';
  $('st-wh-dot').style.background = w ? w.color : '#9AA3B5';
  $('st-notes').value = stDraft.notes || '';
  const ph = $('st-photos');
  ph.innerHTML = '';
  stDraft.photos.forEach((src, i) => {
    const d = document.createElement('div');
    d.className = 'st-photo';
    d.innerHTML = `<img src="${src}" alt=""><button type="button">${ICON('close')}</button>`;
    d.querySelector('button').onclick = () => { stDraft.photos.splice(i, 1); renderStocktake(); };
    ph.appendChild(d);
  });
  const q = $('st-search').value.trim().toLowerCase();
  const list = $('st-list');
  list.innerHTML = '';
  let countedN = 0;
  for (const p of products) {
    const c = stDraft.counts[p.id];
    if (c !== undefined && c !== '') countedN++;
    if (q && !p.name.toLowerCase().includes(q) && !p.barcode.includes(q)) continue;
    const exp = stock[stKey(p.id, stDraft.whId)]?.stock ?? 0;
    const has = c !== undefined && c !== '';
    const diff = has ? Number(c) - exp : 0;
    const row = document.createElement('div');
    row.className = 'order-row' + (has ? ' counted' : '');
    row.innerHTML = `
      ${p.photo_url ? `<img class="tiny-thumb" loading="lazy" src="${esc(p.photo_url)}" alt="">` : `<span class="tiny-thumb ph">${ICON('box')}</span>`}
      <div class="grow">
        <div class="name">${esc(p.name)}</div>
        <div class="sub-bc">${t('expected')}: ${exp}${has && diff !== 0 ? ` · <b class="${diff > 0 ? 'diff-over' : 'diff-short'}">${diff > 0 ? '+' : ''}${diff}</b>` : has ? ` · <b class="diff-ok">${ICON('check')}</b>` : ''}</div>
      </div>
      <input class="qty-in count-in" inputmode="numeric" placeholder="—" value="${has ? c : ''}">`;
    row.querySelector('.count-in').onchange = (ev) => {
      const v = ev.target.value.trim();
      if (v === '') delete stDraft.counts[p.id];
      else stDraft.counts[p.id] = Math.max(0, parseInt(v, 10) || 0);
      stDraftSave();
      renderStocktake();
    };
    list.appendChild(row);
  }
  $('st-progress').textContent = `${countedN} / ${products.length}`;
}
async function onStocktakePhotos(ev) {
  const files = [...(ev.target.files || [])];
  ev.target.value = '';
  for (const f of files) {
    if (stDraft.photos.length >= 30) break;
    try { stDraft.photos.push(await downscaleImage(f)); } catch (e) {}
  }
  renderStocktake();
}
function clearStocktake() {
  if (!confirm(t('confirmClearCount'))) return;
  stDraft = { whId: stDraft.whId, counts: {}, notes: '', photos: [] };
  stDraftSave();
  renderStocktake();
}
async function submitStocktake() {
  stDraft.notes = $('st-notes').value.trim();
  const lines = Object.entries(stDraft.counts)
    .filter(([pid, v]) => v !== '' && v != null && products.some((p) => p.id === pid))
    .map(([product_id, counted]) => ({ product_id, counted: Number(counted) }));
  if (!lines.length) { toast(t('nothingCounted')); return; }
  if (!confirm(t('confirmStockTake', lines.length))) return;
  busy(true);
  try {
    const paths = [];
    for (const src of stDraft.photos) {
      const path = `${business.id}/${crypto.randomUUID()}.jpg`;
      const blob = await (await fetch(src)).blob();
      const { error } = await sb.storage.from(ST_BUCKET).upload(path, blob, { contentType: 'image/jpeg' });
      if (error) throw error;
      paths.push(path);
    }
    const { data: id, error } = await sb.rpc('ss_submit_stocktake', {
      p_warehouse_id: stDraft.whId, p_lines: lines, p_notes: stDraft.notes || null, p_photo_paths: paths,
    });
    if (error) throw error;
    stDraft = null;
    try { localStorage.removeItem('ss_stocktake_draft'); } catch (e) {}
    await loadAll();
    await loadDeliveries();
    busy(false);
    toast(t('stockTakeSaved'));
    await openStocktakeReport(id);
  } catch (e) {
    busy(false);
    toast(e.message || t('errGeneric'));
  }
}
let reportData = null;
async function openStocktakeReport(id) {
  busy(true);
  try {
    let s = stocktakes.find((x) => x.id === id);
    if (!s) {
      const { data, error } = await sb.from('ss_stocktakes').select('*').eq('id', id).single();
      if (error) throw error;
      s = data;
    }
    const { data: lines, error } = await sb.from('ss_stocktake_lines').select('product_id,expected,counted').eq('stocktake_id', id);
    if (error) throw error;
    let photoUrls = [];
    if (s.photo_paths?.length) {
      const { data: signed } = await sb.storage.from(ST_BUCKET).createSignedUrls(s.photo_paths, 3600);
      photoUrls = (signed || []).map((x) => x.signedUrl).filter(Boolean);
    }
    reportData = { s, lines: lines || [], photoUrls };
    busy(false);
    renderStocktakeReport();
    showScreen('streport');
  } catch (e) {
    busy(false);
    toast(e.message || t('errGeneric'));
  }
}
function renderStocktakeReport() {
  const { s, lines, photoUrls } = reportData;
  const w = getWh(s.warehouse_id);
  const by = members.find((m) => m.id === s.created_by);
  let matched = 0, over = 0, short = 0;
  const rows = lines.map((l) => {
    const p = products.find((x) => x.id === l.product_id);
    const diff = l.counted - l.expected;
    if (diff === 0) matched++; else if (diff > 0) over++; else short++;
    return { p, ...l, diff };
  }).sort((a, b) => Math.abs(b.diff) - Math.abs(a.diff));
  $('rep-body').innerHTML = `
    <div class="rep-head">
      <div class="rep-title">${t('report')}</div>
      <div class="rep-meta">${w ? `<span class="dot" style="background:${w.color}"></span>${esc(w.name)}` : ''} · ${esc(business.name)}</div>
      <div class="rep-meta">${fmtDate(s.created_at)}${by ? ` · ${t('by')} ${esc(by.display_name)}` : ''}</div>
    </div>
    <div class="rep-stats">
      <div><b>${lines.length}</b><span>${t('counted')}</span></div>
      <div class="ok"><b>${matched}</b><span>${t('matched')}</span></div>
      <div class="over"><b>${over}</b><span>${t('over')}</span></div>
      <div class="short"><b>${short}</b><span>${t('short')}</span></div>
    </div>
    ${s.notes ? `<div class="rep-notes">${esc(s.notes)}</div>` : ''}
    ${photoUrls.length ? `<div class="section-label">${t('photos')}</div><div class="rep-photos">${photoUrls.map((u) => `<a href="${esc(u)}" target="_blank" rel="noopener"><img src="${esc(u)}" alt=""></a>`).join('')}</div>` : ''}
    <table class="rep-table">
      <thead><tr><th>${t('prodName')}</th><th>${t('expected')}</th><th>${t('counted')}</th><th>${t('difference')}</th></tr></thead>
      <tbody>${rows.map((r) => `<tr>
        <td>${esc(r.p ? r.p.name : '—')}<div class="sub-bc">${esc(r.p ? r.p.barcode : '')}</div></td>
        <td>${r.expected}</td><td>${r.counted}</td>
        <td class="${r.diff > 0 ? 'diff-over' : r.diff < 0 ? 'diff-short' : 'diff-ok'}">${r.diff > 0 ? '+' : ''}${r.diff}</td></tr>`).join('')}</tbody>
    </table>`;
}
function downloadStocktakeCsv() {
  const { s, lines } = reportData;
  const w = getWh(s.warehouse_id);
  const rows = [['barcode', 'name', 'expected', 'counted', 'difference']];
  for (const l of lines) {
    const p = products.find((x) => x.id === l.product_id);
    rows.push([p?.barcode || '', p?.name || '', l.expected, l.counted, l.counted - l.expected]);
  }
  const date = String(s.created_at).slice(0, 10);
  downloadFile(`stocktake-${(w?.name || 'warehouse').replace(/[^\w-]+/g, '-')}-${date}.csv`, rows.map((r) => r.map(csvEscape).join(',')).join('\n'));
}

// ================= COMPETITOR PRICES (owner, product detail) =================
// Results come from the ss-price-check edge function (Poundland, Yorkshire Trading,
// Home Bargains), cached server-side in ss_competitor_prices.
const compPrices = {}; // product_id -> { rows, loading, error }
async function loadCompetitorCache(pid) {
  const { data, error } = await sb.from('ss_competitor_prices').select('*').eq('product_id', pid);
  if (error) return;
  compPrices[pid] = { ...(compPrices[pid] || {}), rows: data || [] };
  if (currentProductId === pid) renderCompetitor(pid);
}
async function checkCompetitor(pid, force) {
  compPrices[pid] = { ...(compPrices[pid] || {}), loading: true, error: null };
  renderCompetitor(pid);
  let res;
  try {
    const { data, error } = await sb.functions.invoke('ss-price-check', { body: { product_id: pid, force: !!force } });
    if (error) {
      let ctx = null;
      try { ctx = await error.context?.json?.(); } catch (e) {}
      const status = error.context?.status;
      res = { error: ctx?.code === 'limit' ? t('pcLimit') : status === 404 && !ctx ? t('pcNotReady') : (ctx?.error || t('errGeneric')) };
    } else res = { rows: data.results || [] };
  } catch (e) { res = { error: t('errGeneric') }; }
  compPrices[pid] = { ...(compPrices[pid] || {}), loading: false, ...res };
  if (currentProductId === pid) renderCompetitor(pid);
}
const RETAILER_NAMES = { poundland: 'Poundland', yorkshire: 'Yorkshire Trading', homebargains: 'Home Bargains' };
function renderCompetitor(pid) {
  const wrap = $('comp-wrap');
  if (!wrap) return;
  const st = compPrices[pid] || {};
  const rows = (st.rows || []).slice().sort((a, b) => (a.price ?? 1e9) - (b.price ?? 1e9));
  const found = rows.filter((r) => r.match !== 'none' && r.price != null);
  const missing = rows.filter((r) => r.match === 'none');
  const mine = stock[stKey(pid, currentWhId)]?.price;
  let compare = '';
  if (found.length && mine != null) {
    const c = found[0];
    const diff = Math.round((mine - Number(c.price)) * 100) / 100;
    compare = `<div class="comp-compare ${diff > 0 ? 'dearer' : 'cheaper'}">${diff > 0
      ? t('pcDearer', money(diff), RETAILER_NAMES[c.retailer] || c.retailer)
      : diff < 0 ? t('pcCheaper', money(-diff), RETAILER_NAMES[c.retailer] || c.retailer) : t('pcSame', RETAILER_NAMES[c.retailer] || c.retailer)}</div>`;
  }
  const last = rows.reduce((m, r) => (r.checked_at > m ? r.checked_at : m), '');
  wrap.innerHTML = `
    <div class="section-label">${t('pcTitle')}</div>
    ${compare}
    <div class="other-wh-list">${found.map((r) => `
      <a class="wh-row comp-row" href="${esc(r.url)}" target="_blank" rel="noopener">
        <span class="sup-ico">${ICON('store')}</span>
        <div class="grow"><div class="wname">${esc(RETAILER_NAMES[r.retailer] || r.retailer)}</div>
          <div class="sub-bc">${r.match === 'barcode' ? `<b class="diff-ok">${t('pcSameBarcode')}</b>` : `${t('pcSimilar')}: ${esc(r.title || '')}`}</div></div>
        <div style="text-align:end"><div class="wprice">${money(r.price)}</div><span class="link-sm">${ICON('link')}</span></div>
      </a>`).join('')}</div>
    ${missing.length ? `<div class="empty-mini">${t('pcNotFoundAt', missing.map((r) => RETAILER_NAMES[r.retailer] || r.retailer).join(', '))}</div>` : ''}
    ${st.error ? `<div class="empty-mini" style="color:var(--red)">${esc(st.error)}</div>` : ''}
    <button type="button" class="ghost-btn" id="comp-check" ${st.loading ? 'disabled' : ''}>${ICON('search')}<span>${st.loading ? t('pcChecking') : rows.length ? t('pcCheckAgain') : t('pcCheck')}</span></button>
    ${last && !st.loading ? `<div class="empty-mini" style="text-align:center">${t('pcChecked', fmtDate(last))}</div>` : ''}`;
  $('comp-check').onclick = () => checkCompetitor(pid, rows.length > 0);
}

// ================= ASSISTANT TAB (owner only) =================
// Chat with the ss-assistant edge function (Claude + read access to this shop's data
// under RLS). The server returns the full API message history (incl. thinking and
// tool blocks), which we store and send back unchanged on the next turn.
// Invoice photos go through a separate one-shot extraction; nothing from an invoice is
// written until the owner taps one of the confirm buttons on the card.
const AI_STORE = 'ss_ai_chat';
let aiHistory = [];   // API messages, opaque to the client
let aiView = [];      // what the chat shows: {role:'me'|'bot'|'err'|'invoice', text?, actions?, invoice?, done?}
let aiBusy = false;

function aiLoad() {
  try {
    const s = JSON.parse(localStorage.getItem(AI_STORE));
    if (s && s.biz === business?.id) { aiHistory = s.history || []; aiView = s.view || []; return; }
  } catch (e) {}
  aiHistory = []; aiView = [];
}
function aiSave() {
  try { localStorage.setItem(AI_STORE, JSON.stringify({ biz: business?.id, history: aiHistory, view: aiView })); }
  catch (e) { /* storage full: keep the chat in memory only */ }
}

// Minimal, safe markdown: everything is escaped first, then a few patterns are re-marked.
function mdInline(s) {
  return s.replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>').replace(/`([^`]+)`/g, '<code>$1</code>');
}
function mdToHtml(text) {
  const lines = esc(text).split('\n');
  const out = [];
  let para = [], list = null, table = null;
  const flushPara = () => { if (para.length) { out.push(`<p>${para.map(mdInline).join('<br>')}</p>`); para = []; } };
  const flushList = () => { if (list) { out.push(`<${list.tag}>${list.items.map((i) => `<li>${mdInline(i)}</li>`).join('')}</${list.tag}>`); list = null; } };
  const flushTable = () => {
    if (table) {
      const [head, ...rows] = table;
      out.push(`<table><thead><tr>${head.map((c) => `<th>${mdInline(c)}</th>`).join('')}</tr></thead><tbody>${rows.map((r) => `<tr>${r.map((c) => `<td>${mdInline(c)}</td>`).join('')}</tr>`).join('')}</tbody></table>`);
      table = null;
    }
  };
  const flushAll = () => { flushPara(); flushList(); flushTable(); };
  for (const raw of lines) {
    const line = raw.trimEnd();
    if (/^\s*\|.*\|\s*$/.test(line)) {
      flushPara(); flushList();
      if (/^\s*\|[\s:|-]+\|\s*$/.test(line)) continue; // |---|---| separator
      const cells = line.trim().replace(/^\||\|$/g, '').split('|').map((c) => c.trim());
      (table = table || []).push(cells);
      continue;
    }
    flushTable();
    let m;
    if ((m = line.match(/^\s*(?:[-*•])\s+(.*)$/))) { flushPara(); if (list && list.tag !== 'ul') flushList(); (list = list || { tag: 'ul', items: [] }).items.push(m[1]); continue; }
    if ((m = line.match(/^\s*\d+[.)]\s+(.*)$/))) { flushPara(); if (list && list.tag !== 'ol') flushList(); (list = list || { tag: 'ol', items: [] }).items.push(m[1]); continue; }
    if ((m = line.match(/^#{1,4}\s+(.*)$/))) { flushAll(); out.push(`<div class="md-h">${mdInline(m[1])}</div>`); continue; }
    if (!line.trim()) { flushAll(); continue; }
    flushList();
    para.push(line);
  }
  flushAll();
  return out.join('');
}

function openAssistant() {
  if (!isOwner()) return;
  if (enforceSubscription()) return;
  aiLoad();
  showScreen('assistant');
  if (!delivLoaded) loadDeliveries().then(() => renderAssistant()).catch(() => {});
}
function renderAssistant() {
  const log = $('ai-log');
  log.innerHTML = '';
  if (!aiView.length) {
    const e = document.createElement('div');
    e.className = 'ai-empty';
    e.innerHTML = `<div class="icon-circle">${ICON('spark')}</div><h2>${t('aiHello')}</h2><p dir="auto">${esc(t('aiIntro'))}</p><div class="ai-chips"></div>`;
    for (const k of ['aiS1', 'aiS2', 'aiS3', 'aiS4']) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'ai-chip';
      b.dir = 'auto';
      b.textContent = t(k);
      b.onclick = () => aiSend(t(k));
      e.querySelector('.ai-chips').appendChild(b);
    }
    log.appendChild(e);
  }
  aiView.forEach((m, idx) => {
    if (m.role === 'invoice') { log.appendChild(renderInvoiceCard(m, idx)); return; }
    const d = document.createElement('div');
    d.className = 'msg ' + m.role;
    d.dir = 'auto';
    if (m.role === 'bot') {
      d.innerHTML = mdToHtml(m.text || '');
      const tools = document.createElement('div');
      tools.className = 'msg-tools';
      const copy = document.createElement('button');
      copy.type = 'button';
      copy.innerHTML = `${ICON('copy')}<span>${t('aiCopy')}</span>`;
      copy.onclick = () => { navigator.clipboard?.writeText(m.text || '').then(() => toast(t('copied').split('—')[0].trim())).catch(() => {}); };
      tools.appendChild(copy);
      for (const a of m.actions || []) {
        if (a.type === 'open_order') {
          const b = document.createElement('button');
          b.type = 'button';
          b.innerHTML = `${ICON('truck')}<span>${t('aiOpenOrder')}</span>`;
          b.onclick = async () => { busy(true); try { await loadDeliveries(); } catch (e) {} busy(false); openOrder(a.order_id); };
          tools.appendChild(b);
        }
      }
      d.appendChild(tools);
    } else {
      d.textContent = m.text || '';
    }
    log.appendChild(d);
  });
  if (aiBusy) {
    const ty = document.createElement('div');
    ty.className = 'typing';
    ty.innerHTML = '<span></span><span></span><span></span>';
    log.appendChild(ty);
  }
  $('ai-send').disabled = aiBusy;
  $('ai-attach').disabled = aiBusy;
  requestAnimationFrame(() => { log.scrollTop = log.scrollHeight; });
}
async function callAssistant(body) {
  try {
    const { data, error } = await sb.functions.invoke('ss-assistant', { body });
    if (!error) return { data };
    let ctx = null;
    try { ctx = await error.context?.json?.(); } catch (e) {}
    const status = error.context?.status;
    const code = ctx?.code || (status === 404 ? 'not_configured' : null);
    if (code === 'not_configured') return { error: t('aiNotReady') };
    if (code === 'limit') return { error: t('aiLimit') };
    if (code === 'too_long') return { error: t('aiTooLong') };
    return { error: ctx?.error || error.message || t('errGeneric') };
  } catch (e) {
    return { error: t('errGeneric') };
  }
}
async function aiSend(text) {
  text = String(text || '').trim();
  if (!text || aiBusy) return;
  $('ai-input').value = '';
  autoGrow($('ai-input'));
  aiView.push({ role: 'me', text });
  const before = aiHistory;
  aiHistory = [...aiHistory, { role: 'user', content: text }];
  aiBusy = true;
  renderAssistant();
  const { data, error } = await callAssistant({ action: 'chat', messages: aiHistory });
  aiBusy = false;
  if (error) {
    aiHistory = before; // keep the API history consistent; the failed question stays visible
    aiView.push({ role: 'err', text: error });
  } else {
    aiHistory = data.messages || aiHistory;
    aiView.push({ role: 'bot', text: data.reply || '…', actions: data.actions || [] });
    if ((data.actions || []).some((a) => a.type === 'open_order')) loadDeliveries().catch(() => {});
  }
  aiSave();
  renderAssistant();
}
function aiNewChat() {
  if (aiBusy) return;
  aiHistory = []; aiView = [];
  aiSave();
  renderAssistant();
}
function autoGrow(el) { el.style.height = 'auto'; el.style.height = Math.min(140, el.scrollHeight) + 'px'; }

// ---------- invoice photo ----------
async function onInvoicePicked(ev) {
  const file = ev.target.files && ev.target.files[0];
  ev.target.value = '';
  if (!file || aiBusy) return;
  let dataUrl;
  try { dataUrl = await downscaleImage(file, 1800, 0.85); } catch (e) { toast(t('errGeneric')); return; }
  aiView.push({ role: 'me', text: t('aiReadingInvoice') });
  aiBusy = true;
  renderAssistant();
  const { data, error } = await callAssistant({ action: 'invoice', image: dataUrl.split(',')[1], media_type: 'image/jpeg' });
  aiBusy = false;
  if (error) aiView.push({ role: 'err', text: error });
  else if (!data.invoice?.lines?.length) aiView.push({ role: 'err', text: t('aiNoLines') });
  else aiView.push({ role: 'invoice', invoice: data.invoice, done: {} });
  aiSave();
  renderAssistant();
}
function renderInvoiceCard(m, idx) {
  const inv = m.invoice;
  const card = document.createElement('div');
  card.className = 'inv-card';
  const prodName = (id) => products.find((p) => p.id === id)?.name;
  const matched = inv.lines.filter((l) => l.product_id && prodName(l.product_id));
  const supOpts = `<option value="">${esc(t('aiPickSupplier'))}</option>` + suppliers.map((s) => `<option value="${s.id}" ${s.id === inv.supplier_id ? 'selected' : ''}>${esc(s.name)}${s.branch ? ' — ' + esc(s.branch) : ''}</option>`).join('');
  const wh = getWh(currentWhId);
  card.innerHTML = `
    <h3>${ICON('file')} ${t('aiInvoiceT')}${inv.supplier_name ? ' · ' + esc(inv.supplier_name) : ''}</h3>
    ${inv.invoice_date ? `<div class="meta">${esc(inv.invoice_date)}</div>` : ''}
    <table class="inv-table">
      <thead><tr><th>${t('prodName')}</th><th class="num">${t('aiUnitCost')}</th><th class="num">${t('aiShelf')}</th></tr></thead>
      <tbody>${inv.lines.map((l) => {
        const pn = l.product_id ? prodName(l.product_id) : null;
        return `<tr>
          <td dir="auto">${esc(l.description)}
            <div class="${pn ? 'matched' : 'nomatch'}">${pn ? '› ' + esc(pn) : esc(t('aiNotMatched'))}</div>
            <div class="matched">${l.cases} × ${l.units_per_case} · VAT ${l.vat_rate}%</div></td>
          <td class="num">${money(l.unit_cost_ex_vat)}<div class="matched">${t('aiExVat')}</div></td>
          <td class="num"><b>${money(l.suggested_shelf_price)}</b><div class="matched">${l.margin_pct}%</div></td></tr>`;
      }).join('')}</tbody>
    </table>
    ${inv.notes ? `<div class="meta" dir="auto">${esc(inv.notes)}</div>` : ''}
    <select class="inv-sup">${supOpts}</select>
    <div class="btn-col">
      <button type="button" class="ghost-btn" data-act="prices">${ICON('store')}<span>${t('aiSavePrices')}</span></button>
      <button type="button" class="ghost-btn" data-act="shelf">${ICON('dollar')}<span>${t('aiSetShelf')}${wh ? ' · ' + esc(wh.name) : ''}</span></button>
      <button type="button" class="primary-btn" data-act="receive">${ICON('truck')}<span>${t('aiReceive')}</span></button>
    </div>`;
  const sel = card.querySelector('.inv-sup');
  sel.onchange = () => { inv.supplier_id = sel.value || null; aiSave(); };
  card.querySelectorAll('[data-act]').forEach((b) => {
    const act = b.dataset.act;
    if (m.done[act] || !matched.length) { b.disabled = true; b.style.opacity = '.5'; }
    if (m.done[act]) b.querySelector('span').textContent = '✔ ' + b.querySelector('span').textContent;
    b.onclick = () => invoiceAction(act, m, matched);
  });
  return card;
}
async function invoiceAction(act, m, matched) {
  if (enforceSubscription()) return;
  const inv = m.invoice;
  const wh = getWh(currentWhId);
  if ((act === 'prices' || act === 'receive') && !inv.supplier_id) { toast(t('aiPickSupplier')); return; }
  if (act === 'shelf' && !confirm(t('aiConfirmShelf', matched.length, wh?.name || ''))) return;
  if (act === 'receive' && !confirm(t('aiConfirmReceive', matched.length, wh?.name || ''))) return;
  busy(true);
  try {
    const now = new Date().toISOString();
    if (act === 'prices') {
      const rows = new Map();
      for (const l of matched) rows.set(l.product_id, { supplier_id: inv.supplier_id, product_id: l.product_id, business_id: business.id, price: l.unit_cost_ex_vat, updated_at: now });
      const { error } = await sb.from('ss_supplier_prices').upsert([...rows.values()], { onConflict: 'supplier_id,product_id' });
      if (error) throw error;
      await loadDeliveries();
      toast(t('aiPricesSaved', rows.size));
    } else if (act === 'shelf') {
      const rows = new Map();
      for (const l of matched) rows.set(l.product_id, { product_id: l.product_id, warehouse_id: currentWhId, business_id: business.id, price: l.suggested_shelf_price });
      const { error } = await sb.from('ss_stock').upsert([...rows.values()], { onConflict: 'product_id,warehouse_id' });
      if (error) throw error;
      await loadAll();
      toast(t('aiShelfSaved', rows.size));
    } else if (act === 'receive') {
      const items = new Map();
      for (const l of matched) {
        const qty = Math.max(1, Math.round(l.cases * l.units_per_case));
        const ex = items.get(l.product_id);
        items.set(l.product_id, { qty: (ex?.qty || 0) + qty, unit_price: l.unit_cost_ex_vat });
      }
      const { data: order, error } = await sb.from('ss_orders').insert({
        business_id: business.id, supplier_id: inv.supplier_id, warehouse_id: currentWhId, created_by: member.id,
        notes: `Invoice${inv.invoice_date ? ' ' + inv.invoice_date : ''} (scanned)`,
      }).select().single();
      if (error) throw error;
      const { error: itErr } = await sb.from('ss_order_items').insert([...items.entries()].map(([pid, v]) => ({
        order_id: order.id, business_id: business.id, product_id: pid, qty: v.qty, unit_price: v.unit_price,
      })));
      if (itErr) throw itErr;
      const { data: n, error: rErr } = await sb.rpc('ss_receive_order', { p_order_id: order.id });
      if (rErr) throw rErr;
      await loadAll();
      await loadDeliveries();
      toast(t('deliveredToast', typeof n === 'number' ? n : items.size), 3500);
    }
    m.done[act] = true;
    aiSave();
  } catch (e) {
    toast(e.message || t('errGeneric'));
  }
  busy(false);
  renderAssistant();
}

// ---------------- Subscribe screen ----------------
function renderSubscribe() {
  $('sub-price').textContent = PRICE_TEXT[lang] || PRICE_TEXT.en;
  const btn = $('sub-btn');
  const note = $('sub-note');
  if (PAYMENT_LINK) {
    btn.style.display = 'block';
    btn.onclick = () => { location.href = PAYMENT_LINK + '?client_reference_id=' + business.id; };
    note.textContent = t('subAfter');
  } else {
    btn.style.display = 'none';
    note.textContent = t('subContact');
  }
}

// ---------------- Render all ----------------
function renderAll() {
  applyLangStatics();
  if ($('screen-home').classList.contains('active')) renderHome();
  if ($('screen-admin').classList.contains('active')) renderAdmin();
  if ($('screen-subscribe').classList.contains('active')) renderSubscribe();
  if ($('screen-deliveries').classList.contains('active')) renderDeliveries();
  if ($('screen-suppliers').classList.contains('active')) renderSuppliers();
  if ($('screen-stocktake').classList.contains('active')) renderStocktake();
  if ($('screen-order').classList.contains('active') && editingOrder) { readOrderForm(); renderOrder(); }
  if ($('screen-streport').classList.contains('active') && reportData) renderStocktakeReport();
  if ($('screen-assistant').classList.contains('active')) renderAssistant();
}
function applyLangStatics() { applyLang(); }

// ---------------- Wire up ----------------
function on(id, fn) { const el = $(id); if (el) el.onclick = fn; }
document.addEventListener('DOMContentLoaded', async () => {
  buildKeypad();
  applyLang();

  // landing
  on('cta-signup', () => { $('su-done').style.display = 'none'; showScreen('auth'); switchAuthTab('signup'); });
  on('cta-login', () => { showScreen('auth'); switchAuthTab('login'); });
  on('cta-worker', () => showScreen('worker'));
  on('nav-brand', () => showScreen('landing'));

  // auth
  on('auth-back', () => showScreen('landing'));
  on('tab-signup', () => switchAuthTab('signup'));
  on('tab-login', () => switchAuthTab('login'));
  on('su-submit', ownerSignup);
  on('li-submit', ownerLogin);
  on('li-forgot', forgotPassword);
  on('worker-back', () => showScreen('landing'));
  on('wl-submit', workerLogin);
  on('cb-submit', createBizSubmit);

  // app
  on('scan-btn', () => startScan('lookup'));
  on('sell-btn', startSellMode);
  on('sell-qty-minus', () => { sellQty = Math.max(1, sellQty - 1); updateSellQtyUI(); });
  on('sell-qty-plus', () => { sellQty = Math.min(99, sellQty + 1); updateSellQtyUI(); });
  on('open-keypad', () => { scanMode = 'lookup'; showScreen('keypad'); });
  on('keypad-back', () => { const back = scanMode === 'count' ? 'stocktake' : 'home'; scanMode = 'lookup'; showScreen(back); });
  on('detail-back', () => showScreen('home'));
  on('detail-edit', () => editProduct(currentProductId));
  on('notfound-back', () => showScreen('home'));
  on('notfound-add', addProductWithBarcode);
  on('notfound-rescan', () => startScan('lookup'));
  on('scan-close', () => { stopScan(); if (CONTINUOUS_MODES.includes(scanMode)) scanMode = 'lookup'; showScreen(scanReturnTo); });
  on('scan-manual', () => { stopScan(); showScreen('keypad'); });
  on('scan-manual2', () => { stopScan(); showScreen('keypad'); });
  on('home-wh-pill', openWhPicker);
  on('nav-home', () => showScreen('home'));
  on('nav-admin', () => showScreen('admin'));
  on('nav-home2', () => showScreen('home'));
  on('admin-add', newProduct);
  on('admin-wh', openWhManager);
  on('admin-workers', openWorkers);
  on('admin-import', openImportSheet);
  on('admin-settings', openSettings);
  on('admin-logout', logout);
  on('add-wh-btn', addWarehouse);
  on('add-worker-btn', addWorker);
  on('save-currency', saveCurrency);
  on('form-back', () => showScreen('admin'));
  on('photo-pick', () => $('photo-input').click());
  on('form-scan', () => startScan('form'));
  on('form-save', saveProduct);
  on('form-delete', deleteProduct);
  on('sub-logout', logout);
  on('import-template-btn', downloadCsvTemplate);
  on('import-pick-btn', () => $('import-file').click());
  on('import-confirm', runImport);
  // assistant tab
  for (const id of ['nav-ai', 'nav-ai2', 'nav-ai3']) on(id, openAssistant);
  on('nav-home4', () => showScreen('home'));
  on('nav-deliv4', openDeliveries);
  on('nav-admin4', () => showScreen('admin'));
  on('ai-new', aiNewChat);
  on('ai-send', () => aiSend($('ai-input').value));
  on('ai-attach', () => $('ai-invoice-input').click());
  $('ai-invoice-input').addEventListener('change', onInvoicePicked);
  $('ai-input').addEventListener('input', (e) => autoGrow(e.target));
  $('ai-input').addEventListener('keydown', (e) => {
    if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); aiSend($('ai-input').value); }
  });
  // deliveries tab
  for (const id of ['nav-deliv', 'nav-deliv2']) on(id, openDeliveries);
  on('nav-home3', () => showScreen('home'));
  on('nav-admin3', () => showScreen('admin'));
  on('deliv-low', () => newOrder({ prefillLow: true }));
  on('deliv-new-order', () => newOrder());
  on('deliv-stocktake', openStocktake);
  on('deliv-suppliers', openSuppliers);
  on('deliv-compare', () => startScan('lookup'));
  on('suppliers-back', openDeliveries);
  on('suppliers-add', () => openSupplier(null));
  on('supplier-back', () => showScreen('suppliers'));
  on('sup-save', saveSupplier);
  on('sup-delete', deleteSupplier);
  on('sup-import-btn', () => $('sup-import-file').click());
  $('sup-import-file').addEventListener('change', onSupplierPricesCsv);
  $('sup-price-search').addEventListener('input', renderSupplierPrices);
  on('order-back', openDeliveries);
  on('order-add-low', () => { readOrderForm(); addLowStockToOrder(); });
  $('order-add-search').addEventListener('input', renderOrderSearch);
  $('order-supplier').addEventListener('change', () => { readOrderForm(); renderOrder(); });
  $('order-wh').addEventListener('change', () => { readOrderForm(); renderOrder(); });
  on('order-save', saveOrderDraft);
  on('order-wa', () => sendOrder('wa'));
  on('order-email', () => sendOrder('email'));
  on('order-share', () => sendOrder('share'));
  on('order-delivered', markOrderDelivered);
  on('order-cancel', cancelOrder);
  on('order-delete', deleteOrder);
  on('st-back', () => { if (stDraft) stDraft.notes = $('st-notes').value.trim(); stDraftSave(); openDeliveries(); });
  on('st-scan', () => { sellQty = 1; updateSellQtyUI(); startScan('count'); });
  on('st-photo-btn', () => $('st-photo-input').click());
  $('st-photo-input').addEventListener('change', onStocktakePhotos);
  $('st-search').addEventListener('input', renderStocktake);
  $('st-notes').addEventListener('change', () => { stDraft.notes = $('st-notes').value.trim(); stDraftSave(); });
  on('st-clear', clearStocktake);
  on('st-submit', submitStocktake);
  on('rep-back', openDeliveries);
  on('rep-csv', downloadStocktakeCsv);
  on('rep-pdf', () => window.print());
  $('import-file').addEventListener('change', onImportFilePicked);
  $('photo-input').addEventListener('change', onPhotoPicked);
  $('form-barcode').addEventListener('change', maybeAutofill);
  $('search-input').addEventListener('input', renderHomeList);
  document.querySelectorAll('.sheet-backdrop').forEach((el) => {
    el.addEventListener('click', (ev) => { if (ev.target === el) el.classList.remove('open'); });
  });

  sb.auth.onAuthStateChange((event) => {
    if (event === 'SIGNED_OUT') { showScreen('landing'); }
  });

  await route();
});

function switchAuthTab(which) {
  $('tab-signup').classList.toggle('on', which === 'signup');
  $('tab-login').classList.toggle('on', which === 'login');
  $('pane-signup').style.display = which === 'signup' ? 'flex' : 'none';
  $('pane-login').style.display = which === 'login' ? 'flex' : 'none';
}
