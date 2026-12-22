// Daily at 14:00 UTC (9 am Toronto): email everyone whose weekly check-in is due and who asked for
// reminders. Needs these Netlify environment variables:
//   SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY  (Supabase > Project Settings > API; keep the service key secret)
//   RESEND_API_KEY                            (resend.com, free tier is plenty)
//   REMINDER_FROM   e.g. "ClearSky <hello@yourdomain.com>" (a domain verified in Resend)
//   SITE_URL        e.g. "https://shackleton0.github.io/clearsky"
export const config = { schedule: "0 14 * * *" };

export default async () => {
  const { SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY: KEY, RESEND_API_KEY, REMINDER_FROM, SITE_URL } = process.env;
  if (!SUPABASE_URL || !KEY || !RESEND_API_KEY || !REMINDER_FROM || !SITE_URL) return new Response("Missing settings", { status: 500 });
  const rpc = (fn, body = {}) => fetch(`${SUPABASE_URL}/rest/v1/rpc/${fn}`, {
    method: "POST", headers: { apikey: KEY, Authorization: `Bearer ${KEY}`, "Content-Type": "application/json" }, body: JSON.stringify(body),
  });
  const res = await rpc("due_reminders");
  if (!res.ok) return new Response(`Supabase error ${res.status}`, { status: 500 });
  const due = await res.json(), sent = [];
  for (const u of due) {
    const first = String(u.name || "").split(" ")[0] || "there";
    const scan = `${SITE_URL}/start.html#scan`, off = `${SITE_URL}/unsubscribe.html?t=${u.token}`;
    const html = `<div style="font-family:-apple-system,Segoe UI,Helvetica,Arial,sans-serif;max-width:480px;margin:0 auto;color:#0c1a2c">
      <p style="font-size:13px;letter-spacing:.12em;text-transform:uppercase;color:#4f7fae">ClearSky</p>
      <h1 style="font-weight:400;font-size:26px;margin:0 0 12px">Time for your weekly check-in, ${first}.</h1>
      <p style="font-size:16px;line-height:1.5;color:#334">It's been a week. A one-minute rescan shows what changed, and your before and after gets a new photo.</p>
      <p style="font-size:15px;line-height:1.5;color:#334">For a fair score: same spot, same time of day, facing the same window as last time.</p>
      <p style="margin:24px 0"><a href="${scan}" style="background:#0c1a2c;color:#fff;text-decoration:none;padding:14px 24px;border-radius:999px;display:inline-block">Rescan now</a></p>
      <p style="font-size:12px;color:#889">You're getting this because you turned on check-in reminders. <a href="${off}" style="color:#889">Turn off reminders</a>.</p></div>`;
    const r = await fetch("https://api.resend.com/emails", {
      method: "POST", headers: { Authorization: `Bearer ${RESEND_API_KEY}`, "Content-Type": "application/json" },
      body: JSON.stringify({ from: REMINDER_FROM, to: u.email, subject: "Your weekly ClearSky check-in", html, headers: { "List-Unsubscribe": `<${off}>` } }),
    });
    if (r.ok) sent.push(u.id);
  }
  if (sent.length) await rpc("mark_reminded", { ids: sent });
  return new Response(`Sent ${sent.length} of ${due.length}`);
};
