// Checkout: after choosing a plan (and signing up if needed), review the plan and apply a
// discount code. TRIAL2027-style codes unlock the plan straight away; otherwise pay with Stripe.
import { CONFIG } from "./config.js";
import { localPlan, region } from "./region.js";
import { accountsOn, initAuth, mountNavAccount, onAuth, currentUser, currentPlan, hasAccess, planLabel, redeem } from "./auth.js";

const root = document.getElementById("coRoot");
const plans = (CONFIG.plans || []).map(localPlan);
const params = new URLSearchParams(location.search);
let plan = plans.find((p) => p.id === params.get("plan")) || plans.find((p) => p.badge) || plans[0];
let done = null; // plan name unlocked by a code on this visit

const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const TICK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';
const check = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';
const lock = '<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>';
const tag = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M3 12V4h8l10 10-8 8z"/><circle cx="7.5" cy="8.5" r="1.5"/></svg>';
const steps = (n) => `<ol class="co-steps"><li class="done">${check}Account</li><li class="${n >= 2 ? "on" : ""}">${n > 2 ? check : "<span>2</span>"}Checkout</li><li class="${n >= 3 ? "on done" : ""}">${n >= 3 ? check : "<span>3</span>"}Done</li></ol>`;

function render() {
  const u = currentUser();
  if (!u) { location.replace(`account.html?mode=signup&next=${encodeURIComponent("checkout.html?plan=" + plan.id)}`); return; }

  // Unlocked (by a code just now, or already on a plan)
  if (done || hasAccess()) {
    const name = done || planLabel(currentPlan());
    document.title = "Clearsky — You're all set";
    root.innerHTML = `
      ${steps(3)}
      <section class="co-done glass">
        <div class="co-done-ic">${check}</div>
        <p class="label">${done ? "Code applied" : "Already unlocked"}</p>
        <h1>${esc(name)}: every feature<br>is unlocked.</h1>
        <p class="muted">${done ? `You're on ${esc(name)} for free until the offer ends. No card was charged.` : `Your account (${esc(u.email)}) already has ${esc(name)}. Nothing to pay.`}</p>
        <div class="btn-row center"><a class="btn btn-ink" href="start.html#scan">Start a scan</a><a class="btn btn-glass" href="account.html">View my account</a></div>
      </section>`;
    return;
  }

  document.title = `Clearsky — Checkout: ${plan.name}`;
  const paid = !!plan.url;
  root.innerHTML = `
    ${steps(2)}
    <div class="co-grid">
      <section class="co-summary glass">
        <p class="label">Your plan</p>
        <div class="co-plan-pick" role="radiogroup" aria-label="Choose a plan">
          ${plans.map((p) => `<button type="button" role="radio" aria-checked="${p.id === plan.id}" data-plan="${p.id}"><b>${esc(p.name)}</b><span>${esc(p.price)}<small>${esc(p.per)}</small></span>${p.badge ? `<em>${esc(p.badge)}</em>` : ""}</button>`).join("")}
        </div>
        <h2>${esc(plan.name)}</h2>
        <p class="muted">${esc(plan.note)}</p>
        <ul class="co-feats">${plan.features.map((f) => `<li>${TICK}${esc(f)}</li>`).join("")}</ul>
      </section>

      <section class="co-pay glass">
        <h3>Order summary</h3>
        <dl class="co-lines">
          <div><dt>Clearsky ${esc(plan.name)}</dt><dd>${esc(plan.price)}</dd></div>
          <div class="co-total"><dt>Due today</dt><dd>${esc(plan.price)}</dd></div>
        </dl>

        <form id="coCode" class="co-code" novalidate>
          <label for="code">${tag}Discount code</label>
          <div class="co-code-row">
            <input id="code" name="code" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="Enter code">
            <button class="btn btn-glass" type="submit">Apply</button>
          </div>
          <p class="form-msg" role="status"></p>
        </form>

        <button type="button" class="btn btn-ink btn-block" id="coPay" ${paid ? "" : "disabled"}>${lock}${paid ? `Continue to payment` : "Card payments coming soon"}</button>
        <p class="co-fine">${paid ? `Secure payment by Stripe. Billed ${plan.cycle || "monthly"} in ${region() === "US" ? "US" : "Canadian"} dollars. Renews automatically until you cancel, and you can cancel anytime. Under 18? Ask a parent before you subscribe. By continuing you agree to the <a href="terms.html">Terms</a>, including the <a href="terms.html#refunds">14-day refund policy</a>, and the <a href="privacy.html">Privacy policy</a>.` : "Card payments aren't open yet. Have a discount code? Apply it above to unlock your plan now."}</p>
        <p class="co-who">Signed in as <b>${esc(u.email)}</b> · <a href="pricing.html">Back to plans</a></p>
      </section>
    </div>`;

  root.querySelectorAll("[data-plan]").forEach((b) => b.addEventListener("click", () => {
    plan = plans.find((p) => p.id === b.dataset.plan);
    history.replaceState(null, "", `checkout.html?plan=${plan.id}`);
    render();
  }));
  const form = root.querySelector("#coCode"), msg = form.querySelector(".form-msg");
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const code = form.code.value.trim(), btn = form.querySelector("button");
    msg.className = "form-msg"; msg.textContent = "";
    if (!code) { msg.className = "form-msg err"; msg.textContent = "Enter a code."; return; }
    btn.disabled = true; btn.classList.add("busy");
    const r = await redeem(code);
    btn.disabled = false; btn.classList.remove("busy");
    if (!r?.ok) { msg.className = "form-msg err"; msg.textContent = r?.error || "That code isn't valid."; return; }
    done = planLabel(r.plan || currentPlan());
    render();
  });
  root.querySelector("#coPay").addEventListener("click", () => {
    if (!plan.url) return;
    const url = new URL(plan.url); // Stripe Payment Link: match the payment to this account
    url.searchParams.set("client_reference_id", u.id);
    if (u.email) url.searchParams.set("prefilled_email", u.email);
    location.href = url.toString();
  });
}

mountNavAccount();
if (!accountsOn()) root.innerHTML = `<div class="acct-loading">Checkout isn't available yet.</div>`;
else initAuth().then(() => { render(); onAuth(() => { if (!document.activeElement?.matches("input")) render(); }); });
