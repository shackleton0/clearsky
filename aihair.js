// "See your best cut". Locked behind Premium: the user sees their own photo melted into a
// moving, colour-shifted blur with an upgrade card. When premium is on, it calls the server
// function that talks to Google Gemini (the only feature that sends a photo off the device).
import { CONFIG } from "./config.js";
import { region } from "./region.js";
import { scramble } from "./lock.js";
import { hasAccess, accessToken } from "./auth.js";

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);

function toJpeg(img, max = 1024) {
  const w = img.naturalWidth || img.width, h = img.naturalHeight || img.height;
  const k = Math.min(1, max / Math.max(w, h));
  const c = document.createElement("canvas");
  c.width = Math.round(w * k); c.height = Math.round(h * k);
  c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL("image/jpeg", 0.9);
}

// The plan comes from the user's account (auth.js); the database decides it, not the browser.
export function isPremium() {
  return CONFIG.premiumPreview === true || hasAccess();
}

const LOCK = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>`;

export function initAiHair(el, img, rep, lm, r, pref = "neutral") {
  const best = (rep.hairOrder || [])[0] || "";
  const src = toJpeg(img);
  if (pref === "neutral") return chooser(el);
  isPremium() ? unlocked(el, src, best, rep) : locked(el, src, rep);
}

// Cuts are ranked from different lists for men and women, so ask rather than guess.
function chooser(el) {
  el.innerHTML = `
    <div class="ai-choose">
      <p>Which cuts should we rank for you?</p>
      <div><button type="button" class="btn" data-pick="masc">Men's cuts</button><button type="button" class="btn" data-pick="fem">Women's cuts</button></div>
    </div>`;
  el.querySelectorAll("[data-pick]").forEach((b) => b.addEventListener("click", () => {
    document.querySelector(`.segmented button[data-style="${b.dataset.pick}"]`)?.click();
  }));
}

function locked(el, src, rep) {
  const names = (rep.hairOrder || []).slice(0, 2);
  el.innerHTML = `
    <a class="ai-tease" href="pricing.html" target="_blank" rel="noopener" aria-label="See your top cuts with Premium">
      ${names.map((n, i) => `
        <figure>
          <div class="ai-blurimg" style="--tint:${i ? "rgba(120,160,210,.28)" : "rgba(255,200,170,.28)"}"><img src="${src}" alt="" /></div>
          <span class="lock-badge">${LOCK}</span>
          <figcaption><b>#${i + 1}</b><span class="ai-blurname">${esc(scramble(n))}</span></figcaption>
        </figure>`).join("")}
    </a>
    <p class="ai-fine">Your two best cuts, made on your own photo.</p>`;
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
      const token = await accessToken();
      if (!token) throw new Error("sign in first");
      const res = await fetch(CONFIG.hairAiEndpoint, {
        method: "POST", headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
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
