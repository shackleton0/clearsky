// Sharing: a story-sized results card (no photo, ever) and the invite-a-friend link.
const SITE = "https://shackleton0.github.io/clearsky/";

function wrap(ctx, text, x, y, max, lh) {
  const words = String(text).split(" "); let line = "", n = 0;
  for (const w of words) {
    const t = line ? line + " " + w : w;
    if (ctx.measureText(t).width > max && line) { ctx.fillText(line, x, y + n * lh); line = w; n++; } else line = t;
  }
  ctx.fillText(line, x, y + n * lh); return n + 1;
}

// 1080×1920, sized for TikTok / Instagram stories.
export async function storyCard(rep) {
  await document.fonts?.ready;
  const W = 1080, H = 1920, c = Object.assign(document.createElement("canvas"), { width: W, height: H }), x = c.getContext("2d");
  const g = x.createLinearGradient(0, 0, 0, H); g.addColorStop(0, "#f7fbff"); g.addColorStop(.55, "#e2eefa"); g.addColorStop(1, "#cfe2f6");
  x.fillStyle = g; x.fillRect(0, 0, W, H);
  const F = (w, s) => `${w} ${s}px "Hanken Grotesk", system-ui, sans-serif`;
  x.textBaseline = "alphabetic";
  x.font = F(400, 52); x.fillStyle = "#0c1a2c"; x.fillText("clear", 96, 170); const cw = x.measureText("clear").width;
  x.font = F(300, 52); x.fillStyle = "#5b97d8"; x.fillText("sky", 96 + cw, 170);
  x.font = F(300, 132); x.fillStyle = "#0c1a2c"; x.fillText("My results", 90, 390);

  const card = (y, h) => { x.save(); x.shadowColor = "rgba(40,90,150,.18)"; x.shadowBlur = 50; x.shadowOffsetY = 20; x.fillStyle = "#fff"; x.beginPath(); x.roundRect(80, y, W - 160, h, 48); x.fill(); x.restore(); };
  const label = (t, y) => { x.font = F(500, 30); x.fillStyle = "#4f7fae"; x.letterSpacing = "5px"; x.fillText(t.toUpperCase(), 140, y); x.letterSpacing = "0px"; };

  card(470, 300); label("Face shape", 560); x.font = F(300, 110); x.fillStyle = "#0c1a2c"; x.fillText(rep.shape.name, 136, 700);
  card(810, 360); label("My best cut", 900); x.font = F(400, 66); x.fillStyle = "#0c1a2c"; wrap(x, rep.hairOrder?.[0] || "—", 140, 990, W - 280, 80);
  card(1210, 330); label("My colours", 1300);
  (rep.colour.palette || []).slice(0, 5).forEach((p, i) => {
    const cx = 190 + i * 175; x.fillStyle = p.hex; x.beginPath(); x.arc(cx, 1400, 56, 0, Math.PI * 2); x.fill();
    x.font = F(400, 26); x.fillStyle = "#3b4d63"; x.textAlign = "center"; wrap(x, p.name, cx, 1495, 160, 30); x.textAlign = "left";
  });
  x.font = F(400, 40); x.fillStyle = "#3b4d63"; x.fillText("Get yours free, from one selfie:", 96, 1700);
  x.font = F(500, 44); x.fillStyle = "#3f7fc4"; x.fillText(SITE.replace("https://", "").replace(/\/$/, ""), 96, 1765);
  return new Promise((r) => c.toBlob(r, "image/png"));
}

export async function shareResults(rep, btn) {
  const blob = await storyCard(rep), file = new File([blob], "clearsky-results.png", { type: "image/png" });
  try {
    if (navigator.canShare?.({ files: [file] })) { await navigator.share({ files: [file], title: "My Clearsky results" }); return; }
  } catch (e) { if (e?.name === "AbortError") return; }
  const a = Object.assign(document.createElement("a"), { href: URL.createObjectURL(blob), download: "clearsky-results.png" });
  document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  if (btn) { const t = btn.textContent; btn.textContent = "Saved to downloads"; setTimeout(() => (btn.textContent = t), 2000); }
}

// Returns true once the link has actually been shared or copied.
export async function shareInvite() {
  const url = SITE + "start.html?invite=1";
  const text = "Free face scan that tells you the haircut that suits your face and a skincare routine. Takes a minute:";
  try { if (navigator.share) { await navigator.share({ title: "Clearsky", text, url }); return true; } }
  catch (e) { if (e?.name === "AbortError") return false; }
  try { await navigator.clipboard.writeText(`${text} ${url}`); return "copied"; } catch { return false; }
}
