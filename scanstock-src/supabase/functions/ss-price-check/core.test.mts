import { nameScore, NAME_MATCH_MIN } from "./core.ts";
const cases: [string, string, boolean][] = [
  ["Galpharm Ibuprofen 200mg Tablets 16", "Galpharm Ibuprofen 200mg Coated Tablets 16 Tablets", true],
  ["Fairy Original Washing Up Liquid 383ml", "Fairy Original Washing Up Liquid 383ml 10pk", false],
  ["Fairy Original Washing Up Liquid 383ml", "Fairy Original Washing Up Liquid, 320ml", false],
  ["Fairy Original Washing Up Liquid 383ml", "Fairy Antibacterial Washing Up Liquid Lime & Lemongrass 383ml", true], // shown as "similar item"
  ["Fairy Original Washing Up Liquid 383ml", "Fairy Original Washing Up Liquid 383ml", true],
  ["Galpharm Ibuprofen 200mg Tablets 16", "Paracetamol Tablets 500mg 16 Caplets", false],
  ["Coca-Cola Original 330ml", "Coca Cola Original Taste 330 ml Can", true],
  ["Walkers Ready Salted Crisps 6 x 25g", "Walkers Ready Salted Crisps 6x25g", true],
  ["Walkers Ready Salted Crisps 6 x 25g", "Walkers Ready Salted Crisps 32.5g", false],
  ["Walkers Ready Salted Crisps 6 x 25g", "Walkers Ready Salted Crisps 12 x 25g", false],
  ["Andrex Toilet Tissue 9 Rolls", "Andrex Classic Clean Toilet Tissue 9 Rolls", true],
  ["Andrex Toilet Tissue 9 Rolls", "Andrex Classic Clean Toilet Tissue 4 Rolls", false],
];
for (const [a, b, want] of cases) {
  const s = nameScore(a, b); const got = s >= NAME_MATCH_MIN;
  console.log(got === want ? "ok  " : "FAIL", s.toFixed(2), "|", a, "<>", b);
}

// robots.txt rules
import { parseRobots, robotsAllows } from "./core.ts";
const bm = parseRobots("User-agent: *\nDisallow: /*?\n");
const yt = parseRobots("User-agent: *\nDisallow: /products?q=\n");
const blockAll = parseRobots("User-agent: ScanStockPriceBot\nDisallow: /\n\nUser-agent: *\nAllow: /\n");
const robotCases: [boolean, boolean][] = [
  [robotsAllows(bm, "https://x.co/products/a-1"), true],
  [robotsAllows(bm, "https://x.co/search?q=a"), false],
  [robotsAllows(yt, "https://x.co/products/fairy"), true],
  [robotsAllows(yt, "https://x.co/products?q=fairy"), false],
  [robotsAllows(blockAll, "https://x.co/products/a"), false],
];
let bad = 0;
robotCases.forEach(([got, want], i) => { if (got !== want) { bad++; console.log("FAIL robots case", i); } });
console.log(bad ? `${bad} robots case(s) failed` : "robots cases ok");
