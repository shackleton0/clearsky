// Picks the pricing region from the device's time zone (no IP lookup, nothing sent anywhere).
// US time zones get USD pricing; everyone else gets CAD. Test with ?region=US or ?region=CA.
const US_ZONES = /^(America\/(New_York|Chicago|Denver|Los_Angeles|Phoenix|Anchorage|Juneau|Sitka|Yakutat|Nome|Metlakatla|Adak|Boise|Detroit|Menominee|Indiana\/.+|Kentucky\/.+|North_Dakota\/.+|Indianapolis|Louisville|Puerto_Rico)|Pacific\/Honolulu|US\/.+)$/;

export function region() {
  const q = new URLSearchParams(location.search).get("region");
  if (q && /^(US|CA)$/i.test(q)) return q.toUpperCase();
  try { if (US_ZONES.test(Intl.DateTimeFormat().resolvedOptions().timeZone || "")) return "US"; } catch {}
  return "CA";
}

// Returns the plan's price, Stripe link and label for this visitor's region.
export function localPlan(p) {
  const r = region();
  const l = (p.prices && p.prices[r]) || p.prices.CA;
  return { ...p, price: l.price, url: l.url, currency: r === "US" ? "USD" : "CAD" };
}
