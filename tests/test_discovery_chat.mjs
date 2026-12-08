import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { stripTypeScriptTypes } from "node:module";

const tsPath = path.resolve("supabase/functions/discovery-chat/index.ts");
let src = fs.readFileSync(tsPath, "utf8");

// Strip Deno imports and serve() entrypoint so we can unit-test the exact pure/query functions in Node.
src = src
  .replace(/import\s+\{\s*serve\s*\}\s+from\s+["'][^"']+["'];?/, "")
  .replace(/serve\s*\(\s*async\s*\([\s\S]*$/, "");

const mockRows = [
  {
    record_id: "biz-1",
    record_type: "business",
    title: "Crock A Doodle East Gwillimbury",
    business_name: "Crock A Doodle East Gwillimbury",
    summary: "Drop-in pottery painting studio offering kiln-fired ceramics, kids birthday parties, paint nights, and school groups.",
    location: "19450 Yonge St, Holland Landing, ON",
    community: "Holland Landing",
    is_out_of_area: false,
    category: "Arts & Culture",
    is_free: false,
    price_label: null,
    starts_at: null,
    expires_after: null,
    date_label: null,
    site_url: "/businesses/crock-a-doodle-eg",
    source_url: "https://crockadoodle.com/",
    verified_at: "2026-11-25T12:00:00Z",
  },
  {
    record_id: "biz-2",
    record_type: "business",
    title: "EG Plumbing & Heating",
    business_name: "EG Plumbing & Heating",
    summary: "Licensed plumber, drain clearing, water heater installation, and emergency pipe repair.",
    location: "120 Main St, Mount Albert, ON",
    community: "Mount Albert",
    is_out_of_area: false,
    category: "Home & Garden Services",
    is_free: false,
    price_label: null,
    starts_at: null,
    expires_after: null,
    date_label: null,
    site_url: "/businesses/eg-plumbing-heating",
    source_url: "https://example.ca",
    verified_at: "2026-11-25T11:00:00Z",
  },
  {
    record_id: "biz-3",
    record_type: "business",
    title: "Simcoe Ridge Roofing",
    business_name: "Simcoe Ridge Roofing",
    summary: "Residential shingle roof repair, replacement, and eavestrough services.",
    location: "55 Centre St, Mount Albert, ON",
    community: "Mount Albert",
    is_out_of_area: false,
    category: "Home & Garden Services",
    is_free: false,
    price_label: null,
    starts_at: null,
    expires_after: null,
    date_label: null,
    site_url: "/businesses/simcoe-ridge-roofing",
    source_url: "https://example.ca",
    verified_at: "2026-11-25T10:00:00Z",
  },
  {
    record_id: "biz-4",
    record_type: "business",
    title: "Sharon Bistro",
    business_name: "Sharon Bistro",
    summary: "Local dining, brunch, dinner, and craft beer.",
    location: "19040 Leslie St, Sharon, ON",
    community: "Sharon",
    is_out_of_area: false,
    category: "Dining & Restaurant",
    is_free: false,
    price_label: null,
    starts_at: null,
    expires_after: null,
    date_label: null,
    site_url: "/businesses/sharon-bistro",
    source_url: "https://example.ca",
    verified_at: "2026-11-25T09:00:00Z",
  },
  {
    record_id: "evt-1",
    record_type: "event",
    title: "Holland Landing Community Market",
    business_name: "EG Farmers",
    summary: "Free outdoor artisan market with live music and kids crafts.",
    location: "River Drive Park, Holland Landing, ON",
    community: "Holland Landing",
    is_out_of_area: false,
    category: "community_events",
    is_free: true,
    price_label: "Free",
    starts_at: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    expires_after: new Date(Date.now() + 86400000).toISOString().slice(0, 10),
    date_label: "Sat, Nov 28",
    site_url: "/events/holland-landing-community-market",
    source_url: "https://example.ca",
    verified_at: "2026-11-25T08:00:00Z",
  },
  {
    record_id: "news-1",
    record_type: "news",
    title: "Town Council Approves 2027 Trail Upgrade",
    business_name: "Town of East Gwillimbury",
    summary: "Council approved trail paving in East Gwillimbury.",
    location: "East Gwillimbury, ON",
    community: "East Gwillimbury",
    is_out_of_area: false,
    category: "municipal_news",
    is_free: false,
    price_label: null,
    starts_at: "2026-11-24",
    expires_after: null,
    date_label: "Nov 24, 2026",
    site_url: "/newsroom",
    source_url: "https://eastgwillimbury.ca",
    verified_at: "2026-11-24T12:00:00Z",
  },
];

const jsCode = stripTypeScriptTypes(src, { mode: "strip" });
const factory = new Function(
  "Deno",
  "sbRestOverride",
  jsCode.replace(
    /async function sbRest\([\s\S]*?\n\}/,
    "async function sbRest(path) { return sbRestOverride(path); }"
  ) + "\nreturn { detectIntentAndFilters, fetchCandidates, scoreRecord, blobMatchesKeyword, formatChatAnswerAsHtml, deterministicAnswer };"
);

const fakeDeno = { env: { get: () => "" } };
const fakeSbRest = async (reqPath) => {
  const qs = reqPath.split("?")[1] || "";
  const sp = new URLSearchParams(qs);
  let out = [...mockRows];
  if (sp.get("is_out_of_area") === "eq.false") out = out.filter((r) => !r.is_out_of_area);
  if (sp.get("is_free") === "eq.true") out = out.filter((r) => r.is_free);
  const rt = sp.get("record_type");
  if (rt?.startsWith("eq.")) {
    const t = rt.slice(3);
    out = out.filter((r) => r.record_type === t);
  } else if (rt?.startsWith("in.(")) {
    const allowed = new Set(rt.slice(4, -1).split(","));
    out = out.filter((r) => allowed.has(r.record_type));
  }
  return out;
};

const { detectIntentAndFilters, fetchCandidates, formatChatAnswerAsHtml, deterministicAnswer } = factory(fakeDeno, fakeSbRest);

// 1. General service query without the word "business"
let f = detectIntentAndFilters("where can I paint pottery?");
let res = await fetchCandidates(f);
assert.equal(res[0]?.record_id, "biz-1", "Pottery painting query should find Crock A Doodle East Gwillimbury");

// 2. Service query with plural/stemming ("birthday parties" -> "party" / "parties")
f = detectIntentAndFilters("who does kids birthday parties in Holland Landing?");
res = await fetchCandidates(f);
assert.equal(res[0]?.record_id, "biz-1", "Kids birthday parties in Holland Landing should find Crock A Doodle East Gwillimbury");

// 3. Trade service query ("roof repair")
f = detectIntentAndFilters("looking for someone who does roof repair");
res = await fetchCandidates(f);
assert.equal(res[0]?.record_id, "biz-3", "Roof repair query should find Simcoe Ridge Roofing");

// 4. Plural trade query ("plumbers")
f = detectIntentAndFilters("any good plumbers in Mount Albert?");
res = await fetchCandidates(f);
assert.equal(res[0]?.record_id, "biz-2", "Plumbers in Mount Albert should find EG Plumbing & Heating");

// 5. Dining query
f = detectIntentAndFilters("where to eat in Sharon?");
res = await fetchCandidates(f);
assert.equal(res[0]?.record_id, "biz-4", "Dining in Sharon should find Sharon Bistro");

// 6. Free event query
f = detectIntentAndFilters("free events in Holland Landing");
res = await fetchCandidates(f);
assert.equal(res[0]?.record_id, "evt-1", "Free events in Holland Landing should find Holland Landing Community Market");

// 7. News query
f = detectIntentAndFilters("latest East Gwillimbury news about council");
res = await fetchCandidates(f);
assert.equal(res[0]?.record_id, "news-1", "News query should find council article");

// 8. HTML link enforcement (no markdown markup allowed)
const mdSample = "[Crock A Doodle East Gwillimbury](/businesses/crock-a-doodle-eg) and **Ram Kilns** in [Business Directory](https://welcomeeg.ca/directory)";
const htmlOut = formatChatAnswerAsHtml(mdSample, [mockRows[0]]);
assert.ok(htmlOut.includes('<a href="https://welcomeeg.ca/businesses/crock-a-doodle-eg"'), "Must convert markdown link to HTML <a>");
assert.ok(!/\[[^\]]+\]\([^)]+\)/.test(htmlOut), "Must not contain markdown link syntax");
assert.ok(!/\*\*[^*]+\*\*/.test(htmlOut), "Must not contain markdown bold syntax");

const detOut = deterministicAnswer("businesses", [mockRows[0]], detectIntentAndFilters("pottery"), false);
assert.ok(detOut.includes('<a href="https://welcomeeg.ca/businesses/crock-a-doodle-eg"'), "Deterministic answer must include HTML <a> link");
assert.ok(!/\[[^\]]+\]\([^)]+\)/.test(detOut), "Deterministic answer must not contain markdown");

console.log("ALL_DISCOVERY_CHAT_TESTS_OK (8/8 scenarios passed)");
