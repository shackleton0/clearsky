// Account page: sign in / create account / forgot password when signed out,
// set a new password after a reset link, and account settings when signed in.
import { CONFIG } from "./config.js";
import {
  accountsOn, initAuth, mountNavAccount, onAuth, currentUser, currentPlan, currentProfile, isRecovering,
  displayName, planLabel, avatarHTML, signUp, signInPassword, signInEmail, signIn, sendPasswordReset,
  signOut, updatePassword, updateEmail, updateName, deleteAccount, redeem,
} from "./auth.js";

const root = document.getElementById("acctRoot");
const params = new URLSearchParams(location.search);
const next = (() => { const n = params.get("next"); return n && /^[\w-]+\.html(\?[\w=&-]+)?(#[\w-]+)?$/.test(n) ? n : null; })();
const nextPlan = (() => { const m = next && next.match(/^checkout\.html\?plan=(\w+)/); return m && (CONFIG.plans || []).find((p) => p.id === m[1]); })();
let view = params.get("mode") === "signup" ? "signup" : "signin";
let lastEmail = "";
let flash = null; // one-time success banner on the dashboard

const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const fmtDate = (d) => d ? new Date(d).toLocaleDateString(undefined, { year: "numeric", month: "long", day: "numeric" }) : "";
const eye = '<svg viewBox="0 0 24 24"><path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
const check = '<svg viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></svg>';

// ---------- Small form helpers ----------
function field({ id, label, type = "text", value = "", auto = "", hint = "", required = true, min = 0 }) {
  const pw = type === "password";
  return `<label class="fld" for="${id}"><span>${label}</span>
    <div class="fld-box"><input id="${id}" name="${id}" type="${type}" value="${esc(value)}" ${auto ? `autocomplete="${auto}"` : ""} ${required ? "required" : ""} ${min ? `minlength="${min}"` : ""} spellcheck="false">
    ${pw ? `<button type="button" class="fld-eye" aria-label="Show password" data-eye="${id}">${eye}</button>` : ""}</div>
    ${hint ? `<small class="fld-hint">${hint}</small>` : ""}</label>`;
}
function strengthHTML(id) {
  return `<div class="pw-meter" data-meter="${id}"><i></i><i></i><i></i><i></i><span>Use 8 or more characters</span></div>`;
}
function scorePw(p) {
  let s = 0;
  if (p.length >= 8) s++;
  if (p.length >= 12) s++;
  if (/[A-Z]/.test(p) && /[a-z]/.test(p)) s++;
  if (/\d/.test(p) && /[^A-Za-z0-9]/.test(p)) s++;
  return p.length < 8 ? Math.min(s, 1) : Math.max(s, 1);
}
function wire(scope) {
  scope.querySelectorAll("[data-eye]").forEach((b) => b.addEventListener("click", () => {
    const i = scope.querySelector("#" + b.dataset.eye), show = i.type === "password";
    i.type = show ? "text" : "password"; b.setAttribute("aria-label", show ? "Hide password" : "Show password"); b.classList.toggle("on", show);
  }));
  scope.querySelectorAll("[data-meter]").forEach((m) => {
    const i = scope.querySelector("#" + m.dataset.meter);
    const words = ["Too short", "Weak", "Okay", "Good", "Strong"];
    i.addEventListener("input", () => {
      const s = i.value ? scorePw(i.value) : 0;
      m.dataset.s = s; m.querySelector("span").textContent = i.value ? words[s] : "Use 8 or more characters";
    });
  });
}
// Runs an async action from a form: disables the button, shows the error or success message.
function action(form, fn, { ok } = {}) {
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const btn = form.querySelector("button[type=submit]"), msg = form.querySelector(".form-msg");
    msg.className = "form-msg"; msg.textContent = "";
    btn.disabled = true; btn.classList.add("busy");
    try {
      const out = await fn(new FormData(form));
      if (ok) { msg.className = "form-msg ok"; msg.innerHTML = typeof ok === "function" ? ok(out) : ok; }
    } catch (x) {
      msg.className = "form-msg err"; msg.textContent = x.message;
    } finally { btn.disabled = false; btn.classList.remove("busy"); }
  });
}
const msgBox = '<p class="form-msg" role="status"></p>';

// ---------- Signed out: sign in / create account / forgot / link sent ----------
function renderAuth() {
  document.title = view === "signup" ? "Clearsky — Create account" : "Clearsky — Sign in";
  const tabs = view === "signin" || view === "signup";
  const google = CONFIG.googleSignIn ? `<button type="button" class="btn btn-glass btn-google" id="gBtn"><svg viewBox="0 0 24 24" aria-hidden="true"><path fill="#4285F4" d="M22.5 12.3c0-.8-.1-1.5-.2-2.3H12v4.3h5.9a5 5 0 0 1-2.2 3.3v2.7h3.6c2.1-1.9 3.2-4.8 3.2-8z"/><path fill="#34A853" d="M12 23c3 0 5.5-1 7.3-2.7l-3.6-2.7c-1 .7-2.2 1.1-3.7 1.1-2.8 0-5.2-1.9-6.1-4.5H2.2v2.8A11 11 0 0 0 12 23z"/><path fill="#FBBC05" d="M5.9 14.2a6.6 6.6 0 0 1 0-4.3V7.1H2.2a11 11 0 0 0 0 9.9z"/><path fill="#EA4335" d="M12 5.4c1.6 0 3 .5 4.1 1.6l3.1-3.1A11 11 0 0 0 2.2 7.1l3.7 2.8C6.8 7.3 9.2 5.4 12 5.4z"/></svg>Continue with Google</button><div class="or"><span>or</span></div>` : "";
  let body = "";
  if (view === "signin") body = `
    <form id="fIn" novalidate>
      ${field({ id: "email", label: "Email", type: "email", value: lastEmail, auto: "email" })}
      ${field({ id: "password", label: "Password", type: "password", auto: "current-password" })}
      <div class="fld-row"><button type="button" class="link" data-go="forgot">Forgot password?</button></div>
      <button class="btn btn-ink btn-block" type="submit">Sign in</button>${msgBox}
    </form>
    <button type="button" class="link center" data-go="magic">Email me a sign-in link instead</button>`;
  if (view === "signup") body = `
    <form id="fUp" novalidate>
      ${field({ id: "name", label: "Name", auto: "name", required: false, hint: "Optional. Shown on your account." })}
      ${field({ id: "email", label: "Email", type: "email", value: lastEmail, auto: "email" })}
      ${field({ id: "password", label: "Password", type: "password", auto: "new-password", min: 8 })}
      ${strengthHTML("password")}
      <button class="btn btn-ink btn-block" type="submit">Create account</button>${msgBox}
      <p class="fine">By creating an account you agree to our <a href="privacy.html">privacy policy</a>.</p>
    </form>`;
  if (view === "forgot") body = `
    <button type="button" class="back" data-go="signin">← Back to sign in</button>
    <h2 class="auth-title">Reset your password</h2>
    <p class="auth-sub">Enter the email you signed up with and we'll send you a link to choose a new password.</p>
    <form id="fForgot" novalidate>
      ${field({ id: "email", label: "Email", type: "email", value: lastEmail, auto: "email" })}
      <button class="btn btn-ink btn-block" type="submit">Send reset link</button>${msgBox}
    </form>`;
  if (view === "magic") body = `
    <button type="button" class="back" data-go="signin">← Back to sign in</button>
    <h2 class="auth-title">Sign in with a link</h2>
    <p class="auth-sub">No password needed. We'll email you a link that signs you in on this device.</p>
    <form id="fMagic" novalidate>
      ${field({ id: "email", label: "Email", type: "email", value: lastEmail, auto: "email" })}
      <button class="btn btn-ink btn-block" type="submit">Email me a link</button>${msgBox}
    </form>`;
  if (view === "sent") body = `
    <div class="sent-ic" aria-hidden="true"><svg viewBox="0 0 24 24"><rect x="3" y="5" width="18" height="14" rx="3"/><path d="M4 7l8 6 8-6"/></svg></div>
    <h2 class="auth-title center">Check your inbox</h2>
    <p class="auth-sub center">We sent an email to <b>${esc(lastEmail)}</b>. Open the link in it on this device to continue${nextPlan ? ` to ${esc(nextPlan.name)} checkout` : ""}. It can take a minute, and sometimes lands in spam.</p>
    <button type="button" class="btn btn-glass btn-block" data-go="signin">Back to sign in</button>`;

  const heads = {
    signin: nextPlan ? ["Welcome back", `Sign in to continue to ${nextPlan.name}.`] : ["Welcome back", "Sign in to see your plan, check-ins and reports."],
    signup: nextPlan ? ["Create your account", `Step 1 of 2. Next, check out ${nextPlan.name} or apply a discount code.`] : ["Create your account", "Free to start. No card needed."],
  };
  const showcase = `
      <aside class="auth-show" aria-hidden="true">
        <div class="show-top"><span class="wordmark light">clear<span>sky</span></span></div>
        <div class="show-mid">
          <h1>${view === "signup" ? "See your skin <br>get better, week <br>by week." : "Pick up where <br>you left off."}</h1>
          <div class="show-card">
            <div class="show-ring"><svg viewBox="0 0 120 120"><circle cx="60" cy="60" r="50"/><circle cx="60" cy="60" r="50" class="fill"/></svg><b>74</b><small>Skin score</small></div>
            <div class="show-info">
              <p class="show-tier">Clear <span>→ target 80</span></p>
              <p class="show-up">+6 since last week</p>
              <div class="show-bars">
                <span><i style="width:68%"></i>Redness</span>
                <span><i style="width:81%"></i>Texture</span>
                <span><i style="width:77%"></i>Oil balance</span>
              </div>
            </div>
          </div>
          <span class="show-badge sb1">New personal best</span>
          <span class="show-badge sb2">3-week streak</span>
        </div>
        <ul class="show-perks">
          <li>${check}Weekly check-ins that adapt to you</li>
          <li>${check}Your plan follows you to any device</li>
          <li>${check}Face scans never leave your device</li>
        </ul>
      </aside>`;
  root.innerHTML = `
    <section class="auth-shell glass ${tabs ? "" : "narrow"}">
      ${showcase}
      <div class="auth-main">
        <div class="auth-card">
          ${tabs ? `<h2 class="auth-title">${heads[view][0]}</h2><p class="auth-sub">${heads[view][1]}</p>${google}` : ""}
          ${body}
          ${view === "signin" ? `<p class="auth-switch">New to Clearsky? <button type="button" class="link" data-go="signup">Create an account</button></p>` : ""}
          ${view === "signup" ? `<p class="auth-switch">Already have an account? <button type="button" class="link" data-go="signin">Sign in</button></p>` : ""}
        </div>
      </div>
    </section>`;
  wire(root);
  root.querySelectorAll("[data-go]").forEach((b) => b.addEventListener("click", () => {
    const e = root.querySelector("#email"); if (e?.value) lastEmail = e.value;
    view = b.dataset.go; renderAuth();
    root.querySelector("input")?.focus();
  }));
  root.querySelector("#gBtn")?.addEventListener("click", () => signIn(next).catch((x) => alert(x.message)));
  const remember = (f) => (lastEmail = String(f.get("email") || "").trim());
  const need = (f, ...keys) => { for (const k of keys) if (!String(f.get(k) || "").trim()) throw new Error(k === "email" ? "Enter your email." : "Enter your password."); };
  const fIn = root.querySelector("#fIn");
  if (fIn) action(fIn, async (f) => { remember(f); need(f, "email", "password"); await signInPassword(f.get("email"), f.get("password")); goNext(); });
  const fUp = root.querySelector("#fUp");
  if (fUp) action(fUp, async (f) => {
    remember(f); need(f, "email", "password");
    if (String(f.get("password")).length < 8) throw new Error("Use a password with at least 8 characters.");
    const r = await signUp(f.get("email"), f.get("password"), f.get("name"), next);
    if (r.needsConfirm) { view = "sent"; renderAuth(); } else goNext();
  });
  const fForgot = root.querySelector("#fForgot");
  if (fForgot) action(fForgot, async (f) => { remember(f); need(f, "email"); await sendPasswordReset(f.get("email")); view = "sent"; renderAuth(); });
  const fMagic = root.querySelector("#fMagic");
  if (fMagic) action(fMagic, async (f) => { remember(f); need(f, "email"); await signInEmail(f.get("email"), next); view = "sent"; renderAuth(); });
}
function goNext() { if (next) location.href = next; }

// ---------- After a reset link: choose a new password ----------
function renderRecovery() {
  document.title = "Clearsky — New password";
  root.innerHTML = `
    <section class="auth-wrap single">
      <div class="auth-card glass">
        <h2 class="auth-title">Choose a new password</h2>
        <p class="auth-sub">For <b>${esc(currentUser()?.email)}</b>. You'll stay signed in on this device.</p>
        <form id="fNew" novalidate>
          ${field({ id: "pw1", label: "New password", type: "password", auto: "new-password", min: 8 })}
          ${strengthHTML("pw1")}
          ${field({ id: "pw2", label: "Confirm new password", type: "password", auto: "new-password", min: 8 })}
          <button class="btn btn-ink btn-block" type="submit">Save new password</button>${msgBox}
        </form>
      </div>
    </section>`;
  wire(root);
  action(root.querySelector("#fNew"), async (f) => {
    const a = String(f.get("pw1")), b = String(f.get("pw2"));
    if (a.length < 8) throw new Error("Use a password with at least 8 characters.");
    if (a !== b) throw new Error("The two passwords don't match.");
    await updatePassword(a);
    params.delete("reset");
    history.replaceState(null, "", location.pathname);
    flash = "Your password has been changed.";
  });
}

// ---------- Signed in: account settings ----------
function renderDashboard() {
  const u = currentUser(), p = currentProfile(), plan = currentPlan(), paid = plan !== "free";
  document.title = "Clearsky — Account";
  const pending = u.new_email ? `<p class="note">Waiting for you to confirm <b>${esc(u.new_email)}</b>. Check both inboxes.</p>` : "";
  const via = paid && p?.coupon ? `Unlocked with code <b>${esc(p.coupon)}</b>${p.plan_since ? ` on ${fmtDate(p.plan_since)}` : ""}.` : paid ? "Active subscription." : "You're on the free plan.";
  root.innerHTML = `
    ${flash ? `<div class="flash" role="status">${check}<span>${esc(flash)}</span><button type="button" aria-label="Dismiss">×</button></div>` : ""}
    <header class="acct-head">
      ${avatarHTML(u, "xl")}
      <div>
        <p class="label">Your account</p>
        <h1>${esc(displayName())}</h1>
        <p class="muted">${esc(u.email)} · Member since ${fmtDate(p?.created_at || u.created_at)}</p>
      </div>
      <span class="plan-pill big ${paid ? "on" : ""}">${planLabel()} plan</span>
    </header>

    <div class="acct-grid">
      <nav class="acct-nav" aria-label="Account sections">
        <a href="#plan">Plan &amp; access</a><a href="#profile">Profile</a><a href="#email">Email</a><a href="#password">Password</a><a href="#sessions">Sign out</a><a href="#danger" class="danger">Delete account</a>
      </nav>
      <div class="acct-cards">
        <section class="set glass" id="plan">
          <div class="set-head"><h3>Plan &amp; access</h3><p class="muted">${via}</p></div>
          ${paid ? `<div class="plan-box on">${check}<div><b>${planLabel()}: every feature unlocked</b><span>Full reports, check-in plans, trend history and AI previews.</span></div><a class="btn btn-ink btn-sm" href="index.html#studio">Start a scan</a></div>`
            : `<div class="plan-box"><div><b>Unlock everything</b><span>Full reports, adaptive weekly plans, your trend history and AI previews.</span></div><a class="btn btn-ink btn-sm" href="pricing.html">See plans</a></div>
               <form id="fCode" class="inline-form" novalidate>
                 ${field({ id: "code", label: "Have an access code?", auto: "off" })}
                 <button class="btn btn-glass" type="submit">Apply code</button>${msgBox}
               </form>`}
        </section>

        <section class="set glass" id="profile">
          <div class="set-head"><h3>Profile</h3><p class="muted">How your name appears on Clearsky.</p></div>
          <form id="fName" class="inline-form" novalidate>
            ${field({ id: "name", label: "Name", value: p?.full_name || u.user_metadata?.full_name || "", auto: "name" })}
            <button class="btn btn-glass" type="submit">Save</button>${msgBox}
          </form>
        </section>

        <section class="set glass" id="email">
          <div class="set-head"><h3>Email</h3><p class="muted">You sign in with <b>${esc(u.email)}</b>.</p></div>
          ${pending}
          <form id="fEmail" class="inline-form" novalidate>
            ${field({ id: "newEmail", label: "New email", type: "email", auto: "email" })}
            <button class="btn btn-glass" type="submit">Change email</button>${msgBox}
          </form>
        </section>

        <section class="set glass" id="password">
          <div class="set-head"><h3>Password</h3><p class="muted">Signed up with an email link? Set a password here so you can sign in either way.</p></div>
          <form id="fPw" novalidate>
            <div class="two">
              <div>${field({ id: "pwA", label: "New password", type: "password", auto: "new-password", min: 8 })}${strengthHTML("pwA")}</div>
              ${field({ id: "pwB", label: "Confirm new password", type: "password", auto: "new-password", min: 8 })}
            </div>
            <button class="btn btn-ink" type="submit">Update password</button>${msgBox}
          </form>
        </section>

        <section class="set glass" id="sessions">
          <div class="set-head"><h3>Sign out</h3><p class="muted">Sign out here, or everywhere you're signed in (other phones, computers and browsers).</p></div>
          <div class="btn-row">
            <button type="button" class="btn btn-glass" id="bOut">Sign out</button>
            <button type="button" class="btn btn-glass" id="bOutAll">Sign out everywhere</button>
          </div>
        </section>

        <section class="set glass danger-zone" id="danger">
          <div class="set-head"><h3>Delete account</h3><p class="muted">Permanently deletes your account, profile and plan. This can't be undone. Check-in scores saved in this browser aren't affected; clear them from a scan report.</p></div>
          <form id="fDel" class="inline-form" novalidate>
            ${field({ id: "confirmDel", label: 'Type DELETE to confirm', auto: "off" })}
            <button class="btn btn-danger" type="submit">Delete my account</button>${msgBox}
          </form>
        </section>
      </div>
    </div>`;
  wire(root);
  root.querySelector(".flash button")?.addEventListener("click", (e) => { flash = null; e.target.closest(".flash").remove(); });

  const fCode = root.querySelector("#fCode");
  if (fCode) action(fCode, async (f) => {
    const r = await redeem(String(f.get("code") || ""));
    if (!r?.ok) throw new Error(r?.error || "That code isn't valid.");
    flash = `Code applied. You now have ${planLabel()}: every feature is unlocked.`;
  });
  action(root.querySelector("#fName"), async (f) => {
    const n = String(f.get("name") || "").trim();
    if (!n) throw new Error("Enter a name.");
    await updateName(n); flash = "Name saved.";
  });
  action(root.querySelector("#fEmail"), async (f) => {
    const e = String(f.get("newEmail") || "").trim();
    if (!e) throw new Error("Enter the new email.");
    if (e.toLowerCase() === (u.email || "").toLowerCase()) throw new Error("That's already your email.");
    await updateEmail(e);
    flash = `Almost done: we sent confirmation links to ${e} and your current email. Open both to finish the change.`;
  });
  action(root.querySelector("#fPw"), async (f) => {
    const a = String(f.get("pwA")), b = String(f.get("pwB"));
    if (a.length < 8) throw new Error("Use a password with at least 8 characters.");
    if (a !== b) throw new Error("The two passwords don't match.");
    await updatePassword(a); flash = "Password updated.";
  });
  root.querySelector("#bOut").addEventListener("click", async () => { await signOut(); location.href = "index.html"; });
  root.querySelector("#bOutAll").addEventListener("click", async () => { await signOut(true); location.href = "index.html"; });
  action(root.querySelector("#fDel"), async (f) => {
    if (String(f.get("confirmDel") || "").trim() !== "DELETE") throw new Error("Type DELETE in capitals to confirm.");
    await deleteAccount(); location.href = "index.html?deleted=1";
  });
}

// ---------- Which screen ----------
function render() {
  if (!accountsOn()) { root.innerHTML = `<div class="acct-loading">Accounts aren't switched on yet.</div>`; return; }
  const u = currentUser();
  if (u && (isRecovering() || params.get("reset") === "1")) return renderRecovery();
  if (u) { if (next && !flash) return goNext(); return renderDashboard(); }
  renderAuth();
}

mountNavAccount();
initAuth().then(() => {
  render();
  // Re-draw on sign in/out from another tab or after an action, but not while someone is typing.
  let last = JSON.stringify([currentUser()?.id, currentPlan(), currentProfile()?.full_name, currentUser()?.email, isRecovering()]);
  onAuth(() => {
    const now = JSON.stringify([currentUser()?.id, currentPlan(), currentProfile()?.full_name, currentUser()?.email, isRecovering()]);
    if (now !== last || flash) { last = now; render(); if (flash) setTimeout(() => (flash = null), 0); }
  });
});
