// "See your best cut". Locked behind Premium: the user sees their own photo melted into a
// moving, colour-shifted blur with an upgrade card. When premium is on, it calls the server
// function that talks to Google Gemini (the only feature that sends a photo off the device).
import { CONFIG } from "./config.js";
import { makeTryOn, STYLES } from "./tryon.js";

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function toJpeg(img, max = 1024) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.9);
}

// Placeholder: real unlocks must be checked on a server (e.g. a Stripe webhook), never trusted from the browser.
export function isPremium() {
  return CONFIG.premiumPreview === true;
}

const LOCK = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>`;

export function initAiHair(el, img, rep, lm, r) {
  const best = (rep.hairOrder || [])[0] || "";
  const src = toJpeg(img);
  isPremium() ? unlocked(el, src, best, rep) : locked(el, src, img, lm, r, rep);
}

// Teaser: the drawn haircut on their own photo, in flattering soft light, then blurred
// just enough that the shape reads but the detail doesn't.
function teaser(canvas, img, lm, r, rep) {
  const names = STYLES.map((s) => s.name);
  const ranked = (rep.hairOrder || []).find((n) => names.includes(n));
  const st = STYLES.find((s) => s.name === ranked) || STYLES.find((s) => s.id === "sidepart");
  const t = makeTryOn(img, lm, r.colour?.hair?.rgb || [70, 52, 40]);
  const cut = t.render(st.id, "own", true, document.createElement("canvas"));
  const W = cut.width, H = cut.height, T = t.T;
  const x = canvas.getContext("2d");
  canvas.width = W; canvas.height = H;

  // 1. Flattering grade: a touch brighter and warmer
  x.filter = "brightness(1.02) contrast(1.06) saturate(1.06)";
  x.drawImage(cut, 0, 0);
  x.filter = "none";
  // 2. Soft-focus glow, like studio diffusion
  x.globalAlpha = 0.18; x.globalCompositeOperation = "screen"; x.filter = "blur(10px)";
  x.drawImage(cut, 0, 0);
  x.filter = "none"; x.globalAlpha = 1;
  // 3. Warm light on the cheekbones
  x.globalCompositeOperation = "soft-light";
  const faceW = Math.hypot(T[454].x - T[234].x, T[454].y - T[234].y);
  for (const i of [205, 425]) {
    const g = x.createRadialGradient(T[i].x, T[i].y - faceW * 0.04, 0, T[i].x, T[i].y, faceW * 0.22);
    g.addColorStop(0, "rgba(255,170,150,0.55)"); g.addColorStop(1, "rgba(255,170,150,0)");
    x.fillStyle = g; x.fillRect(0, 0, W, H);
  }
  // 4. Gentle key light from above, soft vignette
  const k = x.createRadialGradient(W * 0.5, T[10].y, 0, W * 0.5, T[10].y, H * 0.75);
  k.addColorStop(0, "rgba(255,246,236,0.18)"); k.addColorStop(1, "rgba(0,0,0,0.22)");
  x.fillStyle = k; x.fillRect(0, 0, W, H);
  x.globalCompositeOperation = "source-over";
  // 5. Blur: you can tell it's you with a new cut, but not the detail
  const sharp = document.createElement("canvas"); sharp.width = W; sharp.height = H;
  sharp.getContext("2d").drawImage(canvas, 0, 0);
  // crop to the same framing as their photo: head and shoulders, 4:5
  const cw = 500, ch = 625, sx = W / 2 - cw / 2, sy = 120;
  canvas.width = cw; canvas.height = ch;
  x.filter = "blur(11px)";
  x.drawImage(sharp, sx - 8, sy - 10, cw + 16, ch + 20, 0, 0, cw, ch);
  x.filter = "none";
  return st.name;
}

function locked(el, src, img, lm, r, rep) {
  const hasUrl = !!CONFIG.upgradeUrl;
  el.innerHTML = `
    <div class="ai-pair">
      <figure><img src="${src}" alt="Your photo" /><figcaption>You now</figcaption></figure>
      <figure class="ai-teaser">
        <canvas aria-label="Locked preview of your new haircut"></canvas>
        <div class="ai-card">
          <span class="ai-badge">${LOCK} Premium</span>
          <h4>Your new cut is ready</h4>
          <a class="ai-upgrade" ${hasUrl ? `href="${esc(CONFIG.upgradeUrl)}"` : 'href="#" data-soon'}>Unlock${CONFIG.premiumPrice ? ` · ${esc(CONFIG.premiumPrice)}` : ""}</a>
        </div>
        <figcaption class="ai-teaser-cap">Your #1 cut</figcaption>
      </figure>
    </div>
    <p class="ai-fine">One-time payment. Unlock to see it sharp, generated on your own photo.</p>`;
  const cv = el.querySelector(".ai-teaser canvas");
  setTimeout(() => {
    try { const name = teaser(cv, img, lm, r, rep); void name; }
    catch (e) { console.error(e); cv.getContext("2d"); }
  }, 30);
  const a = el.querySelector("[data-soon]");
  if (a) a.addEventListener("click", (e) => { e.preventDefault(); el.querySelector(".ai-fine").textContent = "Premium launches soon."; });
}

function unlocked(el, src, best, rep) {
  const ready = !!CONFIG.hairAiEndpoint;
  el.innerHTML = `
    <div class="ai-open">
      <div class="ai-pair">
        <figure><img src="${src}" alt="Your photo" /><figcaption>You now</figcaption></figure>
        <figure class="ai-out" id="aiOut"><div class="ai-empty">Your preview appears here</div><figcaption>${esc(best)}</figcaption></figure>
      </div>
      <div class="ai-bar">
        <label class="ai-consent"><input type="checkbox" id="aiConsent" ${ready ? "" : "disabled"} /> <span>Send this photo to Google Gemini to make the preview. It isn't stored by Clearsky.</span></label>
        <button type="button" class="btn btn-ink" id="aiGo" disabled>${ready ? "Generate" : "Coming soon"}</button>
      </div>
      <p class="ai-status" id="aiStatus"></p>
    </div>`;
  const go = el.querySelector("#aiGo"), consent = el.querySelector("#aiConsent"), status = el.querySelector("#aiStatus"), out = el.querySelector("#aiOut");
  const sync = () => { go.disabled = !ready || !consent.checked; };
  consent.addEventListener("change", sync);
  go.addEventListener("click", async () => {
    go.disabled = true; out.classList.add("busy"); status.textContent = "Generating…";
    try {
      const res = await fetch(CONFIG.hairAiEndpoint, {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: src.split(",")[1], mime: "image/jpeg", style: best, shape: rep.shape?.name || "" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.image) throw new Error(data.error || `Request failed (${res.status})`);
      out.querySelector(".ai-empty, img")?.remove();
      const im = new Image(); im.alt = `You with a ${best}`; im.src = `data:${data.mime || "image/png"};base64,${data.image}`;
      out.prepend(im);
      status.textContent = "AI-generated. Real results depend on your hair type and your barber.";
    } catch (e) { status.textContent = `Couldn't make the preview: ${e.message}`; }
    finally { out.classList.remove("busy"); sync(); }
  });
}
