// "Your plan" and "Products" blocks, built from the regimen in engine.js.
import { PRODUCTS, buyUrl } from "./products.js";
import { CONFIG } from "./config.js";

const PHASES = [
  { from: 1, to: 2, title: "Weeks 1–2", lead: "The basics", note: "Cleanse, moisturise, protect. Let your skin settle before adding anything active." },
  { from: 3, to: 4, title: "Weeks 3–4", lead: "Add your serum", note: "One new product at a time. If something stings for more than a minute, drop back." },
  { from: 5, to: 6, title: "Weeks 5–6", lead: "Start the retinoid", note: "Two nights a week to begin. Dryness and flaking in the first month are normal." },
  { from: 7, to: 99, title: "Week 7 on", lead: "Full routine", note: "Add the alternate-night treatment. Judge results at 12 weeks, not before." },
];

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const money = (n) => `CA$${Math.round(n)}`;

export function renderPlan(el, regimen) {
  const all = [...regimen.am.map((s) => ({ ...s, when: "Morning" })), ...regimen.pm.map((s) => ({ ...s, when: "Evening" }))].filter((s) => !s.dup);
  const phases = PHASES.map((p) => ({ ...p, steps: all.filter((s) => s.week >= p.from && s.week <= p.to) })).filter((p) => p.steps.length);

  const prodLine = (s) => {
    const p = PRODUCTS[s.key];
    return p ? `<span class="plan-prod">${esc(p.brand)} ${esc(p.name)}</span>` : "";
  };
  const routine = (list) => list.map((s) => `
      <li><span class="item-text">${esc(s.text)}${s.week > 1 ? ` <em class="plan-from">from week ${s.week}</em>` : ""}</span>${prodLine(s)}<span class="why">${esc(s.why)}</span></li>`).join("");

  el.innerHTML = `
    <ol class="plan-phases">
      ${phases.map((p, i) => `
        <li class="plan-phase">
          <p class="plan-when"><b>${p.title}</b><span>${i + 1}/${phases.length}</span></p>
          <h4>${p.lead}</h4>
          <ul>${p.steps.map((s) => `<li><i class="plan-dot ${s.when === "Morning" ? "am" : "pm"}"></i>${esc(s.text)}</li>`).join("")}</ul>
          <p class="plan-note">${p.note}</p>
        </li>`).join("")}
    </ol>
    <div class="regimen plan-routine">
      <div><p class="label"><i class="plan-dot am"></i>Morning</p><ol>${routine(regimen.am)}</ol></div>
      <div><p class="label"><i class="plan-dot pm"></i>Evening</p><ol>${routine(regimen.pm)}</ol></div>
    </div>`;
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
