const { chromium } = require('playwright');
const path = require('path');

const REF = 'cynvjtxxrbbjfehchqhe';
const UID = '11111111-1111-1111-1111-111111111111';
const BIZ = '22222222-2222-2222-2222-222222222222';
const WH_A = '33333333-3333-3333-3333-333333333331';
const WH_B = '33333333-3333-3333-3333-333333333332';
const PROD = '44444444-4444-4444-4444-444444444441';

function fakeSession(role) {
  const now = Math.floor(Date.now() / 1000);
  return {
    access_token: 'fake.jwt.token', token_type: 'bearer', expires_in: 3600, expires_at: now + 3600,
    refresh_token: 'fake-refresh',
    user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 'owner@test.com', app_metadata: {}, user_metadata: {}, created_at: new Date().toISOString() },
  };
}

function makeData({ role = 'owner', trialDaysLeft = 10 } = {}) {
  const trialEnds = new Date(Date.now() + trialDaysLeft * 86400000).toISOString();
  return {
    member: { id: 'm1', business_id: BIZ, user_id: UID, display_name: 'Tawrat', role, created_at: new Date().toISOString() },
    business: { id: BIZ, name: 'Test Shop', join_code: 'ABC234', owner_id: UID, currency: '$', subscription_status: 'trial', trial_ends_at: trialEnds, payment_link: null, created_at: new Date().toISOString() },
    warehouses: [
      { id: WH_A, business_id: BIZ, name: 'Warehouse A', color: '#00d4ff', created_at: '2026-01-01' },
      { id: WH_B, business_id: BIZ, name: 'Warehouse B', color: '#ffc24b', created_at: '2026-01-02' },
    ],
    products: [{ id: PROD, business_id: BIZ, barcode: '012345678905', name: 'Rice 5kg', photo_url: null, created_at: '2026-01-03' }],
    stock: [
      { product_id: PROD, warehouse_id: WH_A, business_id: BIZ, price: 12.99, stock: 0 },
      { product_id: PROD, warehouse_id: WH_B, business_id: BIZ, price: 12.50, stock: 40 },
    ],
    members: [
      { id: 'm1', display_name: 'Tawrat', role: 'owner', created_at: '2026-01-01' },
      { id: 'm2', display_name: 'Ali', role: 'worker', created_at: '2026-01-02' },
    ],
    suppliers: [
      { id: 'sup-1', business_id: BIZ, name: 'Booker', branch: 'Enfield', website: 'https://www.booker.co.uk', phone: '020 8805 0000', whatsapp: '07700 900123', email: 'orders@example.com', notes: null },
      { id: 'sup-2', business_id: BIZ, name: 'Bestway', branch: null, website: null, phone: null, whatsapp: null, email: null, notes: null },
    ],
    supplierPrices: [
      { supplier_id: 'sup-1', product_id: PROD, price: 9.80 },
      { supplier_id: 'sup-2', product_id: PROD, price: 9.10 },
    ],
    orders: [],
    stocktakes: [],
    calls: [], // write requests the app made, for assertions
  };
}

async function mockSupabase(page, data) {
  await page.route(`**/${REF}.supabase.co/**`, async (route) => {
    const url = route.request().url();
    const json = (body) => route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(body) });
    if (url.includes('/auth/v1/user')) return json(fakeSession().user);
    if (url.includes('/auth/v1/token')) return json(fakeSession());
    if (url.includes('/functions/v1/ss-signup')) return json({ ok: true });
    if (url.includes('/functions/v1/ss-assistant')) {
      const b = route.request().postDataJSON();
      data.calls.push(['ai', b]);
      if (data.aiMode === 'off') return route.fulfill({ status: 503, contentType: 'application/json', body: JSON.stringify({ error: 'assistant not configured', code: 'not_configured' }) });
      if (b.action === 'invoice') {
        return json({ invoice: { supplier_name: 'Booker Ltd', supplier_id: 'sup-1', invoice_date: '2026-11-12', notes: 'Delivery charge £5 not included',
          lines: [
            { description: 'RICE 5KG X4', product_id: PROD, cases: 2, units_per_case: 4, vat_rate: 0, case_price_ex_vat: 30, unit_cost_ex_vat: 7.5, unit_cost_inc_vat: 7.5, suggested_shelf_price: 10.79, margin_pct: 30.5 },
            { description: 'COLA 330ML X24', product_id: null, cases: 1, units_per_case: 24, vat_rate: 20, case_price_ex_vat: 9.6, unit_cost_ex_vat: 0.4, unit_cost_inc_vat: 0.48, suggested_shelf_price: 0.69, margin_pct: 30.4 },
          ] } });
      }
      const reply = data.aiReply || 'Low stock in **Warehouse A**:\n\n| Product | Stock |\n|---|---|\n| Rice 5kg | 0 |\n\n- Cheapest: Bestway £9.10\n\nShall I make a draft order?';
      return json({ messages: [...b.messages, { role: 'assistant', content: [{ type: 'text', text: reply }] }], reply, actions: data.aiActions || [], month_cost_usd: 0.02 });
    }
    if (url.includes('/rest/v1/ss_members')) {
      if (url.includes('user_id=eq.')) return json(data.member); // maybeSingle
      return json(data.members);
    }
    const method = route.request().method();
    const body = () => { try { return route.request().postDataJSON(); } catch (e) { return null; } };
    // Deliveries tables -- checked before ss_stock, since 'ss_stocktakes' contains 'ss_stock'
    if (data.noDelivTables && /\/rest\/v1\/(ss_suppliers|ss_supplier_prices|ss_orders|ss_stocktakes)/.test(url)) {
      return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST205', message: "Could not find the table in the schema cache" }) });
    }
    if (url.includes('/rest/v1/ss_suppliers')) {
      if (method === 'POST') { const b = body(); data.calls.push(['supplier+', b]); const row = { id: 'sup-new', notes: null, branch: null, phone: null, whatsapp: null, email: null, ...b }; data.suppliers.push(row); return json(row); }
      if (method !== 'GET') { data.calls.push(['supplier' + method, body()]); return json([]); }
      return json(data.suppliers);
    }
    if (url.includes('/rest/v1/ss_supplier_prices')) {
      if (method !== 'GET') { data.calls.push(['prices' + method, body()]); return json([]); }
      return json(data.supplierPrices);
    }
    if (url.includes('/rest/v1/ss_order_items')) { data.calls.push(['items' + method, body()]); return json([]); }
    if (url.includes('/rest/v1/ss_orders')) {
      if (method === 'POST') {
        const b = body(); data.calls.push(['order+', b]);
        const row = { id: 'ord-1', status: 'draft', created_at: new Date().toISOString(), sent_at: null, delivered_at: null, ...b };
        data.orders.unshift({ ...row, ss_order_items: [] });
        return json(row);
      }
      if (method !== 'GET') { data.calls.push(['order' + method, body()]); const b = body() || {}; if (data.orders[0]) Object.assign(data.orders[0], b); return json([]); }
      return json(data.orders);
    }
    if (url.includes('/rest/v1/rpc/ss_receive_order')) {
      data.calls.push(['receive', body()]);
      if (data.orders[0]) data.orders[0].status = 'delivered';
      return json(1);
    }
    if (url.includes('/rest/v1/rpc/ss_submit_stocktake')) {
      const b = body(); data.calls.push(['stocktake', b]);
      data.stocktakes.unshift({ id: 'st-1', business_id: BIZ, warehouse_id: b.p_warehouse_id, created_by: 'm1', notes: b.p_notes, photo_paths: b.p_photo_paths, created_at: new Date().toISOString(), ss_stocktake_lines: [{ count: b.p_lines.length }] });
      data.stockLines = b.p_lines.map((l) => ({ product_id: l.product_id, expected: 0, counted: l.counted }));
      return json('st-1');
    }
    if (url.includes('/rest/v1/ss_stocktake_lines')) return json(data.stockLines || []);
    if (url.includes('/rest/v1/ss_stocktakes')) return json(data.stocktakes);
    if (url.includes('/storage/v1/object/sign/')) return json([]);
    if (url.includes('/storage/v1/object/')) { data.calls.push(['upload', url.split('/object/')[1]]); return json({ Key: 'x' }); }
    if (url.includes('/rest/v1/ss_businesses')) return json(data.business); // single
    if (url.includes('/rest/v1/ss_warehouses')) return json(data.warehouses);
    if (url.includes('/rest/v1/ss_competitor_prices')) {
      if (data.noDelivTables) return route.fulfill({ status: 404, contentType: 'application/json', body: JSON.stringify({ code: 'PGRST205' }) });
      return json(data.compRows || []);
    }
    if (url.includes('/functions/v1/ss-price-check')) {
      data.calls.push(['pricecheck', route.request().postDataJSON()]);
      data.compRows = [
        { product_id: PROD, retailer: 'poundland', url: 'https://www.poundland.co.uk/products/rice', title: 'Rice 5kg', price: 10, match: 'barcode', checked_at: new Date().toISOString() },
        { product_id: PROD, retailer: 'homebargains', url: 'https://home.bargains/product/x/rice', title: 'Basmati Rice 5kg', price: 11.49, match: 'name', checked_at: new Date().toISOString() },
        { product_id: PROD, retailer: 'yorkshire', url: null, title: null, price: null, match: 'none', checked_at: new Date().toISOString() },
      ];
      return json({ results: data.compRows });
    }
    if (url.includes('/rest/v1/ss_products')) {
      if (route.request().method() !== 'GET') { data.calls.push(['product' + route.request().method(), route.request().postDataJSON()]); return json([]); }
      return json(data.products);
    }
    if (url.includes('/rest/v1/ss_stock')) {
      if (route.request().method() !== 'GET') { data.calls.push(['stock' + route.request().method(), (() => { try { return route.request().postDataJSON(); } catch (e) { return null; } })()]); return json([]); }
      return json(data.stock);
    }
    if (url.includes('/rest/v1/rpc/ss_record_sale')) {
      const body = route.request().postDataJSON();
      return json([{ new_stock: 100 - body.p_qty, sale_id: 'sale-1' }]);
    }
    if (url.includes('/realtime/')) return route.abort();
    return json([]);
  });
}

async function seedSession(page) {
  await page.addInitScript(([ref, sess]) => {
    localStorage.setItem(`sb-${ref}-auth-token`, JSON.stringify(sess));
  }, [REF, fakeSession()]);
}

(async () => {
  const browser = await chromium.launch(
    process.env.PLAYWRIGHT_BROWSERS_PATH ? { executablePath: '/opt/pw-browsers/chromium' } : {}
  );
  const errors = [];
  const file = 'file://' + path.resolve(__dirname, 'dist/index.html');

  // ---------- 1. Logged-out: landing page ----------
  let page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => errors.push('PAGEERROR: ' + e.message));
  await mockSupabase(page, makeData());
  await page.goto(file);
  await page.waitForTimeout(700);
  console.log('landing visible:', await page.locator('#screen-landing.active').count());
  console.log('hero headline:', (await page.locator('.hero h1').textContent()).slice(0, 40) + '…');
  // auth screen tabs
  await page.click('#cta-signup');
  console.log('auth screen:', await page.locator('#screen-auth.active').count(), '| signup pane shown:', await page.locator('#pane-signup').isVisible());
  await page.click('#tab-login');
  console.log('login pane shown:', await page.locator('#pane-login').isVisible());
  await page.click('#auth-back');
  await page.click('#cta-worker');
  console.log('worker login screen:', await page.locator('#screen-worker.active').count());
  // language switch on landing
  await page.click('#worker-back');
  await page.locator('#screen-landing .lang-row button', { hasText: 'پښتو' }).click();
  console.log('PS hero:', (await page.locator('.hero h1').textContent()).slice(0, 30) + '…');
  console.log('PS dir:', await page.evaluate(() => document.documentElement.dir));
  await page.locator('#screen-landing .lang-row button', { hasText: 'English' }).click();
  await page.close();

  // ---------- 1b. Full signup flow through the UI ----------
  page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => errors.push('PAGEERROR1b: ' + e.message));
  await mockSupabase(page, makeData());
  await page.goto(file);
  await page.waitForTimeout(700);
  await page.click('#cta-signup');
  await page.fill('#su-bizname', 'My Test Shop');
  await page.fill('#su-myname', 'Tawrat');
  await page.fill('#su-email', 'owner@test.com');
  await page.fill('#su-password', 'password123');
  await page.click('#su-submit');
  await page.waitForTimeout(1500);
  console.log('\n[signup] lands on home after instant signup:', await page.locator('#screen-home.active').count());
  await page.close();

  // ---------- 2. Logged-in owner, active trial ----------
  page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => errors.push('PAGEERROR2: ' + e.message));
  await mockSupabase(page, makeData({ trialDaysLeft: 10 }));
  await seedSession(page);
  await page.goto(file);
  await page.waitForTimeout(1200);
  console.log('\n[owner] home visible:', await page.locator('#screen-home.active').count());
  console.log('[owner] warehouse pill:', await page.locator('#home-wh-name').textContent());
  console.log('[owner] trial banner:', await page.locator('#trial-banner').textContent());
  console.log('[owner] product cards:', await page.locator('.prod-card').count());
  console.log('[owner] manage tab visible:', await page.locator('#nav-admin').isVisible());
  // product detail with out-of-stock + other warehouse
  await page.locator('.prod-card').first().click();
  await page.waitForTimeout(300);
  console.log('[owner] detail name:', await page.locator('.detail-name').textContent());
  console.log('[owner] main price:', await page.locator('.price-box .amount').textContent());
  console.log('[owner] other-wh rows:', await page.locator('.other-wh-list .wh-row').count());
  await page.locator('.other-wh-list .wh-row').first().click();
  await page.waitForTimeout(300);
  console.log('[owner] after switch price:', await page.locator('.price-box .amount').textContent());
  // manage screen
  await page.click('#detail-back');
  await page.click('#nav-admin');
  await page.waitForTimeout(300);
  console.log('[owner] admin visible:', await page.locator('#screen-admin.active').count());
  console.log('[owner] join code shown:', await page.locator('#admin-code').textContent());
  console.log('[owner] product count:', await page.locator('#admin-count').textContent());
  // workers sheet
  await page.click('#admin-workers');
  await page.waitForTimeout(200);
  console.log('[owner] workers listed:', await page.locator('#workers-list .wh-row').count());
  await page.mouse.click(10, 100);
  // CSV import sheet
  await page.click('#admin-import');
  await page.waitForTimeout(200);
  console.log('[owner] import sheet open:', await page.locator('#import-sheet.open').count());
  const csv = 'barcode,name,warehouse,price,stock\n'
    + '5000000000001,Cooking Oil 1L,Warehouse A,4.50,120\n'
    + '5000000000001,Cooking Oil 1L,Warehouse B,4.25,30\n'
    + '5000000000002,Cola 12-pack,Nonexistent Warehouse,8.00,60\n';
  await page.setInputFiles('#import-file', { name: 'products.csv', mimeType: 'text/csv', buffer: Buffer.from(csv) });
  await page.waitForTimeout(200);
  console.log('[owner] import preview:', (await page.locator('#import-summary').textContent()).replace(/\s+/g, ' '));
  console.log('[owner] import confirm visible:', await page.locator('#import-confirm').isVisible());
  await page.click('#import-confirm');
  await page.waitForTimeout(300);
  console.log('[owner] import sheet closed after confirm:', await page.locator('#import-sheet.open').count() === 0);
  // Sell mode (camera is unavailable in this headless run, so it falls through to
  // the existing "type barcode" manual-entry path -- exercises the same handleSell()
  // code a real scan would call)
  await page.click('#nav-home2');
  await page.waitForTimeout(200);
  await page.click('#sell-btn');
  await page.waitForTimeout(800);
  console.log('[sell] qty bar visible:', await page.locator('#sell-qty-bar.show').count());
  await page.click('#sell-qty-plus');
  await page.click('#sell-qty-plus');
  console.log('[sell] qty after 2 taps:', await page.locator('#sell-qty-val').textContent());
  console.log('[sell] camera error fallback shown:', await page.locator('#scan-err').isVisible());
  await page.click('#scan-manual2');
  await page.waitForTimeout(200);
  console.log('[sell] on keypad after camera-fail fallback:', await page.locator('#screen-keypad.active').count());
  for (const d of '012345678905') await page.locator('#keypad button', { hasText: new RegExp('^' + d + '$') }).click();
  await page.locator('#keypad .go').click();
  await page.waitForTimeout(300);
  console.log('[sell] toast after sale:', await page.locator('#toast').textContent());
  console.log('[sell] stayed on keypad (continuous sell):', await page.locator('#screen-keypad.active').count());
  // leaving sell mode via home should not leave scanMode stuck on 'sell'
  await page.click('#keypad-back');
  await page.click('#open-keypad');
  await page.waitForTimeout(200);
  for (const d of '012345678905') await page.locator('#keypad button', { hasText: new RegExp('^' + d + '$') }).click();
  await page.locator('#keypad .go').click();
  await page.waitForTimeout(300);
  console.log('[sell] scanMode reset -> plain lookup opens detail:', await page.locator('#screen-detail.active').count());
  await page.click('#detail-back');
  await page.click('#nav-admin');
  await page.waitForTimeout(200);
  // add product form
  await page.click('#admin-add');
  await page.waitForTimeout(200);
  console.log('[owner] form visible:', await page.locator('#screen-form.active').count(), '| wh price rows:', await page.locator('#form-wh-list .wh-price-row').count());
  // keypad lookup
  await page.click('#form-back');
  await page.click('#nav-home2');
  await page.click('#open-keypad');
  for (const d of '012345678905') await page.locator('#keypad button', { hasText: new RegExp('^' + d + '$') }).click();
  await page.locator('#keypad .go').click();
  await page.waitForTimeout(200);
  console.log('[owner] keypad lookup → detail:', await page.locator('#screen-detail.active').count());
  // unknown barcode → notfound with add (owner)
  await page.click('#detail-back');
  await page.click('#open-keypad');
  for (const d of '777') await page.locator('#keypad button', { hasText: new RegExp('^' + d + '$') }).click();
  await page.locator('#keypad .go').click();
  await page.waitForTimeout(200);
  console.log('[owner] notfound shown:', await page.locator('#screen-notfound.active').count(), '| add btn visible:', await page.locator('#notfound-add').isVisible());
  await page.screenshot({ path: 'shot2-home.png' });
  await page.close();

  // ---------- 2b. Deliveries tab: suppliers, price comparison, orders, stock take ----------
  page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => errors.push('PAGEERROR2b: ' + e.message));
  page.on('dialog', (d) => d.accept());
  const dd = makeData();
  await mockSupabase(page, dd);
  await seedSession(page);
  await page.goto(file);
  await page.waitForTimeout(1200);
  console.log('\n[deliv] deliveries tab visible for owner:', await page.locator('#nav-deliv').isVisible());
  // price comparison on the product detail screen
  await page.locator('.prod-card').first().click();
  await page.waitForTimeout(300);
  const supRows = page.locator('#detail-body [data-sup]');
  console.log('[deliv] detail supplier price rows:', await supRows.count(),
    '| cheapest first:', (await supRows.first().textContent()).replace(/\s+/g, ' ').trim());
  await page.click('#detail-back');
  await page.click('#nav-deliv');
  await page.waitForTimeout(400);
  console.log('[deliv] deliveries screen:', await page.locator('#screen-deliveries.active').count());
  console.log('[deliv] low-stock banner:', (await page.locator('#deliv-low').textContent()).replace(/\s+/g, ' ').trim());
  // suppliers
  await page.click('#deliv-suppliers');
  await page.waitForTimeout(200);
  console.log('[deliv] my suppliers:', await page.locator('#suppliers-list .sup-card').count(),
    '| UK directory rows:', await page.locator('#wholesaler-list .wh-row').count(),
    '| Booker already added:', await page.locator('#wholesaler-list .pill-btn.done').count());
  console.log('[deliv] Booker contact buttons:', await page.locator('#suppliers-list .sup-card').first().locator('.chip-btn').count());
  await page.locator('#suppliers-list .sup-head').first().click();
  await page.waitForTimeout(200);
  console.log('[deliv] supplier edit screen:', await page.locator('#screen-supplier.active').count(),
    '| price rows:', await page.locator('#sup-price-list .wh-price-row').count(),
    '| prefilled price:', await page.locator('#sup-price-list .sp-in').first().inputValue());
  await page.locator('#sup-price-list .sp-in').first().fill('9.50');
  await page.click('#sup-save');
  await page.waitForTimeout(400);
  const priceWrite = dd.calls.find((c) => c[0] === 'pricesPOST');
  console.log('[deliv] price upsert sent:', priceWrite ? JSON.stringify(priceWrite[1].map((r) => r.price)) : 'none');
  // add a UK wholesaler from the directory -> lands on its edit screen
  console.log('[deliv] save returns to supplier list:', await page.locator('#screen-suppliers.active').count());
  await page.locator('#wholesaler-list .pill-btn:not(.done)').first().click();
  await page.waitForTimeout(400);
  console.log('[deliv] quick-add wholesaler ->', (dd.calls.find((c) => c[0] === 'supplier+') || [])[1]?.name, '| on edit screen:', await page.locator('#screen-supplier.active').count());
  // order from low-stock banner
  await page.click('#supplier-back');
  await page.click('#suppliers-back');
  await page.waitForTimeout(300);
  await page.click('#deliv-low');
  await page.waitForTimeout(200);
  console.log('[order] prefilled items:', await page.locator('#order-items .order-row').count(), '| qty:', await page.locator('#order-items .qty-in').first().inputValue());
  await page.locator('#order-items [data-act="plus"]').click();
  await page.selectOption('#order-supplier', 'sup-1');
  await page.waitForTimeout(100);
  console.log('[order] total with Booker price:', await page.locator('#order-total').textContent(),
    '| WhatsApp btn:', await page.locator('#order-wa').isVisible(), '| email btn:', await page.locator('#order-email').isVisible());
  await page.click('#order-save');
  await page.waitForTimeout(400);
  const ord = dd.calls.find((c) => c[0] === 'order+');
  const items = dd.calls.find((c) => c[0] === 'itemsPOST');
  console.log('[order] saved order supplier:', ord && ord[1].supplier_id, '| items:', items && JSON.stringify(items[1].map((i) => [i.qty, i.unit_price])));
  await page.click('#order-delivered');
  await page.waitForTimeout(600);
  console.log('[order] receive RPC called:', !!dd.calls.find((c) => c[0] === 'receive'),
    '| status chip:', await page.locator('#order-status').textContent(),
    '| send buttons hidden after delivery:', !(await page.locator('#order-wa').isVisible()));
  await page.click('#order-back');
  await page.waitForTimeout(300);
  console.log('[order] listed on deliveries:', await page.locator('#deliv-orders .admin-row').count());
  // stock take
  await page.click('#deliv-stocktake');
  await page.waitForTimeout(200);
  console.log('[stocktake] screen:', await page.locator('#screen-stocktake.active').count(), '| rows:', await page.locator('#st-list .order-row').count());
  await page.locator('#st-list .count-in').first().fill('7');
  await page.locator('#st-list .count-in').first().dispatchEvent('change');
  await page.waitForTimeout(100);
  console.log('[stocktake] progress:', await page.locator('#st-progress').textContent(), '| diff shown:', (await page.locator('#st-list .sub-bc').first().textContent()).replace(/\s+/g, ' ').trim());
  // count-by-scan fallback: camera fails headless -> keypad in count mode
  await page.click('#st-scan');
  await page.waitForTimeout(800);
  await page.click('#scan-manual2');
  for (const d of '012345678905') await page.locator('#keypad button', { hasText: new RegExp('^' + d + '$') }).click();
  await page.locator('#keypad .go').click();
  await page.waitForTimeout(150);
  console.log('[stocktake] keypad count toast:', await page.locator('#toast').textContent());
  await page.click('#keypad-back');
  await page.waitForTimeout(150);
  console.log('[stocktake] back on stock take:', await page.locator('#screen-stocktake.active').count(), '| count now:', await page.locator('#st-list .count-in').first().inputValue());
  await page.setInputFiles('#st-photo-input', { name: 'shelf.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') });
  await page.waitForTimeout(400);
  console.log('[stocktake] photo thumbs:', await page.locator('#st-photos .st-photo').count());
  await page.fill('#st-notes', 'Top shelf damp');
  await page.click('#st-submit');
  await page.waitForTimeout(800);
  const stc = dd.calls.find((c) => c[0] === 'stocktake');
  console.log('[stocktake] RPC lines:', stc && JSON.stringify(stc[1].p_lines.map((l) => l.counted)), '| photo uploaded:', dd.calls.filter((c) => c[0] === 'upload').length,
    '| photo path scoped to business:', !!stc && stc[1].p_photo_paths[0].startsWith(BIZ + '/'));
  console.log('[stocktake] report screen:', await page.locator('#screen-streport.active').count(), '| report rows:', await page.locator('.rep-table tbody tr').count(),
    '| notes:', await page.locator('.rep-notes').textContent());
  await page.screenshot({ path: 'shot2-report.png', fullPage: true });
  // Pashto render of the deliveries screens shouldn't throw
  await page.click('#rep-back');
  await page.waitForTimeout(300);
  await page.evaluate(() => { localStorage.setItem('ss_lang', 'ps'); });
  await page.click('#nav-admin3');
  await page.click('#admin-settings');
  await page.locator('#settings-sheet .lang-row button', { hasText: 'پښتو' }).click();
  await page.mouse.click(10, 100);
  await page.click('#nav-deliv2');
  await page.waitForTimeout(300);
  console.log('[deliv] PS title:', await page.locator('#screen-deliveries h1').textContent(), '| stock takes listed:', await page.locator('#deliv-stocktakes .admin-row').count());
  await page.close();

  // ---------- 2c. Assistant tab ----------
  page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => errors.push('PAGEERROR2c: ' + e.message));
  page.on('dialog', (d) => d.accept());
  const ad = makeData();
  ad.aiActions = [{ type: 'open_order', order_id: 'ord-ai' }];
  ad.orders = [{ id: 'ord-ai', business_id: BIZ, supplier_id: 'sup-2', warehouse_id: WH_A, status: 'draft', notes: null, created_at: new Date().toISOString(), ss_order_items: [{ product_id: PROD, qty: 20, unit_price: 9.1 }] }];
  await mockSupabase(page, ad);
  await seedSession(page);
  await page.goto(file);
  await page.waitForTimeout(1200);
  console.log('\n[ai] assistant tab visible for owner:', await page.locator('#nav-ai').isVisible());
  await page.click('#nav-ai');
  await page.waitForTimeout(300);
  console.log('[ai] screen:', await page.locator('#screen-assistant.active').count(), '| suggestion chips:', await page.locator('.ai-chip').count());
  await page.locator('.ai-chip').first().click();
  await page.waitForTimeout(500);
  const firstCall = ad.calls.find((c) => c[0] === 'ai');
  console.log('[ai] sent:', JSON.stringify(firstCall[1].messages.map((m) => [m.role, m.content])));
  console.log('[ai] bubbles me/bot:', await page.locator('.msg.me').count(), '/', await page.locator('.msg.bot').count(),
    '| markdown table rows:', await page.locator('.msg.bot table tbody tr').count(), '| bullet:', await page.locator('.msg.bot li').count(),
    '| bold:', await page.locator('.msg.bot b').first().textContent());
  console.log('[ai] open-order button:', await page.locator('.msg-tools button', { hasText: 'Open draft order' }).count());
  // second turn sends the full history back
  ad.aiReply = 'ستاسو پلور ښه و — **£120**';
  ad.aiActions = [];
  await page.fill('#ai-input', 'زما پلور څنګه و؟');
  await page.press('#ai-input', 'Enter');
  await page.waitForTimeout(500);
  const second = ad.calls.filter((c) => c[0] === 'ai')[1];
  console.log('[ai] 2nd request history roles:', second[1].messages.map((m) => m.role).join(','),
    '| Pashto bubble dir auto:', await page.locator('.msg.bot').last().getAttribute('dir'));
  // XSS: model text is escaped before markdown
  ad.aiReply = '<img src=x onerror="window.__xss=1"> **ok**';
  await page.fill('#ai-input', 'test');
  await page.click('#ai-send');
  await page.waitForTimeout(500);
  console.log('[ai] html in reply escaped:', await page.evaluate(() => !window.__xss) && (await page.locator('.msg.bot img').count()) === 0);
  // chat survives reload
  await page.reload();
  await page.waitForTimeout(1200);
  await page.click('#nav-ai');
  await page.waitForTimeout(300);
  console.log('[ai] restored after reload, bubbles:', await page.locator('.msg').count());
  // open the draft order the assistant made
  await page.locator('.msg-tools button', { hasText: 'Open draft order' }).click();
  await page.waitForTimeout(500);
  console.log('[ai] opened order screen:', await page.locator('#screen-order.active').count(), '| items:', await page.locator('#order-items .order-row').count());
  await page.click('#order-back');
  await page.click('#nav-ai3');
  await page.waitForTimeout(300);
  // invoice photo
  await page.setInputFiles('#ai-invoice-input', { name: 'inv.png', mimeType: 'image/png',
    buffer: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') });
  await page.waitForTimeout(800);
  const invCall = ad.calls.find((c) => c[0] === 'ai' && c[1].action === 'invoice');
  console.log('[invoice] sent jpeg base64:', !!invCall && invCall[1].media_type === 'image/jpeg' && invCall[1].image.length > 50);
  console.log('[invoice] card rows:', await page.locator('.inv-table tbody tr').count(), '| unmatched flagged:', await page.locator('.inv-table .nomatch').count(),
    '| supplier preselected:', await page.locator('.inv-sup').inputValue());
  await page.click('.inv-card [data-act="prices"]');
  await page.waitForTimeout(400);
  const pw = ad.calls.find((c) => c[0] === 'pricesPOST');
  console.log('[invoice] supplier price saved (unit cost ex VAT):', pw && JSON.stringify(pw[1].map((r) => [r.supplier_id, r.price])));
  await page.click('.inv-card [data-act="shelf"]');
  await page.waitForTimeout(400);
  const sw = ad.calls.find((c) => c[0] === 'stockPOST');
  console.log('[invoice] shelf price upsert:', sw && JSON.stringify(sw[1].map((r) => [r.warehouse_id === WH_A, r.price, 'stock' in r])));
  await page.click('.inv-card [data-act="receive"]');
  await page.waitForTimeout(600);
  const recvOrder = ad.calls.filter((c) => c[0] === 'order+').pop();
  const recvItems = ad.calls.filter((c) => c[0] === 'itemsPOST').pop();
  console.log('[invoice] receive: order supplier', recvOrder && recvOrder[1].supplier_id, '| qty', recvItems && recvItems[1][0].qty, '| RPC:', ad.calls.some((c) => c[0] === 'receive'));
  console.log('[invoice] buttons done:', await page.locator('.inv-card button[disabled]').count());
  // not configured -> friendly message
  ad.aiMode = 'off';
  await page.fill('#ai-input', 'hello');
  await page.click('#ai-send');
  await page.waitForTimeout(500);
  console.log('[ai] not-configured message:', await page.locator('.msg.err').last().textContent());
  await page.screenshot({ path: 'shot2-assistant.png', fullPage: false });
  await page.close();

  // ---------- 2e. Barcode autofill (open product databases) + competitor prices ----------
  page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => errors.push('PAGEERROR2e: ' + e.message));
  const cd = makeData();
  await page.route('**/world.open*facts.org/**', (route) => {
    const u = route.request().url();
    if (u.includes('openfoodfacts') && u.includes('/5449000000996.json')) {
      return route.fulfill({ status: 200, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: JSON.stringify({ status: 1, product: {
        product_name: 'Coca-Cola Original', brands: 'COCA-COLA SERVICES SA/NV', quantity: '330 ml',
        image_front_url: 'https://images.openfoodfacts.org/images/products/544/900/000/0996/front_en.1129.400.jpg' } }) });
    }
    return route.fulfill({ status: 404, contentType: 'application/json', headers: { 'Access-Control-Allow-Origin': '*' }, body: '{"status":0}' });
  });
  await page.route('**/images.openfoodfacts.org/**', (route) => route.fulfill({ status: 200, contentType: 'image/png',
    body: Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==', 'base64') }));
  await mockSupabase(page, cd);
  await seedSession(page);
  await page.goto(file);
  await page.waitForTimeout(1200);
  await page.click('#nav-admin');
  await page.click('#admin-add');
  await page.fill('#form-barcode', '5449000000996');
  await page.locator('#form-barcode').dispatchEvent('change');
  await page.waitForTimeout(500);
  console.log('\n[autofill] name:', await page.inputValue('#form-name'), '| photo shown:', await page.locator('#photo-preview').isVisible(),
    '| credit shown:', await page.locator('#form-photo-credit').isVisible());
  for (const w of await page.locator('#form-wh-list .price-in').all()) await w.fill('1.20');
  await page.click('#form-save');
  await page.waitForTimeout(500);
  const ins = cd.calls.find((c) => c[0] === 'productPOST');
  console.log('[autofill] saved photo_url is open-db link:', !!ins && /images\.openfoodfacts\.org/.test(ins[1].photo_url));
  // unknown barcode: no autofill, nothing breaks
  await page.click('#admin-add');
  await page.fill('#form-barcode', '1234567890128');
  await page.locator('#form-barcode').dispatchEvent('change');
  await page.waitForTimeout(400);
  console.log('[autofill] unknown barcode leaves name empty:', (await page.inputValue('#form-name')) === '', '| note hidden:', !(await page.locator('#form-autofill').isVisible()));
  // competitor prices on the product screen
  await page.click('#form-back');
  await page.click('#nav-home2');
  await page.locator('.prod-card').first().click();
  await page.waitForTimeout(400);
  console.log('[compete] section:', await page.locator('#comp-wrap .section-label').textContent(), '| button:', await page.locator('#comp-check').textContent());
  await page.click('#comp-check');
  await page.waitForTimeout(500);
  console.log('[compete] rows:', await page.locator('#comp-wrap .comp-row').count(),
    '| first:', (await page.locator('#comp-wrap .comp-row').first().textContent()).replace(/\s+/g, ' ').trim());
  console.log('[compete] compare line:', await page.locator('.comp-compare').textContent(), '| not found:', await page.locator('#comp-wrap .empty-mini').first().textContent());
  console.log('[compete] function got product:', cd.calls.find((c) => c[0] === 'pricecheck')?.[1].product_id === PROD);
  await page.screenshot({ path: 'shot2-compete.png', fullPage: true });
  await page.close();

  // ---------- 2d. Server not migrated yet: new tabs hide themselves ----------
  page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => errors.push('PAGEERROR2d: ' + e.message));
  const nd = makeData();
  nd.noDelivTables = true;
  await mockSupabase(page, nd);
  await seedSession(page);
  await page.goto(file);
  await page.waitForTimeout(1500);
  console.log('\n[premigration] home ok:', await page.locator('#screen-home.active').count(),
    '| deliveries tab hidden:', !(await page.locator('#nav-deliv').isVisible()),
    '| assistant tab hidden:', !(await page.locator('#nav-ai').isVisible()),
    '| manage still visible:', await page.locator('#nav-admin').isVisible());
  await page.close();

  // ---------- 3. Worker role: read-only ----------
  page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => errors.push('PAGEERROR3: ' + e.message));
  await mockSupabase(page, makeData({ role: 'worker' }));
  await seedSession(page);
  await page.goto(file);
  await page.waitForTimeout(1200);
  console.log('\n[worker] home visible:', await page.locator('#screen-home.active').count());
  console.log('[worker] manage tab hidden:', !(await page.locator('#nav-admin').isVisible()));
  console.log('[worker] deliveries tab hidden:', !(await page.locator('#nav-deliv').isVisible()));
  console.log('[worker] assistant tab hidden:', !(await page.locator('#nav-ai').isVisible()));
  await page.locator('.prod-card').first().click();
  await page.waitForTimeout(300);
  console.log('[worker] edit btn hidden:', !(await page.locator('#detail-edit').isVisible()));
  await page.close();

  // ---------- 4. Expired trial → subscribe screen ----------
  page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.on('pageerror', (e) => errors.push('PAGEERROR4: ' + e.message));
  await mockSupabase(page, makeData({ trialDaysLeft: -1 }));
  await seedSession(page);
  await page.goto(file);
  await page.waitForTimeout(1200);
  console.log('\n[expired] subscribe screen:', await page.locator('#screen-subscribe.active').count());
  console.log('[expired] note shown:', (await page.locator('#sub-note').textContent()).slice(0, 40) + '…');
  await page.screenshot({ path: 'shot2-subscribe.png' });
  await page.close();

  // ---------- 5. Landing screenshot (desktop) ----------
  page = await browser.newPage({ viewport: { width: 1200, height: 900 } });
  await mockSupabase(page, makeData());
  await page.goto(file);
  await page.waitForTimeout(700);
  await page.screenshot({ path: 'shot2-landing.png' });
  await page.close();

  console.log('\nJS errors:', errors.length ? errors : 'none');
  await browser.close();
})().catch((e) => { console.error('TEST CRASH:', e.message); process.exit(1); });
