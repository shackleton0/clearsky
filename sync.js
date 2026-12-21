// Progress sync: when someone is signed in, their streaks, body habits, program, check-ins, trial and plan
// follow them to any device. Progress photos never sync; they stay on the phone that took them.
// Stored in the account's user metadata as one small compact object ("cs").
import { accountsOn, initAuth, onAuth, currentUser, userData, saveUserData } from "./auth.js";

export const KEYS = {
  days: "clearsky.days.v1", prog: "clearsky.program.v1", trial: "clearsky.trial.v1",
  checkins: "clearsky.checkins.v1", me: "clearsky.me.v1", intake: "clearsky.intake.v1", owned: "clearsky.owned.v1", log: "clearsky.log.v1", body: "clearsky.body.v1", goals: "clearsky.goals.v1",
};
const get = (k) => { try { return JSON.parse(localStorage.getItem(k)); } catch { return null; } };
const put = (k, v) => { try { v == null ? localStorage.removeItem(k) : localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } };
const uniq = (a = [], b = []) => [...new Set([...(a || []), ...(b || [])])];

function local() { const o = {}; for (const [n, k] of Object.entries(KEYS)) o[n] = get(k); return o; }

// Day keys are "YYYY-M-D". Keep the last 90 days so the account stays small.
function mergeDays(a = {}, b = {}) {
  const out = {};
  for (const k of uniq(Object.keys(a || {}), Object.keys(b || {}))) out[k] = { am: uniq(a?.[k]?.am, b?.[k]?.am), pm: uniq(a?.[k]?.pm, b?.[k]?.pm) };
  const cut = Date.now() - 90 * 864e5;
  for (const k of Object.keys(out)) { const [y, m, d] = k.split("-").map(Number); if (new Date(y, m - 1, d).getTime() < cut) delete out[k]; }
  return out;
}
function mergeCheckins(a, b) {
  if (!a?.entries) return b || null; if (!b?.entries) return a;
  const base = a.entries.length >= b.entries.length ? a : b;
  const byT = new Map([...a.entries, ...b.entries].map((e) => [e.t, e]));
  return { ...base, entries: [...byT.values()].sort((x, y) => x.t - y.t).slice(-30) };
}
function mergeProg(a, b) {
  if (!a) return b || null; if (!b) return a;
  if (a.id === b.id && a.start === b.start) return { ...a, done: uniq(a.done, b.done).sort((x, y) => x - y) };
  return a.start >= b.start ? a : b;
}
function mergeTrial(a, b) {
  if (!a) return b || null; if (!b) return a;
  return { start: Math.min(a.start, b.start), bonus: Math.max(a.bonus || 0, b.bonus || 0), shared: !!(a.shared || b.shared), invited: !!(a.invited || b.invited) };
}
function mergeMe(a, b) {
  if (!a) return b || null; if (!b) return a;
  const n = a.at >= b.at ? a : b;
  return { ...n, firstAt: Math.min(a.firstAt || a.at, b.firstAt || b.at) };
}
export function merge(a = {}, b = {}) {
  return {
    days: mergeDays(a.days, b.days), prog: mergeProg(a.prog, b.prog), trial: mergeTrial(a.trial, b.trial),
    checkins: mergeCheckins(a.checkins, b.checkins), me: mergeMe(a.me, b.me), intake: a.intake || b.intake || null,
    owned: (a.owned || b.owned) ? uniq(a.owned, b.owned) : null,
    log: (a.log || b.log) ? Object.fromEntries(uniq(Object.keys(a.log || {}), Object.keys(b.log || {}))
      .map((k) => { const x = a.log?.[k], y = b.log?.[k]; return [k, !x ? y : !y ? x : (x.t || 0) >= (y.t || 0) ? x : y]; })) : null,
    body: (a.body || b.body) ? Object.fromEntries(uniq(Object.keys(a.body || {}), Object.keys(b.body || {}))
      .map((k) => { const x = a.body?.[k], y = b.body?.[k]; return [k, !x ? y : !y ? x : (x.t || 0) >= (y.t || 0) ? x : y]; })) : null,
    goals: !a.goals ? b.goals || null : !b.goals ? a.goals : (a.goals.at || 0) >= (b.goals.at || 0) ? a.goals : b.goals,
  };
}

let busy = false, timer = null, lastSent = "";
export async function pull() {
  if (busy || !accountsOn() || !currentUser()) return;
  busy = true;
  try {
    const remote = userData("cs") || {}, before = JSON.stringify(local());
    const m = merge(local(), remote);
    for (const [n, k] of Object.entries(KEYS)) put(k, m[n]);
    const now = JSON.stringify(m);
    if (now !== before) window.dispatchEvent(new Event("clearsky:synced"));
    if (now !== JSON.stringify(merge({}, remote))) await send(m);
  } catch (e) { console.warn("Sync skipped", e); } finally { busy = false; }
}
async function send(m) {
  const s = JSON.stringify(m);
  if (s === lastSent) return;
  lastSent = s;
  await saveUserData("cs", m);
}
// Call after any local change; it batches changes and saves a few seconds later.
export function pushSoon() {
  if (!accountsOn()) return;
  clearTimeout(timer);
  timer = setTimeout(async () => {
    try { await initAuth(); if (!currentUser()) return; await send(merge(local(), userData("cs") || {})); } catch (e) { console.warn("Sync failed", e); }
  }, 2500);
}
export const syncing = () => accountsOn() && !!currentUser();

if (accountsOn()) {
  let uid = null;
  onAuth(() => { const u = currentUser()?.id || null; if (u && u !== uid) { uid = u; pull(); } if (!u) uid = null; });
  initAuth().then(pull);
}
