import { CONFIG } from "./config.js";
import { localPlan, region } from "./region.js";
import { accountsOn, initAuth, mountNavAccount, onAuth, currentUser, hasAccess, currentPlan } from "./auth.js";

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const TICK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';
const el = document.getElementById("plans");

const FREE = ["Your full report: skincare routine, products, colours and measurements", "Your best haircuts, ranked for your face", "Barber card: exactly what to ask for", "7 days of Today to try everything in Plus"];
el.innerHTML = `
  <article class="plan-card glass plan-free">
    <h3>Free</h3>
    <p class="plan-price"><b>$0</b><span>forever</span></p>
    <p class="plan-sub">Everything from your scan</p>
    <ul>${FREE.map((f) => `<li>${TICK}${esc(f)}</li>`).join("")}</ul>
    <a class="btn plan-cta-free" href="start.html">Start free</a>
  </article>` + (CONFIG.plans || []).map(localPlan).map((p) => `
  <article class="plan-card glass${p.badge ? " featured" : ""}">
    ${p.badge ? `<span class="plan-badge">${esc(p.badge)}</span>` : ""}
    <h3>${esc(p.name)}</h3>
    <p class="plan-price"><b>${esc(p.price)}</b><span>${esc(p.per)}</span></p>
    <p class="plan-sub">${esc(p.note)}</p>
    <ul>${p.features.map((f) => `<li>${TICK}${esc(f)}</li>`).join("")}</ul>
    <a class="btn ${p.badge ? "btn-ink" : ""} plan-cta" ${p.url ? `href="${esc(p.url)}"` : 'href="#" data-soon'}>Choose ${esc(p.name)}</a>
    <small class="plan-msg"></small>
  </article>`).join("");

// Choosing a plan goes to checkout (which asks people to sign up first if they haven't).
el.querySelectorAll(".plan-cta").forEach((a, i) => {
  const p = (CONFIG.plans || [])[i];
  if (!accountsOn()) { a.addEventListener("click", (e) => { if (a.hasAttribute("data-soon")) { e.preventDefault(); a.nextElementSibling.textContent = "Launching soon."; } }); return; }
  a.href = `checkout.html?plan=${p.id}`;
  a.removeAttribute("data-soon");
});

// Status strip for people who already have a plan.
const panel = document.getElementById("account");
function drawPanel() {
  const user = currentUser();
  if (!user || !hasAccess()) { panel.hidden = true; return; }
  panel.hidden = false;
  const p = currentPlan();
  panel.innerHTML = `<div><p class="label">You're all set</p><h3>${p[0].toUpperCase() + p.slice(1)}: every feature unlocked</h3><p class="muted"></p></div>
    <a class="btn btn-ink" href="today.html">Go to Today</a>`;
  panel.querySelector(".muted").textContent = `Signed in as ${user.email}.`;
}
if (accountsOn()) {
  mountNavAccount();
  onAuth(drawPanel);
  initAuth().then(drawPanel);
}

const fine = document.querySelector(".pricing-fine");
if (fine) fine.textContent = fine.textContent.replace("Prices in Canadian dollars.", region() === "US" ? "Prices in US dollars." : "Prices in Canadian dollars.");
