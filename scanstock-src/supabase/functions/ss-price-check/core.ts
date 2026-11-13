// Pure helpers for ss-price-check (no Deno / npm imports, so they run under Node for tests).

export const USER_AGENT = "ScanStockPriceBot/1.0 (+https://tawrat1.github.io/scanner/; low-rate price comparison)";

export type Retailer = {
  id: string;
  name: string;
  root: string;
  /** sitemap URLs to start from; product sitemaps are found by following index entries */
  sitemaps: string[];
  /** which sitemap index entries hold product URLs */
  productSitemap: RegExp;
  /** which page URLs are product pages */
  productUrl: RegExp;
  /** true when the page's JSON-LD carries the real retail barcode */
  hasBarcode: boolean;
};

// Only retailers whose robots.txt allows product pages, that publish a product sitemap,
// and whose product pages include a price in schema.org JSON-LD (checked 2026-11-13).
export const RETAILERS: Retailer[] = [
  {
    id: "poundland", name: "Poundland", root: "https://www.poundland.co.uk",
    sitemaps: ["https://www.poundland.co.uk/sitemap.xml"],
    productSitemap: /sitemap_products_/i, productUrl: /\/products\/[^/?#]+$/i, hasBarcode: true,
  },
  {
    id: "yorkshire", name: "Yorkshire Trading", root: "https://www.yorkshiretrading.com",
    sitemaps: ["https://www.yorkshiretrading.com/api/sitemap/en-sitemap.xml"],
    productSitemap: /products-sitemap/i, productUrl: /\/products\/[^/?#]+$/i, hasBarcode: true,
  },
  {
    id: "homebargains", name: "Home Bargains", root: "https://home.bargains",
    sitemaps: ["https://home.bargains/sitemap.xml"],
    productSitemap: /product/i, productUrl: /\/product\/[0-9a-f-]{36}\/[^/?#]+$/i, hasBarcode: false,
  },
];

// ------------------------------------------------------------------ robots.txt
export type RobotRules = { allow: string[]; disallow: string[]; crawlDelay: number | null };

/** Rules that apply to us: a group naming our bot, else the "*" group. */
export function parseRobots(txt: string, botName = "ScanStockPriceBot"): RobotRules {
  const groups: { agents: string[]; allow: string[]; disallow: string[]; delay: number | null }[] = [];
  let cur: (typeof groups)[number] | null = null;
  let lastWasAgent = false;
  for (const raw of txt.split(/\r?\n/)) {
    const line = raw.replace(/#.*$/, "").trim();
    const m = line.match(/^([A-Za-z-]+)\s*:\s*(.*)$/);
    if (!m) continue;
    const key = m[1].toLowerCase();
    const val = m[2].trim();
    if (key === "user-agent") {
      if (!cur || !lastWasAgent) { cur = { agents: [], allow: [], disallow: [], delay: null }; groups.push(cur); }
      cur.agents.push(val.toLowerCase());
      lastWasAgent = true;
      continue;
    }
    lastWasAgent = false;
    if (!cur) continue;
    if (key === "allow" && val) cur.allow.push(val);
    else if (key === "disallow" && val) cur.disallow.push(val);
    else if (key === "crawl-delay") { const n = parseFloat(val); if (!isNaN(n)) cur.delay = n; }
  }
  const mine = groups.find((g) => g.agents.some((a) => a !== "*" && botName.toLowerCase().includes(a)))
    ?? groups.find((g) => g.agents.includes("*"));
  return mine ? { allow: mine.allow, disallow: mine.disallow, crawlDelay: mine.delay } : { allow: [], disallow: [], crawlDelay: null };
}

function patternToRegex(p: string): RegExp {
  const anchored = p.endsWith("$");
  const body = (anchored ? p.slice(0, -1) : p).split("*").map((s) => s.replace(/[.+?^${}()|[\]\\]/g, "\\$&")).join(".*");
  return new RegExp("^" + body + (anchored ? "$" : ""));
}

/** Longest matching rule wins; Allow wins ties (Google / RFC 9309 behaviour). */
export function robotsAllows(rules: RobotRules, url: string): boolean {
  const u = new URL(url);
  const path = u.pathname + u.search;
  let best = { len: -1, allow: true };
  for (const [list, allow] of [[rules.allow, true], [rules.disallow, false]] as const) {
    for (const p of list) {
      if (patternToRegex(p).test(path) && (p.length > best.len || (p.length === best.len && allow))) best = { len: p.length, allow };
    }
  }
  return best.allow;
}

// ------------------------------------------------------------------ sitemaps & pages
export function sitemapLocs(xml: string): string[] {
  return [...xml.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g)].map((m) => m[1].replace(/&amp;/g, "&"));
}
export const isSitemapIndex = (xml: string) => /<sitemapindex[\s>]/i.test(xml);

/** "galpharm-ibuprofen-200mg-coated-tablets-16-tablets" -> "galpharm ibuprofen 200mg coated tablets 16 tablets" */
export function titleFromUrl(url: string): string {
  const slug = decodeURIComponent(new URL(url).pathname.split("/").filter(Boolean).pop() || "");
  return slug.replace(/-\d{5,}$/, "").replace(/[-_]+/g, " ").trim().toLowerCase();
}

export type PageProduct = { name: string | null; gtin: string | null; price: number | null; currency: string | null; image: string | null };

export function jsonLdProducts(html: string): PageProduct[] {
  const out: PageProduct[] = [];
  for (const m of html.matchAll(/<script[^>]+application\/ld\+json[^>]*>([\s\S]*?)<\/script>/gi)) {
    let data: unknown;
    try { data = JSON.parse(m[1].trim()); } catch { continue; }
    const stack: unknown[] = Array.isArray(data) ? [...data] : [data];
    while (stack.length) {
      const d = stack.pop() as Record<string, unknown> | null;
      if (!d || typeof d !== "object") continue;
      if (Array.isArray(d["@graph"])) stack.push(...(d["@graph"] as unknown[]));
      const type = d["@type"];
      if (!(type === "Product" || (Array.isArray(type) && type.includes("Product")))) continue;
      let offers = d.offers as Record<string, unknown> | Record<string, unknown>[] | undefined;
      if (Array.isArray(offers)) offers = offers[0];
      const priceRaw = offers?.price ?? offers?.lowPrice;
      const price = priceRaw == null || priceRaw === "" ? null : Number(priceRaw);
      const gtin = [d.gtin13, d.gtin, d.gtin12, d.gtin8, d.gtin14].find((g) => typeof g === "string" || typeof g === "number");
      const img = Array.isArray(d.image) ? d.image[0] : d.image;
      out.push({
        name: typeof d.name === "string" ? d.name : null,
        gtin: gtin == null ? null : String(gtin).replace(/\D/g, "") || null,
        price: price != null && isFinite(price) ? price : null,
        currency: typeof offers?.priceCurrency === "string" ? offers.priceCurrency : null,
        image: typeof img === "string" ? img : (img && typeof img === "object" && typeof (img as Record<string, unknown>).url === "string" ? (img as Record<string, string>).url : null),
      });
    }
  }
  return out;
}

// ------------------------------------------------------------------ matching
const STOP = new Set(["the", "and", "with", "for", "of", "in", "a", "pack", "x", "new"]);
/** lowercase word tokens, units glued to numbers ("330 ml" -> "330ml", "2 x 500g" -> "2", "500g") */
export function tokens(s: string): string[] {
  return String(s).toLowerCase()
    .replace(/&/g, " and ")
    .replace(/(\d+)\s*x\s*(?=\d)/g, "$1x ")         // "6 x 25g" / "6x25g" -> "6x 25g"
    .replace(/(\d)\s+(ml|l|g|kg|cl|pk|pack|pcs|cm|mm|m|oz)\b/g, "$1$2")
    .replace(/[^a-z0-9؀-ۿ]+/g, " ")
    .split(" ").filter((w) => (w.length > 1 || /\d/.test(w)) && !STOP.has(w)); // keep "9" in "9 rolls"
}
/** pack counts like "10pk", "4 pack", "x6", "6x" — a 10-pack is not the single item */
export function packCount(s: string): number {
  const t = String(s).toLowerCase();
  const m = t.match(/(\d+)\s*(?:pk|pack|multipack)\b/) || t.match(/\b(\d+)\s*x\s*\d/) || t.match(/\bx\s?(\d+)\b/) || t.match(/\b(\d+)\s?x\b/);
  return m ? Number(m[1]) : 1;
}
/** 0..1 similarity of the shop's product name and a retailer title. */
export function nameScore(shopName: string, title: string): number {
  if (packCount(shopName) !== packCount(title)) return 0;
  const a = new Set(tokens(shopName));
  const b = new Set(tokens(title));
  if (!a.size || !b.size) return 0;
  let hit = 0;
  for (const w of a) if (b.has(w)) hit++;
  const numsA = [...a].filter((w) => /\d/.test(w));
  const numsB = [...b].filter((w) => /\d/.test(w));
  // sizes on both sides but none in common: "330ml" vs "2l" is a different product
  if (numsA.length && numsB.length && !numsA.some((w) => b.has(w))) return 0;
  return (hit / a.size) * 0.6 + (hit / b.size) * 0.4;
}
/** below this a name-only match is discarded; at or above it is shown as "similar item" */
export const NAME_MATCH_MIN = 0.7;
export const normBarcode = (s: string | null | undefined) => String(s ?? "").replace(/\D/g, "").replace(/^0+(?=\d{8})/, "");
