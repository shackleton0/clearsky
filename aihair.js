// "See your best cut". Locked behind Premium: the user sees their own photo melted into a
// moving, colour-shifted blur with an upgrade card. When premium is on, it calls the server
// function that talks to Google Gemini (the only feature that sends a photo off the device).
import { CONFIG } from "./config.js";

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

export function initAiHair(el, img, rep) {
  const best = (rep.hairOrder || [])[0] || "";
  const src = toJpeg(img);
  isPremium() ? unlocked(el, src, best, rep) : locked(el, src);
}

function locked(el, src) {
  const hasUrl = !!CONFIG.upgradeUrl;
  el.innerHTML = `
    <div class="ai-lock">
      <svg class="ai-defs" aria-hidden="true"><filter id="aiMelt" x="-10%" y="-10%" width="120%" height="120%">
        <feTurbulence type="fractalNoise" baseFrequency="0.008 0.012" numOctaves="2" seed="4" result="n">
          <animate attributeName="baseFrequency" dur="14s" values="0.008 0.012;0.012 0.007;0.008 0.012" repeatCount="indefinite"/>
        </feTurbulence>
        <feDisplacementMap in="SourceGraphic" in2="n" scale="70" xChannelSelector="R" yChannelSelector="B"/>
      </filter></svg>
      <img class="ai-lock-photo" src="${src}" alt="" />
      <span class="ai-glow g1"></span><span class="ai-glow g2"></span><span class="ai-glow g3"></span>
      <span class="ai-sheen"></span>
      <div class="ai-card">
        <span class="ai-badge">${LOCK} Premium</span>
        <h4>See yourself with your new haircut</h4>
        <p>A photo-real preview of the cut ranked #1 for your face, on your own photo.</p>
        <a class="ai-upgrade" ${hasUrl ? `href="${esc(CONFIG.upgradeUrl)}"` : 'href="#" data-soon'}>Upgrade to Premium${CONFIG.premiumPrice ? ` · ${esc(CONFIG.premiumPrice)}` : ""}</a>
        <small class="ai-fine">One-time payment. Your photo is only sent when you generate a preview.</small>
      </div>
    </div>`;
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
