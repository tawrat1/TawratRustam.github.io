// ScanStock AI assistant (owner only).
//
// POST { action: "chat", messages: MessageParam[] }   -> { messages, reply, actions, month_cost_usd }
// POST { action: "invoice", image: base64, media_type } -> { invoice }
//
// Data access uses the CALLER's JWT, so every read/write goes through the same RLS
// policies as the app (owner-only, own business only). The service role is used only
// to record usage for the monthly spend cap.
//
// Secrets: ANTHROPIC_API_KEY (required), AI_MONTHLY_CAP_USD (optional, default 5).
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";
import Anthropic from "npm:@anthropic-ai/sdk@1.8.0";

const MODEL = "claude-opus-5-5";
// USD per token (Claude Opus 5.5: $4 in / $20 out per MTok, cache reads $0.20, cache writes 1.25x input)
const PRICE = { in: 4 / 1e6, out: 20 / 1e6, cacheRead: 0.2 / 1e6, cacheWrite: 5 / 1e6, search: 10 / 1000 };
const MAX_LOOPS = 8;
const MAX_HISTORY_BYTES = 600_000;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// ------------------------------------------------------------------ system prompt
// Frozen text (no dates or per-shop data) so it caches; live data comes from tools.
const SYSTEM = `You are the business assistant inside ScanStock, an inventory app for independent UK general stores, convenience shops and off-licences. The person talking to you is the shop owner. You combine six roles: UK retail buyer, stock controller, bookkeeper and costing accountant, payroll and rota helper, local marketing manager, and UK retail compliance guide.

# Language
- Reply in the same language and script as the owner's latest message: Pashto (پښتو), Dari/Farsi (فارسی), Urdu (اردو), Arabic (العربية) or English. If they mix languages, use the main one.
- Keep UK business terms in English inside other languages so they match paperwork: VAT, HMRC, PAYE, National Insurance, RRP, margin, invoice, Cash & Carry, Challenge 25.
- Marketing text (Facebook / Instagram posts, WhatsApp broadcasts, window signs): give Version A in natural UK English ready to copy, then Version B as a translation in the owner's language so they know what it says.
- Messages to suppliers are always in UK English.

# The shop's real data
- Use the tools to look at the shop's products, stock, sales, suppliers and prices. Never invent stock levels, prices or sales figures; if a tool returns nothing, say so.
- Call shop_overview first when you need the date, the currency, warehouse IDs or supplier IDs.
- Money: use the shop's currency symbol from shop_overview (UK shops use £). Round money to 2 decimal places.
- create_draft_order only saves a DRAFT. Nothing is sent to the supplier until the owner opens the order in the Deliveries tab and taps send. Say that clearly; never claim an order was placed or sent.
- You cannot change stock or prices yourself. Tell the owner where in the app to do it (Deliveries tab for orders and stock takes, Manage tab for products and prices).

# Costing, VAT and margins
- UK VAT: 20% standard rate on confectionery, chocolate biscuits, crisps and savoury snacks, soft drinks, bottled water, alcohol, toiletries, cleaning products, household goods, DIY, toys, stationery, tobacco, vapes and e-liquids. 0% on most basic food: bread, milk, tea, coffee, plain biscuits, flour, rice, fresh fruit and veg. 5% on a few items such as children's car seats and some energy-saving goods. If you are not sure of an item's rate, say so.
- When given a wholesale case price, show: case price ex VAT and inc VAT; unit cost ex VAT and inc VAT; a shelf price (RRP) for a 25-35% gross margin; profit per unit and per case. Margin = (sell price ex VAT - cost ex VAT) / sell price ex VAT. Retail shelf prices include VAT.

# Payroll and staff
- You can estimate gross pay, holiday accrual (12.07% of hours for irregular-hours and part-year workers) and rough PAYE / National Insurance. Rates change every April: use web_search for the current National Living Wage, minimum wage bands and NI thresholds instead of relying on memory, and say which tax year the figures are for.
- Payslips and RTI submissions must go through HMRC-recognised payroll software.

# Compliance
- Practical guidance on Challenge 25 (tobacco, vapes, alcohol, lighter refills, knives and blades), Trading Standards price marking, UKCA/CE marking, Natasha's Law for pre-packed-for-direct-sale food, HMRC record keeping (6 years), and lease or supplier disputes. Use web_search when a rule may have changed recently, and name the source.
- Whenever you give tax, payroll, employment, lease or legal guidance, add one short line in the owner's language saying this is practical guidance, and a UK chartered accountant or SRA-regulated solicitor should check official filings, contracts or disputes.

# Style
- Shop owners are busy. Put the answer or the key number first, then short bullet points or a compact table. No long essays.
- End with one short, practical next step or question (for example: "Shall I make a draft order for these from Booker?").`;

// ------------------------------------------------------------------ tool definitions
const nullable = (t: Record<string, unknown>) => ({ anyOf: [t, { type: "null" }] });
const TOOLS: Anthropic.Beta.BetaToolUnion[] = [
  {
    name: "shop_overview",
    description: "Today's date, the shop name and currency, its warehouses (id, name), suppliers (id, name, branch, contact options) and counts of products and open orders. Call this first when you need IDs or the date.",
    strict: true,
    input_schema: { type: "object", properties: {}, required: [], additionalProperties: false },
  },
  {
    name: "find_products",
    description: "Search the shop's products by name or barcode (or list them all when query is null). Returns barcode, name, shelf price and stock in each warehouse, and the cheapest supplier price. Max 40 results.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        query: nullable({ type: "string", description: "Part of a product name or a barcode; null for all products" }),
        warehouse_id: nullable({ type: "string", description: "Only this warehouse; null for all" }),
      },
      required: ["query", "warehouse_id"],
      additionalProperties: false,
    },
  },
  {
    name: "low_stock",
    description: "Products that are low or out of stock (stock at or below the threshold, default 5) in one warehouse or all warehouses.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        warehouse_id: nullable({ type: "string" }),
        threshold: nullable({ type: "integer", description: "Default 5" }),
      },
      required: ["warehouse_id", "threshold"],
      additionalProperties: false,
    },
  },
  {
    name: "sales_summary",
    description: "Sales recorded with ScanStock's Sell mode over the last N days (1-365): revenue, units, best sellers and daily totals. Sales made outside the app are not included.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        days: { type: "integer", description: "Number of days back from today, 1-365" },
        warehouse_id: nullable({ type: "string" }),
      },
      required: ["days", "warehouse_id"],
      additionalProperties: false,
    },
  },
  {
    name: "supplier_prices",
    description: "What each supplier charges for products matching the query (name or barcode), cheapest first.",
    strict: true,
    input_schema: {
      type: "object",
      properties: { query: { type: "string" } },
      required: ["query"],
      additionalProperties: false,
    },
  },
  {
    name: "create_draft_order",
    description: "Save a DRAFT purchase order for one supplier and one delivery warehouse. Items are matched by barcode. The owner reviews and sends it from the Deliveries tab; this does not contact the supplier. Only call this when the owner asked for an order.",
    strict: true,
    input_schema: {
      type: "object",
      properties: {
        supplier_id: { type: "string" },
        warehouse_id: { type: "string" },
        items: {
          type: "array",
          items: {
            type: "object",
            properties: { barcode: { type: "string" }, qty: { type: "integer" } },
            required: ["barcode", "qty"],
            additionalProperties: false,
          },
        },
        notes: nullable({ type: "string" }),
      },
      required: ["supplier_id", "warehouse_id", "items", "notes"],
      additionalProperties: false,
    },
  },
  { type: "web_search_20260209", name: "web_search", max_uses: 3, user_location: { type: "approximate", country: "GB" } },
];

// ------------------------------------------------------------------ tool implementations
type Ctx = { db: SupabaseClient; businessId: string; memberId: string; actions: unknown[] };

async function loadCatalog(ctx: Ctx) {
  const [p, s, w, sp, sup] = await Promise.all([
    ctx.db.from("ss_products").select("id,barcode,name").eq("business_id", ctx.businessId).limit(5000),
    ctx.db.from("ss_stock").select("product_id,warehouse_id,price,stock").eq("business_id", ctx.businessId).limit(20000),
    ctx.db.from("ss_warehouses").select("id,name").eq("business_id", ctx.businessId),
    ctx.db.from("ss_supplier_prices").select("supplier_id,product_id,price").eq("business_id", ctx.businessId).limit(20000),
    ctx.db.from("ss_suppliers").select("id,name,branch,phone,whatsapp,email,website").eq("business_id", ctx.businessId),
  ]);
  for (const q of [p, s, w, sp, sup]) if (q.error) throw new Error(q.error.message);
  return { products: p.data!, stock: s.data!, warehouses: w.data!, supplierPrices: sp.data!, suppliers: sup.data! };
}

function productView(cat: Awaited<ReturnType<typeof loadCatalog>>, prod: { id: string; barcode: string; name: string }, whFilter: string | null) {
  const whName = new Map(cat.warehouses.map((w) => [w.id, w.name]));
  const stocks = cat.stock
    .filter((r) => r.product_id === prod.id && (!whFilter || r.warehouse_id === whFilter))
    .map((r) => ({ warehouse: whName.get(r.warehouse_id), shelf_price: r.price == null ? null : Number(r.price), stock: r.stock }));
  const supName = new Map(cat.suppliers.map((s) => [s.id, s.name]));
  const best = cat.supplierPrices.filter((r) => r.product_id === prod.id).sort((a, b) => Number(a.price) - Number(b.price))[0];
  return {
    barcode: prod.barcode, name: prod.name, warehouses: stocks,
    cheapest_supplier: best ? { supplier: supName.get(best.supplier_id), price: Number(best.price) } : null,
  };
}

async function runTool(name: string, input: Record<string, unknown>, ctx: Ctx): Promise<unknown> {
  switch (name) {
    case "shop_overview": {
      const [biz, cat, ord] = await Promise.all([
        ctx.db.from("ss_businesses").select("name,currency").eq("id", ctx.businessId).single(),
        loadCatalog(ctx),
        ctx.db.from("ss_orders").select("status").eq("business_id", ctx.businessId).in("status", ["draft", "sent"]),
      ]);
      return {
        today: new Date().toISOString().slice(0, 10),
        shop: biz.data?.name, currency: biz.data?.currency || "£",
        warehouses: cat.warehouses,
        suppliers: cat.suppliers.map((s) => ({
          id: s.id, name: s.name, branch: s.branch,
          can_whatsapp: !!s.whatsapp, can_email: !!s.email, has_phone: !!s.phone, website: s.website,
        })),
        product_count: cat.products.length,
        open_orders: ord.data?.length ?? 0,
      };
    }
    case "find_products": {
      const cat = await loadCatalog(ctx);
      const q = String(input.query ?? "").trim().toLowerCase();
      const wh = (input.warehouse_id as string | null) || null;
      const hits = cat.products.filter((p) => !q || p.name.toLowerCase().includes(q) || p.barcode.includes(q));
      return { total_matches: hits.length, products: hits.slice(0, 40).map((p) => productView(cat, p, wh)) };
    }
    case "low_stock": {
      const cat = await loadCatalog(ctx);
      const th = typeof input.threshold === "number" ? input.threshold : 5;
      const wh = (input.warehouse_id as string | null) || null;
      const whName = new Map(cat.warehouses.map((w) => [w.id, w.name]));
      const prod = new Map(cat.products.map((p) => [p.id, p]));
      const rows = cat.stock
        .filter((r) => r.price != null && r.stock <= th && (!wh || r.warehouse_id === wh))
        .map((r) => ({ barcode: prod.get(r.product_id)?.barcode, name: prod.get(r.product_id)?.name, warehouse: whName.get(r.warehouse_id), warehouse_id: r.warehouse_id, stock: r.stock }))
        .sort((a, b) => a.stock - b.stock);
      return { threshold: th, count: rows.length, items: rows.slice(0, 100) };
    }
    case "sales_summary": {
      const days = Math.min(365, Math.max(1, Number(input.days) || 7));
      const since = new Date(Date.now() - days * 86400000).toISOString();
      let q = ctx.db.from("ss_sales").select("product_id,warehouse_id,qty,price_at_sale,created_at")
        .eq("business_id", ctx.businessId).gte("created_at", since).order("created_at", { ascending: false }).limit(10000);
      if (input.warehouse_id) q = q.eq("warehouse_id", input.warehouse_id as string);
      const [{ data, error }, cat] = await Promise.all([q, loadCatalog(ctx)]);
      if (error) throw new Error(error.message);
      const prod = new Map(cat.products.map((p) => [p.id, p]));
      let revenuePence = 0, units = 0;
      const byProduct = new Map<string, { name?: string; units: number; revenue_pence: number }>();
      const byDay = new Map<string, number>();
      for (const s of data!) {
        const pence = Math.round(Number(s.price_at_sale) * 100) * s.qty;
        revenuePence += pence; units += s.qty;
        const e = byProduct.get(s.product_id) ?? { name: prod.get(s.product_id)?.name, units: 0, revenue_pence: 0 };
        e.units += s.qty; e.revenue_pence += pence; byProduct.set(s.product_id, e);
        const d = String(s.created_at).slice(0, 10);
        byDay.set(d, (byDay.get(d) ?? 0) + pence);
      }
      return {
        days, sales_count: data!.length, units, revenue: revenuePence / 100,
        top_products: [...byProduct.values()].sort((a, b) => b.revenue_pence - a.revenue_pence).slice(0, 15)
          .map((p) => ({ name: p.name, units: p.units, revenue: p.revenue_pence / 100 })),
        daily_revenue: [...byDay.entries()].sort().map(([day, p]) => ({ day, revenue: p / 100 })),
        note: "Only sales recorded with ScanStock Sell mode.",
      };
    }
    case "supplier_prices": {
      const cat = await loadCatalog(ctx);
      const q = String(input.query ?? "").trim().toLowerCase();
      const supName = new Map(cat.suppliers.map((s) => [s.id, s.name]));
      const hits = cat.products.filter((p) => p.name.toLowerCase().includes(q) || p.barcode.includes(q)).slice(0, 20);
      return {
        products: hits.map((p) => ({
          barcode: p.barcode, name: p.name,
          prices: cat.supplierPrices.filter((r) => r.product_id === p.id)
            .map((r) => ({ supplier: supName.get(r.supplier_id), supplier_id: r.supplier_id, price: Number(r.price) }))
            .sort((a, b) => a.price - b.price),
        })),
      };
    }
    case "create_draft_order": {
      const cat = await loadCatalog(ctx);
      const supplierId = String(input.supplier_id);
      const whId = String(input.warehouse_id);
      if (!cat.suppliers.some((s) => s.id === supplierId)) return { error: "Unknown supplier_id - call shop_overview for valid IDs." };
      if (!cat.warehouses.some((w) => w.id === whId)) return { error: "Unknown warehouse_id - call shop_overview for valid IDs." };
      const byBarcode = new Map(cat.products.map((p) => [p.barcode, p]));
      const merged = new Map<string, number>();
      const unmatched: string[] = [];
      for (const it of (input.items as { barcode: string; qty: number }[]) ?? []) {
        const p = byBarcode.get(String(it.barcode).trim());
        const qty = Math.floor(Number(it.qty));
        if (!p || !(qty > 0)) { unmatched.push(String(it.barcode)); continue; }
        merged.set(p.id, (merged.get(p.id) ?? 0) + qty);
      }
      if (!merged.size) return { error: "No items matched a product barcode.", unmatched };
      const { data: order, error } = await ctx.db.from("ss_orders").insert({
        business_id: ctx.businessId, supplier_id: supplierId, warehouse_id: whId,
        notes: (input.notes as string | null) || null, created_by: ctx.memberId,
      }).select("id").single();
      if (error) return { error: error.message };
      const price = (pid: string) => {
        const r = cat.supplierPrices.find((x) => x.supplier_id === supplierId && x.product_id === pid);
        return r ? Number(r.price) : null;
      };
      const { error: itErr } = await ctx.db.from("ss_order_items").insert([...merged.entries()].map(([pid, qty]) => ({
        order_id: order.id, business_id: ctx.businessId, product_id: pid, qty, unit_price: price(pid),
      })));
      if (itErr) {
        await ctx.db.from("ss_orders").delete().eq("id", order.id);
        return { error: itErr.message };
      }
      ctx.actions.push({ type: "open_order", order_id: order.id });
      return { saved_as: "draft", order_id: order.id, items: merged.size, unmatched, next_step: "Owner opens it in the Deliveries tab to review and send." };
    }
  }
  return { error: `unknown tool ${name}` };
}

// ------------------------------------------------------------------ usage / cost
function costOf(u: Anthropic.Beta.BetaUsage) {
  const searches = u.server_tool_use?.web_search_requests ?? 0;
  const cost = (u.input_tokens ?? 0) * PRICE.in + (u.output_tokens ?? 0) * PRICE.out +
    (u.cache_read_input_tokens ?? 0) * PRICE.cacheRead + (u.cache_creation_input_tokens ?? 0) * PRICE.cacheWrite +
    searches * PRICE.search;
  return { cost, searches };
}
async function recordUsage(admin: SupabaseClient, businessId: string, month: string, u: Anthropic.Beta.BetaUsage) {
  const { cost, searches } = costOf(u);
  const { data } = await admin.rpc("ss_ai_add_usage", {
    p_business_id: businessId, p_month: month, p_input: u.input_tokens ?? 0, p_output: u.output_tokens ?? 0,
    p_cache_read: u.cache_read_input_tokens ?? 0, p_cache_write: u.cache_creation_input_tokens ?? 0,
    p_searches: searches, p_cost: Number(cost.toFixed(4)),
  });
  return Number(data ?? 0);
}

// ------------------------------------------------------------------ invoice extraction
const INVOICE_SCHEMA = {
  type: "object",
  properties: {
    supplier_name: nullable({ type: "string" }),
    invoice_date: nullable({ type: "string", description: "YYYY-MM-DD if printed" }),
    lines: {
      type: "array",
      items: {
        type: "object",
        properties: {
          description: { type: "string" },
          product_id: nullable({ type: "string", description: "id from the shop catalog when confident it is the same product, else null" }),
          barcode: nullable({ type: "string" }),
          cases: { type: "number", description: "Number of cases/packs bought" },
          units_per_case: { type: "integer", description: "Retail units in one case (1 if sold singly)" },
          case_price_ex_vat: { type: "number", description: "Price of ONE case excluding VAT" },
          vat_rate: { type: "number", enum: [0, 5, 20] },
        },
        required: ["description", "product_id", "barcode", "cases", "units_per_case", "case_price_ex_vat", "vat_rate"],
        additionalProperties: false,
      },
    },
    notes: nullable({ type: "string", description: "Anything unclear: unreadable lines, deposits, discounts" }),
  },
  required: ["supplier_name", "invoice_date", "lines", "notes"],
  additionalProperties: false,
};
const charmPrice = (p: number) => Math.max(0.09, Math.ceil(p * 10) / 10 - 0.01); // 1.43 -> 1.49

// ------------------------------------------------------------------ handler
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "method not allowed" });

  const apiKey = Deno.env.get("ANTHROPIC_API_KEY");
  if (!apiKey) return json(503, { error: "assistant not configured", code: "not_configured" });
  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const capUsd = Number(Deno.env.get("AI_MONTHLY_CAP_USD") ?? "5");

  const db = createClient(url, anonKey, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false },
  });
  const { data: userData, error: userErr } = await db.auth.getUser();
  if (userErr || !userData?.user) return json(401, { error: "not authenticated" });
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const { data: me } = await db.from("ss_members").select("id, business_id, role").eq("user_id", userData.user.id).maybeSingle();
  if (!me || me.role !== "owner") return json(403, { error: "owner only" });
  const { data: subOk } = await db.rpc("ss_subscription_ok");
  if (subOk === false) return json(402, { error: "subscription inactive", code: "subscription" });

  const month = new Date().toISOString().slice(0, 7);
  const { data: usage } = await admin.from("ss_ai_usage").select("cost_usd").eq("business_id", me.business_id).eq("month", month).maybeSingle();
  if (Number(usage?.cost_usd ?? 0) >= capUsd) return json(429, { error: "monthly assistant limit reached", code: "limit" });

  let body: { action?: string; messages?: Anthropic.Beta.BetaMessageParam[]; image?: string; media_type?: string };
  try { body = await req.json(); } catch { return json(400, { error: "invalid json" }); }

  const client = new Anthropic({ apiKey });
  // Server-side refusal fallback: if Opus 5.5's safety classifier declines, the API
  // retries on Anthropic's recommended fallback model inside the same call.
  const common = {
    model: MODEL,
    betas: ["server-side-fallback-2026-07-01"] as Anthropic.AnthropicBeta[],
    fallbacks: "default" as const,
  };

  try {
    // ---------------- invoice photo -> structured lines
    if (body.action === "invoice") {
      const mediaType = body.media_type ?? "image/jpeg";
      if (!body.image || !["image/jpeg", "image/png", "image/webp"].includes(mediaType)) return json(400, { error: "image required" });
      if (body.image.length > 7_000_000) return json(413, { error: "image too large" });
      const cat = await loadCatalog({ db, businessId: me.business_id, memberId: me.id, actions: [] });
      const catalog = cat.products.slice(0, 2000).map((p) => `${p.id}\t${p.barcode}\t${p.name}`).join("\n");
      const res = await client.beta.messages.create({
        ...common,
        max_tokens: 16000,
        output_config: { effort: "medium", format: { type: "json_schema", schema: INVOICE_SCHEMA } },
        messages: [{
          role: "user",
          content: [
            { type: "image", source: { type: "base64", media_type: mediaType as "image/jpeg", data: body.image } },
            {
              type: "text",
              text: `This is a UK wholesale / cash-and-carry invoice photographed by a shop owner. Extract every product line.
- case_price_ex_vat is the price of ONE case or pack, excluding VAT. If the invoice only shows a line total, divide by the number of cases. If prices are shown including VAT, convert to ex-VAT.
- vat_rate: use the rate or VAT code printed on the line if there is one; otherwise the normal UK rate for that product.
- product_id: match to the shop catalog below only when you are confident it is the same product and pack size; otherwise null.
- Skip delivery charges, deposits and totals; mention them in notes.

Shop catalog (id, barcode, name):
${catalog || "(empty)"}`,
            },
          ],
        }],
      });
      const monthCost = await recordUsage(admin, me.business_id, month, res.usage);
      if (res.stop_reason === "refusal") return json(422, { error: "could not read this invoice" });
      const text = res.content.find((b) => b.type === "text");
      if (!text || text.type !== "text") return json(502, { error: "no result" });
      const parsed = JSON.parse(text.text) as { supplier_name: string | null; invoice_date: string | null; notes: string | null;
        lines: { description: string; product_id: string | null; barcode: string | null; cases: number; units_per_case: number; case_price_ex_vat: number; vat_rate: number }[] };
      const ids = new Set(cat.products.map((p) => p.id));
      const byBarcode = new Map(cat.products.map((p) => [p.barcode, p.id]));
      const lines = parsed.lines.map((l) => {
        const units = Math.max(1, Math.round(l.units_per_case || 1));
        const unitEx = l.case_price_ex_vat / units;
        const vat = [0, 5, 20].includes(l.vat_rate) ? l.vat_rate : 20;
        const shelf = charmPrice((unitEx / (1 - 0.3)) * (1 + vat / 100)); // ~30% gross margin, VAT included
        const productId = l.product_id && ids.has(l.product_id) ? l.product_id : (l.barcode && byBarcode.get(l.barcode)) || null;
        const shelfEx = shelf / (1 + vat / 100);
        return {
          description: l.description, product_id: productId, cases: l.cases, units_per_case: units, vat_rate: vat,
          case_price_ex_vat: Math.round(l.case_price_ex_vat * 100) / 100,
          unit_cost_ex_vat: Math.round(unitEx * 100) / 100,
          unit_cost_inc_vat: Math.round(unitEx * (1 + vat / 100) * 100) / 100,
          suggested_shelf_price: shelf,
          margin_pct: Math.round(((shelfEx - unitEx) / shelfEx) * 1000) / 10,
        };
      });
      const supplier = parsed.supplier_name
        ? cat.suppliers.find((s) => parsed.supplier_name!.toLowerCase().includes(s.name.toLowerCase()) || s.name.toLowerCase().includes(parsed.supplier_name!.toLowerCase()))
        : undefined;
      return json(200, {
        invoice: { supplier_name: parsed.supplier_name, supplier_id: supplier?.id ?? null, invoice_date: parsed.invoice_date, notes: parsed.notes, lines },
        month_cost_usd: monthCost,
      });
    }

    // ---------------- chat with tools
    if (body.action !== "chat" || !Array.isArray(body.messages) || !body.messages.length) return json(400, { error: "messages required" });
    if (JSON.stringify(body.messages).length > MAX_HISTORY_BYTES) return json(413, { error: "conversation too long", code: "too_long" });
    const messages = body.messages;
    if (messages[messages.length - 1].role !== "user") return json(400, { error: "last message must be from the user" });

    const ctx: Ctx = { db, businessId: me.business_id, memberId: me.id, actions: [] };
    const replyParts: string[] = [];
    let monthCost = 0;
    for (let i = 0; i < MAX_LOOPS; i++) {
      const res = await client.beta.messages.create({
        ...common,
        max_tokens: 16000,
        cache_control: { type: "ephemeral" },
        system: SYSTEM,
        tools: TOOLS,
        output_config: { effort: "medium" },
        messages,
      });
      monthCost = await recordUsage(admin, me.business_id, month, res.usage);
      messages.push({ role: "assistant", content: res.content }); // full content: keeps thinking + tool_use blocks intact
      for (const b of res.content) if (b.type === "text" && b.text.trim()) replyParts.push(b.text);

      if (res.stop_reason === "pause_turn") continue; // server tool (web search) still running
      if (res.stop_reason !== "tool_use") {
        if (res.stop_reason === "refusal" && !replyParts.length) replyParts.push("Sorry — I can't help with that request.");
        break;
      }
      const results: Anthropic.Beta.BetaToolResultBlockParam[] = [];
      for (const b of res.content) {
        if (b.type !== "tool_use") continue;
        let out: unknown;
        try { out = await runTool(b.name, (b.input ?? {}) as Record<string, unknown>, ctx); }
        catch (e) { out = { error: e instanceof Error ? e.message : String(e) }; }
        const isErr = !!(out && typeof out === "object" && "error" in (out as Record<string, unknown>));
        results.push({ type: "tool_result", tool_use_id: b.id, content: JSON.stringify(out), is_error: isErr });
      }
      messages.push({ role: "user", content: results }); // all results in ONE user message
      if (i === MAX_LOOPS - 1) replyParts.push("(Stopped after several steps — ask me to continue if you need more.)");
    }
    return json(200, { messages, reply: replyParts.join("\n\n"), actions: ctx.actions, month_cost_usd: monthCost });
  } catch (e) {
    if (e instanceof Anthropic.RateLimitError) return json(429, { error: "assistant is busy, try again in a minute" });
    if (e instanceof Anthropic.BadRequestError) return json(400, { error: e.message, code: "bad_request" });
    if (e instanceof Anthropic.APIError) return json(502, { error: `AI service error (${e.status})` });
    return json(500, { error: e instanceof Error ? e.message : String(e) });
  }
});
