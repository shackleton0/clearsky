// "What genuinely makes the difference", rewritten for the person after a scan.
import { PRODUCTS } from "./products.js";

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const cap = (s) => s.charAt(0).toUpperCase() + s.slice(1);
const prod = (rep, prefix) => {
  const step = [...rep.regimen.am, ...rep.regimen.pm].find((x) => x.key.startsWith(prefix));
  return step && PRODUCTS[step.key] ? { ...PRODUCTS[step.key], week: step.week } : null;
};

// "jaw ÷ cheekbone 0.76 ...; sharper lines add structure" -> "sharper lines add structure"
const plain = (w) => (w.includes("; ") ? w.split("; ").slice(1).join("; ") : w);

export function renderEssentials(el, r, rep) {
  const col = r.colour, f = rep.flags, depth = col.depth;
  const cards = [];

  const spf = prod(rep, "spf_");
  cards.push(["Sun protection", spf ? `${spf.brand} ${spf.name}` : "SPF 50 every morning",
    `Two finger-lengths for face and neck, every morning. ` +
    (f.red && !r.skinUnread ? "Zinc is the gentlest filter for the redness on your cheeks." :
      depth === "fair" || depth === "light" ? `Your ${depth} skin burns and spots quickly, so reapply at midday when you're outside.` :
      `Your ${depth} skin is more prone to dark spots than burning. Daily SPF keeps your tone even.`)]);

  if (rep.hairTop) cards.push(["Your cut", rep.hairTop.name,
    `Ranked #1 for your ${rep.shape.name.toLowerCase()}-shaped face: ${plain(rep.hairTop.why)}. Trim every 4 to 6 weeks to keep the shape.`]);

  const ret = prod(rep, "retinoid_") || prod(rep, "retinal") || prod(rep, "retinol");
  const skin = f.rough ? ["Smoother texture", ret, "Your scan picked up uneven texture on your cheeks and forehead. A retinoid is what changes it, starting week 5."]
    : f.red ? ["Calmer redness", prod(rep, "azelaic") || prod(rep, "centella"), "Redness reads above average on your cheeks. Skip hot water on your face and fragranced products."]
    : f.oily ? ["Less shine", prod(rep, "niacinamide") || prod(rep, "cleanser_sa"), "Your T-zone shows more shine than average. Blot rather than over-washing, which makes oil rebound."]
    : f.dry ? ["More moisture", prod(rep, "moist_"), "Your skin reads dry. Moisturise within a minute of washing, while skin is still damp."]
    : ["Keep it simple", prod(rep, "moist_"), "Your skin reads balanced. Cleanser, moisturiser and SPF are all you need to keep it that way."];
  if (r.skinUnread) skin.splice(0, 3, "Keep it simple", prod(rep, "moist_"), "Your skin wasn't read from this photo, so this is the basic routine. Rescan close up in good light for advice made for your skin.");
  cards.push([skin[0], skin[1] ? `${skin[1].brand} ${skin[1].name}` : "", skin[2]]);

  cards.push(r.skinUnread ? ["Sleep", "7 to 9 hours, same time each night", "Consistent sleep shows up under the eyes and in overall skin tone faster than any product."] : f.dark
    ? ["Brighter under-eyes", "7 to 9 hours, head slightly raised", `Your under-eyes read darker than your cheeks. Sleep matters most here; the caffeine serum in your plan helps from week 3.`]
    : ["Sleep", "7 to 9 hours, same time each night", "Your under-eyes read even with your cheeks. Consistent sleep keeps them that way and evens skin tone."]);

  const pal = rep.colour.palette.slice(0, 3).map((p) => p.name.toLowerCase());
  cards.push(["Your colours", cap(pal.join(", ")),
    `Your ${col.undertone} undertone and ${col.contrast} contrast suit these near your face.`]);

  const brow = (rep.sections.find((s) => s.title === "Brows & eyes") || { items: [] }).items[0];
  if (brow) cards.push(["Brows", brow.text, brow.why]);
  else cards.push(["Consistency", "Same routine, every day", "Results come from doing the basics daily for 12 weeks, not from adding more products."]);


  el.innerHTML = cards.map(([t, pick, body, caution], i) => `
    <article class="glass card in${caution ? " caution" : ""}"><span>${String(i + 1).padStart(2, "0")}</span><h3>${esc(t)}</h3>${pick ? `<p class="ess-pick">${esc(pick)}</p>` : ""}<p>${esc(body)}</p></article>`).join("");
  const label = document.querySelector("#principles .section-head .label");
  if (label) label.textContent = "03 · Your essentials";
}
