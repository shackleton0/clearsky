// Accounts: Google sign-in through Supabase, the user's plan, and access codes.
// The Supabase URL and anon key are public by design; the database rules in supabase.sql
// stop anyone from giving themselves a plan. If they aren't set in config.js, accounts are off.
import { CONFIG } from "./config.js";

const on = !!(CONFIG.supabaseUrl && CONFIG.supabaseAnonKey);
let sb = null, user = null, plan = "free", ready = null;
const subs = new Set();
const emit = () => subs.forEach((f) => { try { f({ user, plan }); } catch (e) { console.error(e); } });

export const accountsOn = () => on;
export const currentUser = () => user;
export const currentPlan = () => plan;
export const hasAccess = () => plan !== "free";
export const onAuth = (f) => { subs.add(f); return () => subs.delete(f); };

async function refresh() {
  const { data } = await sb.auth.getSession();
  user = data.session?.user || null;
  plan = "free";
  if (user) {
    const { data: a, error } = await sb.rpc("my_access");
    if (error) console.error(error); else plan = a?.plan || "free";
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
      sb.auth.onAuthStateChange((ev) => { if (ev !== "INITIAL_SESSION") refresh(); });
      await refresh();
    } catch (e) { console.error("Accounts unavailable", e); }
  })();
  return ready;
}

export async function signIn(next = location.href.split("#")[0]) {
  await initAuth();
  if (!sb) throw new Error("Accounts aren't available right now.");
  await sb.auth.signInWithOAuth({ provider: "google", options: { redirectTo: next } });
}

// Email sign-in: Supabase emails a one-time link; clicking it signs the person in.
export async function signInEmail(email, next = location.href.split("#")[0]) {
  await initAuth();
  if (!sb) throw new Error("Accounts aren't available right now.");
  const { error } = await sb.auth.signInWithOtp({ email: email.trim(), options: { emailRedirectTo: next } });
  if (error) throw new Error(/rate|too many/i.test(error.message) ? "Too many emails sent. Wait a few minutes and try again." : error.message);
}

export async function signOut() {
  await sb?.auth.signOut();
  user = null; plan = "free"; emit();
}

export async function redeem(code) {
  await initAuth();
  if (!user) return { ok: false, error: "Sign in first." };
  const { data, error } = await sb.rpc("redeem_code", { p_code: code });
  if (error) { console.error(error); return { ok: false, error: "Something went wrong. Try again." }; }
  if (data?.ok) await refresh();
  return data;
}

// Account button in the nav, on every page that loads this module.
export function mountNavAccount() {
  if (!on) return;
  const nav = document.getElementById("nav");
  if (!nav || nav.querySelector(".acct")) return;
  const box = document.createElement("div"), end = document.createElement("div"), btn = nav.querySelector(":scope > .btn");
  box.className = "acct"; end.className = "nav-end";
  if (btn) { nav.insertBefore(end, btn); end.append(box, btn); } else nav.append(end), end.append(box);
  const draw = () => {
    if (!user) {
      box.innerHTML = `<button type="button" class="acct-in">Sign in</button>`;
      box.querySelector("button").onclick = () => CONFIG.googleSignIn ? signIn().catch((e) => alert(e.message)) : (location.href = "pricing.html#account");
      return;
    }
    const name = user.user_metadata?.full_name || user.email || "Account";
    const pic = user.user_metadata?.avatar_url;
    box.innerHTML = `<details class="acct-menu"><summary aria-label="Account">${pic ? `<img src="${pic}" alt="" referrerpolicy="no-referrer">` : `<span>${name[0].toUpperCase()}</span>`}</summary>
      <div class="acct-pop"><b></b><small></small><p class="acct-plan"></p>
      ${plan === "free" ? `<a href="pricing.html" class="acct-link">Upgrade or enter a code</a>` : ""}
      <button type="button" class="acct-out">Sign out</button></div></details>`;
    box.querySelector("b").textContent = name;
    box.querySelector("small").textContent = user.email || "";
    box.querySelector(".acct-plan").textContent = plan === "free" ? "Free plan" : `${plan[0].toUpperCase() + plan.slice(1)} plan · every feature unlocked`;
    box.querySelector(".acct-out").onclick = () => signOut();
  };
  onAuth(draw); draw();
}
