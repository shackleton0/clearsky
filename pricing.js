import { CONFIG } from "./config.js";
import { localPlan, region } from "./region.js";
import { accountsOn, initAuth, mountNavAccount, onAuth, currentUser, hasAccess, currentPlan, signIn, redeem } from "./auth.js";

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const TICK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';
const el = document.getElementById("plans");

el.innerHTML = (CONFIG.plans || []).map(localPlan).map((p) => `
  <article class="plan-card glass${p.badge ? " featured" : ""}">
    ${p.badge ? `<span class="plan-badge">${esc(p.badge)}</span>` : ""}
    <h3>${esc(p.name)}</h3>
    <p class="plan-price"><b>${esc(p.price)}</b><span>${esc(p.per)}</span></p>
    <p class="plan-sub">${esc(p.note)}</p>
    <ul>${p.features.map((f) => `<li>${TICK}${esc(f)}</li>`).join("")}</ul>
    <a class="btn ${p.badge ? "btn-ink" : ""} plan-cta" ${p.url ? `href="${esc(p.url)}"` : 'href="#" data-soon'}>Choose ${esc(p.name)}</a>
    <small class="plan-msg"></small>
  </article>`).join("");

// Buying needs an account first, so the purchase lands on the right profile.
el.querySelectorAll(".plan-cta").forEach((a) => a.addEventListener("click", (e) => {
  const msg = a.nextElementSibling;
  if (!accountsOn()) { if (a.hasAttribute("data-soon")) { e.preventDefault(); msg.textContent = "Launching soon."; } return; }
  e.preventDefault();
  const user = currentUser();
  if (!user) { signIn(location.href.split("#")[0] + "#account").catch((x) => (msg.textContent = x.message)); return; }
  if (hasAccess()) { msg.textContent = "Already included in your plan."; return; }
  if (a.hasAttribute("data-soon")) { msg.textContent = "Card payments are launching soon. Have a code? Enter it above."; document.getElementById("codeInput")?.focus(); return; }
  // Stripe Payment Links accept these, so the payment can be matched to this account.
  const u = new URL(a.href);
  u.searchParams.set("client_reference_id", user.id);
  if (user.email) u.searchParams.set("prefilled_email", user.email);
  location.href = u.toString();
}));

// Account panel: step 1 sign in with Google, step 2 enter a code (or pick a plan below).
const panel = document.getElementById("account");
function drawPanel() {
  if (!accountsOn()) return;
  panel.hidden = false;
  const user = currentUser();
  if (!user) {
    panel.innerHTML = `<div><p class="label">Step 1</p><h3>Create your account</h3><p class="muted">Sign in with Google so your plan follows you to any device.</p></div>
      <button type="button" class="btn btn-ink" id="gSign">Continue with Google</button>`;
    panel.querySelector("#gSign").onclick = () => signIn(location.href.split("#")[0] + "#account").catch((x) => alert(x.message));
    return;
  }
  if (hasAccess()) {
    const p = currentPlan();
    panel.innerHTML = `<div><p class="label">You're all set</p><h3>${p[0].toUpperCase() + p.slice(1)}: every feature unlocked</h3><p class="muted"></p></div>
      <a class="btn btn-ink" href="index.html#studio">Start a scan</a>`;
    panel.querySelector(".muted").textContent = `Signed in as ${user.email}.`;
    return;
  }
  panel.innerHTML = `<div><p class="label">Step 2</p><h3>Have a code?</h3><p class="muted"></p></div>
    <form class="code-form" id="codeForm"><input id="codeInput" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Enter code" aria-label="Access code" required><button class="btn btn-ink" type="submit">Apply</button><small class="code-msg" role="status"></small></form>`;
  panel.querySelector(".muted").textContent = `Signed in as ${user.email}. Enter a code, or choose a plan below.`;
  const form = panel.querySelector("#codeForm"), msg = form.querySelector(".code-msg");
  form.onsubmit = async (e) => {
    e.preventDefault();
    const btn = form.querySelector("button"); btn.disabled = true; msg.textContent = "Checking…";
    const res = await redeem(form.codeInput.value);
    btn.disabled = false;
    msg.textContent = res?.ok ? "" : res?.error || "That code isn't valid.";
  };
}
if (accountsOn()) {
  mountNavAccount();
  onAuth(drawPanel);
  initAuth().then(drawPanel);
}

const fine = document.querySelector(".pricing-fine");
if (fine) fine.textContent = fine.textContent.replace("Prices in Canadian dollars.", region() === "US" ? "Prices in US dollars." : "Prices in Canadian dollars.");
