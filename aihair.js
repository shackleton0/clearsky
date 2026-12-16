// "See your best cut": sends the photo to a server function that calls Google Gemini.
// This is the only feature that sends a photo off the device, and only after the user ticks consent.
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

export function initAiHair(el, img, rep) {
  const ready = !!CONFIG.hairAiEndpoint;
  const cuts = (rep.hairOrder || []).slice(0, 3);
  let pick = cuts[0];
  const src = toJpeg(img);

  el.innerHTML = `
    <div class="ai-side">
      <p class="label">Ranked for your face</p>
      <div class="ai-cuts">${cuts.map((c, i) => `<button type="button" class="ai-cut${i ? "" : " on"}" data-cut="${esc(c)}"><span>#${i + 1}</span>${esc(c)}</button>`).join("")}</div>
      <label class="ai-consent"><input type="checkbox" id="aiConsent" ${ready ? "" : "disabled"} /> <span>Send this photo to Google Gemini to make the preview. It's the only Clearsky feature that leaves your device, and the photo isn't stored by Clearsky.</span></label>
      <button type="button" class="btn btn-ink ai-go" id="aiGo" disabled>${ready ? "Generate preview" : "Coming soon"}</button>
      <p class="ai-status" id="aiStatus">${ready ? "Takes about 10 seconds." : "The AI preview isn't switched on yet."}</p>
    </div>
    <div class="ai-pair">
      <figure><img src="${src}" alt="Your photo" /><figcaption>You now</figcaption></figure>
      <figure class="ai-out" id="aiOut"><div class="ai-empty">${ready ? "Your preview appears here" : "Coming soon"}</div><figcaption id="aiCap">${esc(pick || "")}</figcaption></figure>
    </div>`;

  const go = el.querySelector("#aiGo"), consent = el.querySelector("#aiConsent"), status = el.querySelector("#aiStatus");
  const out = el.querySelector("#aiOut"), cap = el.querySelector("#aiCap");
  const sync = () => { go.disabled = !ready || !consent.checked; };
  consent.addEventListener("change", sync);

  el.querySelectorAll(".ai-cut").forEach((b) => b.addEventListener("click", () => {
    el.querySelectorAll(".ai-cut").forEach((x) => x.classList.toggle("on", x === b));
    pick = b.dataset.cut; cap.textContent = pick;
  }));

  go.addEventListener("click", async () => {
    if (!ready || !consent.checked) return;
    go.disabled = true; out.classList.add("busy"); status.textContent = "Generating…";
    try {
      const res = await fetch(CONFIG.hairAiEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ image: src.split(",")[1], mime: "image/jpeg", style: pick, shape: rep.shape?.name || "" }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data.image) throw new Error(data.error || `Request failed (${res.status})`);
      out.querySelector(".ai-empty, img")?.remove();
      const im = new Image(); im.alt = `You with a ${pick}`; im.src = `data:${data.mime || "image/png"};base64,${data.image}`;
      out.prepend(im);
      status.textContent = "AI-generated. Real results depend on your hair type and your barber.";
    } catch (e) {
      status.textContent = `Couldn't make the preview: ${e.message}`;
    } finally {
      out.classList.remove("busy"); sync();
    }
  });
}
