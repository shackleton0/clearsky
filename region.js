// Picks the pricing region from the device's time zone (no IP lookup, nothing sent anywhere).
// Canadian time zones get CAD pricing; everyone else gets USD. Test with ?region=US or ?region=CA.
const CA_ZONES = /^(America\/(Toronto|Montreal|Vancouver|Edmonton|Winnipeg|Regina|Swift_Current|Halifax|Moncton|Glace_Bay|Goose_Bay|St_Johns|Whitehorse|Dawson|Dawson_Creek|Creston|Fort_Nelson|Inuvik|Yellowknife|Iqaluit|Rankin_Inlet|Resolute|Cambridge_Bay|Pangnirtung|Atikokan|Blanc-Sablon|Nipigon|Thunder_Bay|Rainy_River)|Canada\/.+)$/;

export function region() {
  const q = new URLSearchParams(location.search).get("region");
  if (q && /^(US|CA)$/i.test(q)) return q.toUpperCase();
  try { if (CA_ZONES.test(Intl.DateTimeFormat().resolvedOptions().timeZone || "")) return "CA"; } catch {}
  return "US";
}

// Returns the plan's price, Stripe link and label for this visitor's region.
export function localPlan(p) {
  const r = region();
  const l = (p.prices && p.prices[r]) || p.prices.US;
  return { ...p, price: l.price, url: l.url, currency: r === "US" ? "USD" : "CAD" };
}
