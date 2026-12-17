// "Your plan" and "Products" blocks, built from the regimen in engine.js.
import { PRODUCTS, buyUrl } from "./products.js";
import { CONFIG } from "./config.js";


const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const money = (n) => `CA$${Math.round(n)}`;

export function renderPlan(el, regimen) {
  const label = (s) => (PRODUCTS[s.key] ? PRODUCTS[s.key].step : s.text);
  const flow = (list) => list.map((s) => `<li>${esc(label(s))}${s.week > 1 ? `<sup>wk ${s.week}</sup>` : ""}</li>`).join("");
  const seen = new Set();
  const steps = [...regimen.am.map((s) => ({ ...s, when: "Morning" })), ...regimen.pm.map((s) => ({ ...s, when: "Evening" }))]
    .filter((s) => !s.dup && PRODUCTS[s.key] && !seen.has(s.key) && seen.add(s.key))
    .sort((a, b) => a.week - b.week);

  el.innerHTML = `
    <div class="flow">
      <div><p class="flow-label"><i class="plan-dot am"></i>Morning</p><ol>${flow(regimen.am)}</ol></div>
      <div><p class="flow-label"><i class="plan-dot pm"></i>Evening</p><ol>${flow(regimen.pm)}</ol></div>
    </div>
    <ol class="fixes">
      ${steps.slice(0, 3).map(fixRow).join("")}
    </ol>
    ${steps.length > 3 ? `<details class="more-drop plan-more">
      <summary><span>See the full plan</span><small>${steps.length - 3} more steps</small><svg viewBox="0 0 16 16" aria-hidden="true"><path d="M4 6l4 4 4-4"/></svg></summary>
      <ol class="fixes">${steps.slice(3).map(fixRow).join("")}</ol>
      <p class="plan-foot">Add one new product at a time. Give each one 8 to 12 weeks before you judge it.</p>
    </details>` : ""}
    <a class="skin-check" href="pricing.html" target="_blank" rel="noopener">
      <span class="skin-check-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3.2"/></svg></span>
      <span><b>Skin check</b><small>Premium: take a close-up of your skin each month and your plan adjusts to what it sees.</small></span>
    </a>`;
}

function fixRow(s) {
  const p = PRODUCTS[s.key];
  return `
        <li>
          <p class="fix-when">${s.week > 1 ? `Week ${s.week}` : "Start now"} · ${s.when}</p>
          <div>
            <h4>${esc(p.fixes)}</h4>
            <p class="fix-prod">${esc(p.brand)} ${esc(p.name)}</p>
            <p class="fix-how">${esc(p.how)}</p>
          </div>
        </li>`;
}

const WHY_FIRST = {
  spf_mineral: "If you buy one thing, buy this. Daily SPF prevents more visible ageing than any other product.",
  spf_sheer: "If you buy one thing, buy this. Daily SPF prevents more visible ageing than any other product.",
};

export function renderShop(el, regimen) {
  const seen = new Set();
  const items = [...regimen.am, ...regimen.pm]
    .filter((s) => PRODUCTS[s.key] && !seen.has(s.key) && seen.add(s.key))
    .map((s) => ({ key: s.key, week: s.week, ...PRODUCTS[s.key] }));
  const heroIdx = Math.max(0, items.findIndex((p) => p.key.startsWith("spf_")));
  const hero = items[heroIdx];
  const rest = items.filter((_, i) => i !== heroIdx).sort((a, b) => a.week - b.week);
  const total = items.reduce((t, p) => t + p.price, 0);
  const link = (p, cls, label) => `<a class="${cls}" href="${buyUrl(p)}" target="_blank" rel="noopener sponsored">${label}</a>`;

  el.innerHTML = `
    <article class="shop-hero">
      <div>
        <p class="shop-kicker">Start here</p>
        <h4>${esc(p_name(hero))}</h4>
        <p class="shop-why">${esc(WHY_FIRST[hero.key] || "The most important step in your plan.")}</p>
      </div>
      <div class="shop-hero-buy"><b>≈ ${money(hero.price)}</b>${link(hero, "btn btn-ink", "Buy on Amazon")}</div>
    </article>
    <ul class="shop-list">
      ${rest.map((p) => `
        <li>
          <span class="shop-step">${esc(p.step)}<small>${p.week > 1 ? `Week ${p.week}` : "Now"}</small></span>
          <span class="shop-name"><small>${esc(p.brand)}</small>${esc(p.name)}</span>
          <span class="shop-price">≈ ${money(p.price)}</span>
          ${link(p, "shop-buy", "Buy")}
        </li>`).join("")}
    </ul>
    <div class="shop-total">
      <span>Everything in your plan <b>≈ ${money(total)}</b></span>
      <button type="button" class="shop-copy" id="shopCopy">Copy list</button>
    </div>
    <p class="shop-note">Prices are estimates.${CONFIG.amazonTag ? " As an Amazon Associate, Clearsky earns from qualifying purchases." : ""}</p>`;

  el.querySelector("#shopCopy").addEventListener("click", async (e) => {
    const list = items.map((p) => `- ${p.step}: ${p.brand} ${p.name} (≈ ${money(p.price)}) ${buyUrl(p)}`).join("\n");
    try { await navigator.clipboard.writeText("My Clearsky products\n" + list); e.target.textContent = "Copied"; }
    catch { e.target.textContent = "Couldn't copy"; }
    setTimeout(() => (e.target.textContent = "Copy list"), 1800);
  });
}

const p_name = (p) => `${p.brand} ${p.name}`;
