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

export function renderShop(el, regimen) {
  const seen = new Set();
  const items = [...regimen.am, ...regimen.pm]
    .filter((s) => PRODUCTS[s.key] && !seen.has(s.key) && seen.add(s.key))
    .sort((a, b) => a.week - b.week)
    .map((s) => ({ key: s.key, week: s.week, ...PRODUCTS[s.key] }));

  el.innerHTML = `
    <div class="shop-grid">
      ${items.map((p) => `
        <article class="shop-card" data-key="${p.key}" data-price="${p.price}">
          <header><span class="shop-step">${esc(p.step)}</span><span class="shop-week">${p.week > 1 ? `Week ${p.week}` : "Start now"}</span></header>
          <p class="shop-brand">${esc(p.brand)}</p>
          <h4>${esc(p.name)}</h4>
          <p class="shop-meta">${esc(p.size)} · ≈ ${money(p.price)}</p>
          ${p.tip ? `<p class="shop-tip">${esc(p.tip)}</p>` : ""}
          ${p.alt ? `<p class="shop-alt">Budget pick: <a href="${buyUrl(p.alt.brand, p.alt.name)}" target="_blank" rel="noopener sponsored">${esc(p.alt.brand)} ${esc(p.alt.name)}</a> · ≈ ${money(p.alt.price)}</p>` : ""}
          <footer>
            <a class="btn btn-ink shop-buy" href="${buyUrl(p.brand, p.name)}" target="_blank" rel="noopener sponsored">Find on Amazon.ca</a>
            <label class="shop-own"><input type="checkbox" /> I have this</label>
          </footer>
        </article>`).join("")}
    </div>
    <div class="shop-total">
      <div><span class="label">Estimated total</span><b id="shopTotal"></b><small id="shopCount"></small></div>
      <button type="button" class="btn" id="shopCopy">Copy shopping list</button>
    </div>
    <p class="shop-note">Prices are estimates and vary by store. Patch-test anything new on your jaw for two days first.${CONFIG.amazonTag ? " As an Amazon Associate, Clearsky earns from qualifying purchases." : ""}</p>`;

  const cards = [...el.querySelectorAll(".shop-card")];
  const update = () => {
    const need = cards.filter((c) => !c.querySelector("input").checked);
    cards.forEach((c) => c.classList.toggle("owned", c.querySelector("input").checked));
    el.querySelector("#shopTotal").textContent = "≈ " + money(need.reduce((t, c) => t + +c.dataset.price, 0));
    el.querySelector("#shopCount").textContent = `${need.length} of ${cards.length} products`;
  };
  el.addEventListener("change", update);
  update();

  el.querySelector("#shopCopy").addEventListener("click", async (e) => {
    const list = cards.filter((c) => !c.querySelector("input").checked).map((c) => {
      const p = PRODUCTS[c.dataset.key];
      return `- ${p.step}: ${p.brand} ${p.name} (${p.size}, ≈ ${money(p.price)})`;
    }).join("\n");
    try { await navigator.clipboard.writeText("My Clearsky shopping list\n" + list); e.target.textContent = "Copied"; }
    catch { e.target.textContent = "Couldn't copy"; }
    setTimeout(() => (e.target.textContent = "Copy shopping list"), 1800);
  });
}
