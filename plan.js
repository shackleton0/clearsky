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

const MODE_KEY = "clearsky.shopmode.v1", OWN_KEY = "clearsky.owned.v1";
const ICONS = {
  pump: '<path d="M10 3h4M12 3v3M9 6h6v2.5a3 3 0 0 1 2 2.8V20a1 1 0 0 1-1 1H8a1 1 0 0 1-1-1v-8.7a3 3 0 0 1 2-2.8z"/>',
  jar: '<rect x="5" y="9" width="14" height="11" rx="3"/><rect x="6.5" y="5" width="11" height="4" rx="1.5"/>',
  tube: '<path d="M8 3h8l-1 3H9zM9 6h6l1.5 13a2 2 0 0 1-2 2h-5a2 2 0 0 1-2-2z"/>',
  drop: '<path d="M10 3h4v4h-4zM9 7h6v3l1 1v8a2 2 0 0 1-2 2h-4a2 2 0 0 1-2-2v-8l1-1z"/><path d="M12 14.5v2.5"/>',
};
const KIND = { Cleanser: ["pump", "#e8f1fb"], "First cleanse": ["pump", "#eef0fb"], Moisturiser: ["jar", "#eaf5f0"], Sunscreen: ["tube", "#fdf3e4"],
  Serum: ["drop", "#f1edfb"], Retinoid: ["drop", "#f6ecf1"], Eye: ["tube", "#ecf3f8"], Exfoliant: ["drop", "#edf6f6"], Treatment: ["tube", "#f3f1ec"] };
const icon = (step) => { const [k, bg] = KIND[step] || ["jar", "#eef2f7"]; return `<span class="pc-ic" style="--bg:${bg}"><svg viewBox="0 0 24 24" aria-hidden="true">${ICONS[k]}</svg></span>`; };
const owned = () => { try { return JSON.parse(localStorage.getItem(OWN_KEY)) || []; } catch { return []; } };

// Quick numbers for cards elsewhere (Today): how many products, how many owned, what's left to spend.
export function shopSummary(regimen) {
  let mode = "rec"; try { mode = localStorage.getItem(MODE_KEY) || "rec"; } catch { /* private mode */ }
  const seen = new Set(), have = owned();
  const items = [...regimen.am, ...regimen.pm].filter((s) => PRODUCTS[s.key] && !seen.has(s.key) && seen.add(s.key))
    .map((s) => { const p = PRODUCTS[s.key], b = BUDGET[s.key]; return mode === "budget" && b ? (b === "skip" ? null : b) : p; }).filter(Boolean);
  const got = items.filter((p) => have.includes(`${p.brand} ${p.name}`));
  return { n: items.length, owned: got.length, left: items.reduce((t, p) => t + p.price, 0) - got.reduce((t, p) => t + p.price, 0) };
}

export function renderShop(el, regimen) {
  let mode = "rec";
  try { mode = localStorage.getItem(MODE_KEY) || "rec"; } catch { /* private mode */ }
  const seen = new Set();
  const all = [...regimen.am, ...regimen.pm]
    .filter((s) => PRODUCTS[s.key] && !seen.has(s.key) && seen.add(s.key))
    .map((s) => {
      const p = { key: s.key, week: s.week, ...PRODUCTS[s.key] }, b = BUDGET[s.key];
      if (mode !== "budget" || !b) return p;
      return b === "skip" ? { ...p, skip: true } : { ...p, ...b, asin: "", size: "", budget: true };
    });
  const items = all.filter((p) => !p.skip), skipped = all.filter((p) => p.skip);
  const heroKey = (items.find((p) => p.key.startsWith("spf_")) || items[0])?.key;
  const now = items.filter((p) => p.week <= 1).sort((a, b) => (b.key === heroKey) - (a.key === heroKey));
  const later = items.filter((p) => p.week > 1).sort((a, b) => a.week - b.week);
  const have = owned(), id = (p) => `${p.brand} ${p.name}`;
  const total = items.reduce((t, p) => t + p.price, 0);
  const left = items.filter((p) => !have.includes(id(p))).reduce((t, p) => t + p.price, 0);
  const nOwned = items.filter((p) => have.includes(id(p))).length;
  const full = [...regimen.am, ...regimen.pm].filter((s, i, a) => PRODUCTS[s.key] && a.findIndex((x) => x.key === s.key) === i).reduce((t, s) => t + PRODUCTS[s.key].price, 0);
  const saving = mode === "budget" ? full - total : 0;
  const shop = (p) => `https://www.google.com/search?tbm=shop&q=${encodeURIComponent(id(p))}`;

  const card = (p) => {
    const got = have.includes(id(p)), hero = p.key === heroKey;
    return `<li class="pc ${got ? "got" : ""} ${hero ? "pc-first" : ""}">
      ${hero ? `<span class="pc-badge">Buy this first</span>` : ""}
      <div class="pc-head"><small>${esc(p.step)} · ${p.week > 1 ? `from week ${p.week}` : "start now"}${p.budget ? ' · <i class="shop-budget">Budget</i>' : ""}</small>
        <button type="button" class="pc-own" data-own="${esc(id(p))}" aria-pressed="${got}"><i></i>${got ? "Got it" : "I have this"}</button></div>
      <div class="pc-top">${icon(p.step)}
        <div class="pc-title"><b>${esc(p.brand)}</b><span>${esc(p.name)}</span></div>
      </div>
      <p class="pc-fix">${esc(hero && WHY_FIRST[p.key] ? WHY_FIRST[p.key] : p.fixes ? `Helps with: ${p.fixes.charAt(0).toLowerCase() + p.fixes.slice(1)}.` : "")}</p>
      <div class="pc-actions">
        <span class="pc-price">≈ ${money(p.price)}${p.size ? `<small>${esc(p.size)}</small>` : ""}</span>
        <a class="pc-cmp" href="${shop(p)}" target="_blank" rel="noopener">Compare</a>
        <a class="btn btn-ink btn-sm pc-buy" href="${buyUrl(p)}" target="_blank" rel="noopener sponsored">Buy</a>
      </div>
    </li>`;
  };

  el.innerHTML = `
    <div class="shop-mode" role="radiogroup" aria-label="Product picks">
      <button type="button" role="radio" aria-checked="${mode !== "budget"}" data-mode="rec">Recommended</button>
      <button type="button" role="radio" aria-checked="${mode === "budget"}" data-mode="budget">Budget</button>
      <span>${mode === "budget" ? `Cheaper drugstore picks that do the same job.${saving > 0 ? ` You save about ${money(saving)}.` : ""}` : "The best pick for each step."}</span>
    </div>
    <div class="shop-progress">
      <div><b>${nOwned} of ${items.length}</b> ready${left > 0 ? ` · about <b>${money(left)}</b> left to buy` : " · you have everything"}</div>
      <i style="--p:${items.length ? (nOwned / items.length) * 100 : 0}%"></i>
    </div>
    <p class="shop-sub">Start with these</p>
    <ul class="pc-list">${now.map(card).join("")}</ul>
    ${later.length ? `<p class="shop-sub">Add later <span>No rush. Your plan tells you when.</span></p><ul class="pc-list">${later.map(card).join("")}</ul>` : ""}
    ${skipped.length ? `<p class="shop-sub">Optional</p><ul class="pc-list">${skipped.map((p) => `<li class="pc pc-skip"><div class="pc-top">${icon(p.step)}<div class="pc-title"><small>${esc(p.step)}</small><b>Skip it for now</b><span>Your plan works without this step.</span></div></div></li>`).join("")}</ul>` : ""}
    <div class="shop-total">
      <span>Everything in your plan <b>≈ ${money(total)}</b></span>
      <button type="button" class="shop-copy" id="shopCopy">Copy shopping list</button>
    </div>
    <p class="shop-note">Prices are estimates and change between stores.${CONFIG.amazonTag ? " As an Amazon Associate, Clearsky earns from qualifying purchases." : ""}</p>`;

  el.querySelectorAll("[data-mode]").forEach((b) => b.addEventListener("click", () => {
    try { localStorage.setItem(MODE_KEY, b.dataset.mode); } catch { /* private mode */ }
    renderShop(el, regimen);
  }));
  el.querySelectorAll("[data-own]").forEach((b) => b.addEventListener("click", () => {
    const h = owned(), k = b.dataset.own;
    try { localStorage.setItem(OWN_KEY, JSON.stringify(h.includes(k) ? h.filter((x) => x !== k) : [...h, k])); } catch { /* private mode */ }
    import("./sync.js").then((m) => m.pushSoon()).catch(() => {});
    renderShop(el, regimen);
  }));
  el.querySelector("#shopCopy").addEventListener("click", async (e) => {
    const list = items.filter((p) => !have.includes(id(p))).map((p) => `- ${p.step}: ${id(p)} (≈ ${money(p.price)})`).join("\n");
    try { await navigator.clipboard.writeText("My Clearsky shopping list\n" + (list || "Nothing left to buy.")); e.target.textContent = "Copied"; }
    catch { e.target.textContent = "Couldn't copy"; }
    setTimeout(() => (e.target.textContent = "Copy shopping list"), 1800);
  });
}

const p_name = (p) => `${p.brand} ${p.name}`;
