// Owner dashboard: who signed up, who's on the trial and for how long, who pays.
// The database only answers for emails in public.admins (see supabase.sql), so this page is
// useless to anyone else even though it's public. It shows no names, photos, scans or progress.
import { accountsOn, initAuth, currentUser, isAdmin, adminUsers, mountNavAccount } from "./auth.js";

const root = document.getElementById("admin");
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const DAY = 864e5;
const ago = (t) => {
  if (!t) return "—";
  const d = Math.floor((Date.now() - new Date(t)) / DAY);
  return d <= 0 ? "Today" : d === 1 ? "Yesterday" : d < 30 ? `${d} days ago` : new Date(t).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};
const LABEL = { paying: "Paying", trial: "On trial", code: "Access code", "trial ended": "Trial ended", free: "No trial yet" };
let rows = [], filter = "all", q = "";

function shell(h, p, extra = "") {
  root.innerHTML = `<div class="ad-gate glass"><p class="label">Owner dashboard</p><h1>${h}</h1><p class="muted">${p}</p>${extra}</div>`;
}

async function boot() {
  if (!accountsOn()) return shell("Accounts are off", "Add your Supabase URL and key in config.js first.");
  await initAuth();
  mountNavAccount();
  if (!currentUser()) return shell("Sign in to continue", "This page only opens for the owner's account.", `<a class="btn btn-ink btn-sm" href="account.html?next=admin.html">Sign in</a>`);
  if (!(await isAdmin())) return shell("Not an admin account", `You're signed in as ${esc(currentUser().email)}, which isn't on the admin list. Add it in Supabase &gt; SQL Editor:`,
    `<pre class="ad-sql">insert into public.admins (email) values ('${esc(currentUser().email)}');</pre><button class="btn btn-glass btn-sm" onclick="location.reload()">I've added it, reload</button>`);
  try { rows = await adminUsers(); } catch (e) { return shell("Couldn't load users", esc(e.message)); }
  draw();
}

function stats() {
  const n = (s) => rows.filter((r) => r.status === s).length;
  const week = rows.filter((r) => Date.now() - new Date(r.signed_up) < 7 * DAY).length;
  const active = rows.filter((r) => r.last_seen && Date.now() - new Date(r.last_seen) < 7 * DAY).length;
  return [["Users", rows.length, `${week} new this week`], ["On trial", n("trial"), "7-day free trial"], ["Paying", n("paying"), "Stripe plans"],
    ["Access code", n("code"), "e.g. TRIAL2027"], ["Trial ended", n("trial ended"), "Didn't upgrade yet"], ["Active", active, "Last 7 days"]];
}

function draw() {
  const list = rows.filter((r) => (filter === "all" || r.status === filter) && (!q || r.email?.toLowerCase().includes(q)));
  const chips = [["all", "All"], ["trial", "On trial"], ["paying", "Paying"], ["code", "Access code"], ["trial ended", "Trial ended"], ["free", "No trial yet"]];
  root.innerHTML = `
    <header class="ad-head"><div><p class="label">Owner dashboard</p><h1>Your users</h1>
      <p class="muted">Email, plan and trial only. Names, photos and scan results are never shown here.</p></div>
      <div class="ad-actions"><button class="btn btn-glass btn-sm" data-ad-csv>Download CSV</button><button class="btn btn-ink btn-sm" data-ad-reload>Refresh</button></div></header>
    <div class="ad-stats">${stats().map(([k, v, s]) => `<div class="ad-stat glass"><small>${k}</small><b>${v}</b><span>${s}</span></div>`).join("")}</div>
    <div class="ad-tools">
      <div class="ad-chips">${chips.map(([id, l]) => `<button type="button" data-ad-f="${esc(id)}" aria-pressed="${filter === id}">${l}<i>${id === "all" ? rows.length : rows.filter((r) => r.status === id).length}</i></button>`).join("")}</div>
      <input type="search" placeholder="Search email" value="${esc(q)}" data-ad-q aria-label="Search by email">
    </div>
    <div class="ad-table glass">
      <table>
        <thead><tr><th>Email</th><th>Status</th><th>Trial</th><th>Signed up</th><th>Last active</th></tr></thead>
        <tbody>${list.length ? list.map((r) => `<tr>
          <td data-l="Email"><b>${esc(r.email)}</b>${r.confirmed ? "" : `<small class="ad-warn">Email not confirmed</small>`}</td>
          <td data-l="Status"><span class="ad-pill ad-${esc(r.status.replace(" ", "-"))}">${esc(LABEL[r.status] || r.status)}</span>${r.status === "paying" ? `<small>${esc(r.plan)}</small>` : r.code ? `<small>${esc(r.code)}</small>` : ""}</td>
          <td data-l="Trial">${r.trial_started ? (r.status === "trial" ? `<span class="ad-days"><i style="--p:${(r.trial_days_left / 7) * 100}%"></i>${r.trial_days_left} of 7 days left</span>` : `Started ${ago(r.trial_started)}`) : "—"}</td>
          <td data-l="Signed up">${ago(r.signed_up)}</td>
          <td data-l="Last active">${ago(r.last_seen)}</td></tr>`).join("") : `<tr><td colspan="5" class="muted">No users match.</td></tr>`}</tbody>
      </table>
    </div>`;
  root.querySelectorAll("[data-ad-f]").forEach((b) => b.onclick = () => { filter = b.dataset.adF; draw(); });
  const s = root.querySelector("[data-ad-q]");
  s.oninput = () => { q = s.value.trim().toLowerCase(); const pos = s.selectionStart; draw(); const n = root.querySelector("[data-ad-q]"); n.focus(); n.setSelectionRange(pos, pos); };
  root.querySelector("[data-ad-reload]").onclick = async () => { rows = await adminUsers(); draw(); };
  root.querySelector("[data-ad-csv]").onclick = () => {
    const head = ["email", "status", "plan", "code", "trial_days_left", "signed_up", "trial_started", "last_seen", "confirmed"];
    const cell = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;
    const csv = [head.join(","), ...list.map((r) => head.map((h) => cell(r[h])).join(","))].join("\n");
    const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(new Blob([csv], { type: "text/csv" })), download: "clearsky-users.csv" });
    a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  };
}

boot();
