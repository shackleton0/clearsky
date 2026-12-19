// "Your plan" and "Products" blocks, built from the regimen in engine.js.
import { PRODUCTS, BUDGET, buyUrl } from "./products.js";
import { CONFIG } from "./config.js";


const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const money = (n) => `CA$${Math.round(n)}`;

const SUN = '<svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4.2"/><path d="M12 2.5v2.2M12 19.3v2.2M4.6 4.6l1.6 1.6M17.8 17.8l1.6 1.6M2.5 12h2.2M19.3 12h2.2M4.6 19.4l1.6-1.6M17.8 6.2l1.6-1.6"/></svg>';
const MOON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/></svg>';

export function renderPlan(el, regimen) {
  const card = (list, when) => {
    const steps = list.filter((s) => PRODUCTS[s.key]);
    const mins = Math.max(1, Math.round(steps.length * 0.6));
    return `
      <article class="rt-card ${when}">
        <header class="rt-head">
          <span class="rt-ic">${when === "am" ? SUN : MOON}</span>
          <div><h4>${when === "am" ? "Morning" : "Evening"}</h4><small>${steps.length} steps · about ${mins} min</small></div>
        </header>
        <ol class="rt-steps">
          ${steps.map((s, i) => {
            const p = PRODUCTS[s.key];
            return `<li class="${s.week > 1 ? "later" : ""}">
              <span class="rt-n">${i + 1}</span>
              <div class="rt-body"><b>${esc(p.step)}</b><small>${esc(p.brand)} ${esc(p.name)}</small></div>
              ${s.week > 1 ? `<span class="rt-wk">From week ${s.week}</span>` : s.dup ? `<span class="rt-wk same">Same as AM</span>` : ""}
            </li>`;
          }).join("")}
        </ol>
      </article>`;
  };

  // How the plan builds: everything new, grouped by the week it starts.
  const seen = new Set();
  const adds = [...regimen.am.map((s) => ({ ...s, when: "Morning" })), ...regimen.pm.map((s) => ({ ...s, when: "Evening" }))]
    .filter((s) => !s.dup && PRODUCTS[s.key] && !seen.has(s.key) && seen.add(s.key));
  const weeks = [...new Set(adds.map((s) => s.week))].sort((a, b) => a - b);
  const phase = (w, i) => {
    const items = adds.filter((s) => s.week === w);
    return `
      <li class="ph${i === 0 ? " now" : ""}">
        <span class="ph-dot" aria-hidden="true"></span>
        <p class="ph-when">${w > 1 ? `Week ${w}` : "Start now"}</p>
        <p class="ph-title">${w > 1 ? `Add ${items.length === 1 ? "one new step" : items.length + " new steps"}` : `Your base routine, ${items.length} steps`}</p>
        <ul>${items.map((s) => { const p = PRODUCTS[s.key]; return `<li><b>${esc(p.fixes)}</b><span>${esc(p.step)} · ${s.when.toLowerCase()} · ${esc(p.brand)} ${esc(p.name)}</span><small>${esc(p.how)}</small></li>`; }).join("")}</ul>
      </li>`;
  };

  el.innerHTML = `
    <div class="rt-cards">${card(regimen.am, "am")}${card(regimen.pm, "pm")}</div>
    <div class="rt-build">
      <div class="rt-build-head"><h4>How your plan builds</h4><p>New steps start a couple of weeks apart, so your skin can adjust and you can see what each one does.</p></div>
      <ol class="phases">${weeks.map(phase).join("")}</ol>
      <p class="plan-foot">Give each product 8 to 12 weeks before you judge it. If something stings for more than a few days, stop it and go back a step.</p>
    </div>
    <a class="skin-check" href="pricing.html" target="_blank" rel="noopener">
      <span class="skin-check-ic"><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3.2"/></svg></span>
      <span><b>Weekly check-in</b><small>Scan again each week. With Plus, this plan adjusts to how your skin scores move.</small></span>
    </a>`;
}

const WHY_FIRST = {
  spf_mineral: "If you buy one thing, buy this. Daily SPF prevents more visible ageing than any other product.",
  spf_sheer: "If you buy one thing, buy this. Daily SPF prevents more visible ageing than any other product.",
};

const MODE_KEY = "clearsky.shopmode.v1";
export function renderShop(el, regimen) {
  let mode = "rec";
  try { mode = localStorage.getItem(MODE_KEY) || "rec"; } catch { /* private mode */ }
  const seen = new Set();
  const all = [...regimen.am, ...regimen.pm]
    .filter((s) => PRODUCTS[s.key] && !seen.has(s.key) && seen.add(s.key))
    .map((s) => {
      const p = { key: s.key, week: s.week, ...PRODUCTS[s.key] }, b = BUDGET[s.key];
      if (mode !== "budget" || !b) return p;
      return b === "skip" ? { ...p, skip: true } : { ...p, ...b, asin: "", budget: true };
    });
  const items = all.filter((p) => !p.skip), skipped = all.filter((p) => p.skip);
  const heroIdx = Math.max(0, items.findIndex((p) => p.key.startsWith("spf_")));
  const hero = items[heroIdx];
  const rest = items.filter((_, i) => i !== heroIdx).sort((a, b) => a.week - b.week);
  const total = items.reduce((t, p) => t + p.price, 0);
  const link = (p, cls, label) => `<a class="${cls}" href="${buyUrl(p)}" target="_blank" rel="noopener sponsored">${label}</a>`;

  const saving = mode === "budget" ? [...regimen.am, ...regimen.pm].filter((s, i, a) => PRODUCTS[s.key] && a.findIndex((x) => x.key === s.key) === i).reduce((t, s) => t + PRODUCTS[s.key].price, 0) - total : 0;
  el.innerHTML = `
    <div class="shop-mode" role="radiogroup" aria-label="Product picks">
      <button type="button" role="radio" aria-checked="${mode !== "budget"}" data-mode="rec">Recommended</button>
      <button type="button" role="radio" aria-checked="${mode === "budget"}" data-mode="budget">Budget</button>
      <span>${mode === "budget" ? `Cheaper drugstore picks that do the same job.${saving > 0 ? ` You save about ${money(saving)}.` : ""}` : "The best pick for each step."}</span>
    </div>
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
          <span class="shop-name"><small>${esc(p.brand)}${p.budget ? ' · <i class="shop-budget">Budget</i>' : ""}</small>${esc(p.name)}</span>
          <span class="shop-price">≈ ${money(p.price)}</span>
          ${link(p, "shop-buy", "Buy")}
        </li>`).join("")}
      ${skipped.map((p) => `
        <li class="shop-skip">
          <span class="shop-step">${esc(p.step)}<small>Optional</small></span>
          <span class="shop-name"><small>Skip it for now</small>Your plan works without this step.</span>
          <span class="shop-price">$0</span><span></span>
        </li>`).join("")}
    </ul>
    <div class="shop-total">
      <span>Everything in your plan <b>≈ ${money(total)}</b></span>
      <button type="button" class="shop-copy" id="shopCopy">Copy list</button>
    </div>
    <p class="shop-note">Prices are estimates.${CONFIG.amazonTag ? " As an Amazon Associate, Clearsky earns from qualifying purchases." : ""}</p>`;

  el.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => {
    try { localStorage.setItem(MODE_KEY, b.dataset.mode); } catch { /* private mode */ }
    renderShop(el, regimen);
  }));
  el.querySelector("#shopCopy").addEventListener("click", async (e) => {
    const list = items.map((p) => `- ${p.step}: ${p.brand} ${p.name} (≈ ${money(p.price)}) ${buyUrl(p)}`).join("\n");
    try { await navigator.clipboard.writeText("My Clearsky products\n" + list); e.target.textContent = "Copied"; }
    catch { e.target.textContent = "Couldn't copy"; }
    setTimeout(() => (e.target.textContent = "Copy list"), 1800);
  });
}

const p_name = (p) => `${p.brand} ${p.name}`;
