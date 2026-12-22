// Accounts through Supabase: email + password, email sign-in links, password reset, profile,
// plan and access codes. The Supabase URL and publishable key are public by design; the database
// rules in supabase.sql stop anyone from giving themselves a plan. Empty config = accounts off.
import { CONFIG } from "./config.js";

const on = !!(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey);
let sb = null, user = null, plan = "free", profile = null, recovering = false, ready = null;
const subs = new Set();
const emit = () => subs.forEach((f) => { try { f({ user, plan, profile, recovering }); } catch (e) { console.error(e); } });
const base = () => location.href.split("#")[0].split("?")[0].replace(/[^/]*$/, "");

export const accountsOn = () => on;
export const currentUser = () => user;
export const currentPlan = () => plan;
export const currentProfile = () => profile;
export const isRecovering = () => recovering;
export const hasAccess = () => plan !== "free";
// Small per-user data (progress sync) lives in the account's user metadata: no extra table needed.
export const userData = (k) => user?.user_metadata?.[k];
export async function saveUserData(k, v) {
  const c = await client();
  const { data, error } = await c.auth.updateUser({ data: { [k]: v } });
  if (error) throw error;
  if (data?.user) user = data.user;
}
export const onAuth = (f) => { subs.add(f); return () => subs.delete(f); };
export const displayName = (u = user) => profile?.full_name || u?.user_metadata?.full_name || (u?.email || "").split("@")[0] || "Account";
export const planLabel = (p = plan) => (p === "free" ? "Free" : p[0].toUpperCase() + p.slice(1));

// Plain-language versions of Supabase's error messages.
function friendly(error) {
  const m = error?.message || String(error || "");
  if (/invalid login credentials/i.test(m)) return "That email and password don't match. Try again, or reset your password.";
  if (/email not confirmed/i.test(m)) return "Confirm your email first: open the link we sent you. Can't find it? Check spam, or use \"Email me a sign-in link\".";
  if (/already registered|already been registered|user already exists/i.test(m)) return "There's already an account with that email. Sign in instead.";
  if (/rate limit|too many|security purposes/i.test(m)) return "Too many attempts. Wait a minute and try again.";
  if (/password should be at least|weak/i.test(m)) return "Use a password with at least 8 characters.";
  if (/same password|different from the old/i.test(m)) return "Your new password has to be different from your current one.";
  if (/unable to validate email|invalid email|email address .* invalid/i.test(m)) return "That email address doesn't look right.";
  if (/reauthentication|recent login/i.test(m)) return "For security, sign out and sign back in, then try again.";
  if (/network|failed to fetch/i.test(m)) return "Can't reach the server. Check your connection and try again.";
  return m || "Something went wrong. Try again.";
}
const fail = (e) => { throw new Error(friendly(e)); };

async function refresh() {
  const { data } = await sb.auth.getSession();
  user = data.session?.user || null;
  plan = "free"; profile = null;
  if (user) {
    const [a, p] = await Promise.all([sb.rpc("my_access"), sb.from("profiles").select("*").eq("id", user.id).maybeSingle()]);
    if (a.error) console.error(a.error); else plan = a.data?.plan || "free";
    if (!p.error) profile = p.data;
  }
  emit();
}

export function initAuth() {
  if (!on) return Promise.resolve();
  if (ready) return ready;
  ready = (async () => {
    try {
      const { createClient } = await import("https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm");
      sb = createClient(CONFIG.supabaseUrl, CONFIG.supabaseAnonKey);
      sb.auth.onAuthStateChange((ev) => {
        if (ev === "PASSWORD_RECOVERY") recovering = true;
        if (ev !== "INITIAL_SESSION") setTimeout(refresh, 0); // never call Supabase inside its own callback
      });
      await refresh();
    } catch (e) { console.error("Accounts unavailable", e); }
  })();
  return ready;
}
const client = async () => { await initAuth(); if (!sb) throw new Error("Accounts aren't available right now. Refresh and try again."); return sb; };

// ---------- Sign in / sign up ----------
const backTo = (next) => base() + "account.html" + (next ? "?next=" + encodeURIComponent(next) : "");
export async function signUp(email, password, name, next) {
  const s = await client();
  const { data, error } = await s.auth.signUp({ email: email.trim(), password, options: { data: { full_name: name?.trim() || undefined }, emailRedirectTo: backTo(next) } });
  if (error) fail(error);
  if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) throw new Error(friendly({ message: "already registered" }));
  return { needsConfirm: !data.session };
}
export async function signInPassword(email, password) {
  const s = await client();
  const { error } = await s.auth.signInWithPassword({ email: email.trim(), password });
  if (error) fail(error);
  await refresh();
}
export async function signInEmail(email, next) {
  const s = await client();
  const { error } = await s.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: backTo(next) } });
  if (error) fail(error);
}
export async function signIn(next) { // Google
  const s = await client();
  const { error } = await s.auth.signInWithOAuth({ provider: "google", options: { redirectTo: backTo(next) } });
  if (error) fail(error);
}
export async function sendPasswordReset(email) {
  const s = await client();
  const { error } = await s.auth.resetPasswordForEmail(email.trim(), { redirectTo: base() + "account.html?reset=1" });
  if (error) fail(error);
}
export async function signOut(everywhere = false) {
  const s = await client();
  await s.auth.signOut({ scope: everywhere ? "global" : "local" });
  user = null; plan = "free"; profile = null; recovering = false; emit();
}

// ---------- Account settings ----------
export async function updatePassword(password) {
  const s = await client();
  const { error } = await s.auth.updateUser({ password });
  if (error) fail(error);
  recovering = false; emit();
}
export async function updateEmail(email) {
  const s = await client();
  const { error } = await s.auth.updateUser({ email: email.trim() }, { emailRedirectTo: base() + "account.html" });
  if (error) fail(error);
}
export async function updateName(name) {
  const s = await client();
  const n = name.trim().slice(0, 80);
  const [a, b] = await Promise.all([s.auth.updateUser({ data: { full_name: n } }), s.rpc("update_my_name", { p_name: n })]);
  if (a.error) fail(a.error);
  if (b.error) fail(b.error);
  await refresh();
}
export async function deleteAccount() {
  const s = await client();
  const { error } = await s.rpc("delete_my_account");
  if (error) fail(error);
  await s.auth.signOut({ scope: "local" });
  user = null; plan = "free"; profile = null; emit();
}
export async function redeem(code) {
  const s = await client();
  if (!user) return { ok: false, error: "Sign in first." };
  const { data, error } = await s.rpc("redeem_code", { p_code: code });
  if (error) { console.error(error); return { ok: false, error: "Something went wrong. Try again." }; }
  if (data?.ok) await refresh();
  return data;
}

// ---------- Account menu in the nav, on every page that loads this module ----------
const icon = {
  user: '<svg viewBox="0 0 24 24"><circle cx="12" cy="8" r="4"/><path d="M4 21c1.5-4 4.5-6 8-6s6.5 2 8 6"/></svg>',
  star: '<svg viewBox="0 0 24 24"><path d="M12 3l2.6 5.6 6.1.7-4.5 4.2 1.2 6L12 16.6 6.6 19.5l1.2-6-4.5-4.2 6.1-.7z"/></svg>',
  out: '<svg viewBox="0 0 24 24"><path d="M15 4h3a2 2 0 0 1 2 2v12a2 2 0 0 1-2 2h-3M10 17l5-5-5-5M15 12H4"/></svg>',
};
export function avatarHTML(u = user, size = "") {
  const pic = u?.user_metadata?.avatar_url;
  const ch = displayName(u).trim()[0]?.toUpperCase() || "?";
  return `<span class="avatar ${size}">${pic ? `<img src="${pic}" alt="" referrerpolicy="no-referrer">` : ch}</span>`;
}
export function mountNavAccount() {
  if (!on) return;
  const nav = document.getElementById("nav");
  if (!nav || nav.querySelector(".acct")) return;
  const box = document.createElement("div"), end = document.createElement("div"), btn = nav.querySelector(":scope > .btn");
  box.className = "acct"; end.className = "nav-end";
  if (btn) { nav.insertBefore(end, btn); end.append(btn, box); } else nav.append(end), end.append(box);
  const draw = () => {
    if (!user) { box.innerHTML = `<a class="acct-in" href="account.html">Sign in</a>`; return; }
    const first = displayName().split(/[\s.]+/)[0];
    box.innerHTML = `<details class="acct-menu"><summary aria-label="Account menu">${avatarHTML()}<span class="acct-name"></span><svg class="chev" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6"/></svg></summary>
      <div class="acct-pop" role="menu">
        <div class="acct-who">${avatarHTML(user, "lg")}<div><b></b><small></small></div></div>
        <span class="plan-pill ${plan === "free" ? "" : "on"}">${planLabel()} plan</span>
        <div class="acct-links">
          <a href="account.html" role="menuitem">${icon.user}Account settings</a>
          <a href="pricing.html" role="menuitem">${icon.star}${plan === "free" ? "Upgrade or enter a code" : "Plans"}</a>
          <button type="button" class="acct-out" role="menuitem">${icon.out}Sign out</button>
        </div>
      </div></details>`;
    box.querySelector(".acct-name").textContent = first.charAt(0).toUpperCase() + first.slice(1);
    box.querySelector(".acct-who b").textContent = displayName();
    box.querySelector(".acct-who small").textContent = user.email || "";
    box.querySelector(".acct-out").onclick = async () => { await signOut(); if (/account\.html/.test(location.pathname)) location.reload(); };
    const d = box.querySelector("details");
    document.addEventListener("click", (e) => { if (d.open && !d.contains(e.target)) d.open = false; });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") d.open = false; });
  };
  onAuth(draw); draw();
}

// ---------- Trial (needs an account) and owner dashboard ----------
// Starts the 7-day trial on first use and returns when it began. Null if not signed in.
export async function startTrial() {
  const s = await client();
  if (!user) return null;
  const { data, error } = await s.rpc("start_trial");
  if (error) { console.error(error); return null; }
  return data?.trial_started_at ? new Date(data.trial_started_at).getTime() : null;
}
export async function isAdmin() {
  const s = await client();
  if (!user) return false;
  const { data, error } = await s.rpc("is_admin");
  return !error && data === true;
}
export async function adminUsers() {
  const s = await client();
  const { data, error } = await s.rpc("admin_users");
  if (error) fail(error);
  return data || [];
}

// ---------- Private photo backup (opt-in) ----------
// Progress photos normally live only on this phone. With backup on, they're also kept in a private
// storage folder only this account can read (Supabase Storage, bucket "progress", folder = user id).
export async function photoBackup() {
  const s = await client();
  if (!user) return null;
  const dir = user.id, B = s.storage.from("progress");
  return {
    async list() { const { data, error } = await B.list(dir, { limit: 500 }); if (error) throw error; return (data || []).map((f) => f.name); },
    async put(name, blob) { const { error } = await B.upload(`${dir}/${name}`, blob, { contentType: "image/jpeg", upsert: true }); if (error) throw error; },
    async get(name) { const { data, error } = await B.download(`${dir}/${name}`); if (error) throw error; return data; },
    async remove(name) { await B.remove([`${dir}/${name}`]); },
  };
}

// ---------- Weekly check-in reminder email (opt-in) ----------
export async function setReminder(on, nextAt) {
  const s = await client();
  if (!user) return false;
  const { error } = await s.rpc("set_checkin_reminder", { enable: on, next_at: nextAt ? new Date(nextAt).toISOString() : null });
  if (error) { console.error(error); return false; }
  return true;
}
export const reminderOn = () => !!profile?.remind_checkin;
