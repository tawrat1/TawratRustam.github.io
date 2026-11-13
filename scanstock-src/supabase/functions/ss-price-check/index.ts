// ScanStock competitor price check (owner only).
//
// POST { product_id, force? } -> { results: [{retailer, name, price, url, title, match, checked_at}], partial? }
//
// How it stays polite:
//  - only retailers in core.ts RETAILERS (robots.txt allows product pages, public sitemap, JSON-LD price)
//  - every URL is checked against that site's robots.txt before fetching
//  - at least 1.5s between requests to the same site (or its Crawl-delay, up to 10s)
//  - product lists come from the sitemaps, refreshed at most weekly and shared by all shops
//  - a check fetches at most 2 product pages per retailer, results are cached 3 days
//  - each business is limited to PRICE_CHECKS_PER_DAY checks (default 40)
import "jsr:@supabase/functions-js/edge-runtime.d.ts";
import { createClient, type SupabaseClient } from "jsr:@supabase/supabase-js@2";
import {
  RETAILERS, USER_AGENT, parseRobots, robotsAllows, sitemapLocs, isSitemapIndex, titleFromUrl,
  jsonLdProducts, nameScore, NAME_MATCH_MIN, normBarcode, type Retailer, type RobotRules,
} from "./core.ts";

const CACHE_DAYS = 3;
const INDEX_DAYS = 7;
const TIME_BUDGET_MS = 100_000; // stay well inside the edge function wall-clock limit
const MAX_SITEMAP_FILES = 40;

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });

// ------------------------------------------------------------------ polite fetching
const robotsCache = new Map<string, RobotRules>();
const lastHit = new Map<string, number>();

async function politeFetch(url: string, deadline: number): Promise<string | null> {
  const u = new URL(url);
  const rules = await robotsFor(u.origin, deadline);
  if (!robotsAllows(rules, url)) return null;
  const gap = Math.min(10_000, Math.max(1500, (rules.crawlDelay ?? 0) * 1000));
  const wait = (lastHit.get(u.host) ?? 0) + gap - Date.now();
  if (wait > 0) {
    if (Date.now() + wait > deadline) return null;
    await new Promise((r) => setTimeout(r, wait));
  }
  lastHit.set(u.host, Date.now());
  try {
    const res = await fetch(url, {
      headers: { "User-Agent": USER_AGENT, Accept: "text/html,application/xml;q=0.9" },
      signal: AbortSignal.timeout(15_000),
    });
    if (!res.ok) return null;
    return await res.text();
  } catch {
    return null;
  }
}
async function robotsFor(origin: string, deadline: number): Promise<RobotRules> {
  const hit = robotsCache.get(origin);
  if (hit) return hit;
  let rules: RobotRules = { allow: [], disallow: [], crawlDelay: null };
  try {
    lastHit.set(new URL(origin).host, Date.now());
    const res = await fetch(origin + "/robots.txt", { headers: { "User-Agent": USER_AGENT }, signal: AbortSignal.timeout(10_000) });
    if (res.ok) rules = parseRobots(await res.text());
    else if (res.status === 401 || res.status === 403) rules = { allow: [], disallow: ["/"], crawlDelay: null };
  } catch { /* unreachable: treat as no rules, page fetches will fail anyway */ }
  if (Date.now() > deadline) rules = { allow: [], disallow: ["/"], crawlDelay: null };
  robotsCache.set(origin, rules);
  return rules;
}

// ------------------------------------------------------------------ weekly product index
async function refreshIndex(admin: SupabaseClient, r: Retailer, deadline: number): Promise<boolean> {
  const runStart = new Date().toISOString();
  const queue = [...r.sitemaps];
  const urls = new Set<string>();
  let files = 0;
  while (queue.length && files < MAX_SITEMAP_FILES) {
    if (Date.now() > deadline) return false;
    const xml = await politeFetch(queue.shift()!, deadline);
    files++;
    if (!xml) continue;
    const locs = sitemapLocs(xml);
    if (isSitemapIndex(xml)) queue.push(...locs.filter((l) => r.productSitemap.test(l)));
    else for (const l of locs) if (r.productUrl.test(l)) urls.add(l);
  }
  if (!urls.size) return false; // keep the old index rather than wiping it on a bad fetch
  const rows = [...urls].map((url) => ({ url, retailer: r.id, title: titleFromUrl(url), seen_at: runStart }));
  for (let i = 0; i < rows.length; i += 1000) {
    const { error } = await admin.from("ss_retail_index").upsert(rows.slice(i, i + 1000), { onConflict: "url" });
    if (error) throw new Error(error.message);
  }
  await admin.from("ss_retail_index").delete().eq("retailer", r.id).lt("seen_at", runStart); // products no longer listed
  await admin.from("ss_retail_refresh").upsert({ retailer: r.id, refreshed_at: runStart, url_count: rows.length });
  return true;
}

// ------------------------------------------------------------------ handler
Deno.serve(async (req: Request) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return json(405, { error: "method not allowed" });
  const deadline = Date.now() + TIME_BUDGET_MS;

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const perDay = Number(Deno.env.get("PRICE_CHECKS_PER_DAY") ?? "40");

  const db = createClient(url, anonKey, {
    global: { headers: { Authorization: req.headers.get("Authorization") ?? "" } },
    auth: { persistSession: false },
  });
  const { data: userData, error: userErr } = await db.auth.getUser();
  if (userErr || !userData?.user) return json(401, { error: "not authenticated" });
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const { data: me } = await db.from("ss_members").select("business_id, role").eq("user_id", userData.user.id).maybeSingle();
  if (!me || me.role !== "owner") return json(403, { error: "owner only" });
  const { data: subOk } = await db.rpc("ss_subscription_ok");
  if (subOk === false) return json(402, { error: "subscription inactive", code: "subscription" });

  let body: { product_id?: string; force?: boolean };
  try { body = await req.json(); } catch { return json(400, { error: "invalid json" }); }
  // RLS: only finds the product if it belongs to the caller's business
  const { data: product } = await db.from("ss_products").select("id, name, barcode, business_id").eq("id", body.product_id ?? "").maybeSingle();
  if (!product) return json(404, { error: "product not found" });

  const shape = (rows: Record<string, unknown>[]) => rows
    .map((r) => ({ ...r, name: RETAILERS.find((x) => x.id === r.retailer)?.name ?? r.retailer, price: r.price == null ? null : Number(r.price) }))
    .sort((a, b) => ((a.price as number | null) ?? 1e9) - ((b.price as number | null) ?? 1e9));

  // cached?
  const since = new Date(Date.now() - CACHE_DAYS * 86400000).toISOString();
  const { data: cached } = await admin.from("ss_competitor_prices").select("*").eq("product_id", product.id).gte("checked_at", since);
  if (!body.force && cached && cached.length >= RETAILERS.length) return json(200, { results: shape(cached), cached: true });

  if (!(await admin.rpc("ss_price_check_bump", { p_business_id: me.business_id, p_limit: perDay })).data) {
    return json(429, { error: "daily price check limit reached", code: "limit" });
  }

  // refresh stale retailer indexes (weekly), within the time budget
  let partial = false;
  const { data: refreshed } = await admin.from("ss_retail_refresh").select("retailer, refreshed_at");
  for (const r of RETAILERS) {
    const row = refreshed?.find((x) => x.retailer === r.id);
    if (row && Date.now() - new Date(row.refreshed_at).getTime() < INDEX_DAYS * 86400000) continue;
    if (Date.now() > deadline - 30_000) { partial = true; break; }
    try { await refreshIndex(admin, r, deadline - 30_000); } catch { partial = true; }
  }

  const { data: cands, error: cErr } = await admin.rpc("ss_retail_candidates", { p_query: product.name, p_per_retailer: 3 });
  if (cErr) return json(500, { error: cErr.message });

  const results: Record<string, unknown>[] = [];
  const checkedAt = new Date().toISOString();
  for (const r of RETAILERS) {
    const mine = ((cands ?? []) as { retailer: string; url: string; title: string; sim: number }[])
      .filter((c) => c.retailer === r.id)
      .sort((a, b) => nameScore(product.name, b.title) - nameScore(product.name, a.title));
    let best: { url: string; title: string; price: number; match: "barcode" | "name"; score: number } | null = null;
    let fetches = 0;
    for (const c of mine) {
      if (fetches >= 2 || Date.now() > deadline) { if (Date.now() > deadline) partial = true; break; }
      if (nameScore(product.name, c.title) < 0.35) break; // nothing plausible left
      const html = await politeFetch(c.url, deadline);
      fetches++;
      const p = html ? jsonLdProducts(html).find((x) => x.price != null) : undefined;
      if (!p || p.price == null || (p.currency && p.currency !== "GBP")) continue;
      const title = p.name || c.title;
      if (r.hasBarcode && p.gtin && product.barcode && normBarcode(p.gtin) === normBarcode(product.barcode)) {
        best = { url: c.url, title, price: p.price, match: "barcode", score: 1 };
        break;
      }
      const s = nameScore(product.name, title);
      if (s >= NAME_MATCH_MIN && (!best || s > best.score)) best = { url: c.url, title, price: p.price, match: "name", score: s };
    }
    results.push(best
      ? { product_id: product.id, retailer: r.id, business_id: me.business_id, url: best.url, title: best.title, price: best.price, match: best.match, checked_at: checkedAt }
      : { product_id: product.id, retailer: r.id, business_id: me.business_id, url: null, title: null, price: null, match: "none", checked_at: checkedAt });
  }
  const { error: upErr } = await admin.from("ss_competitor_prices").upsert(results, { onConflict: "product_id,retailer" });
  if (upErr) return json(500, { error: upErr.message });
  return json(200, { results: shape(results), partial });
});
