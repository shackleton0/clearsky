// "Get the app" sheet: one tap to install where the browser allows it, otherwise the exact steps
// for this device. Used on the landing page and right after someone's first scan.
import { onInstallable, isStandalone, isIOS } from "./pwa.js";

let installEv = null;
onInstallable((e) => (installEv = e));
const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const SITE = "shackleton0.github.io/clearsky";
const SHARE = '<i class="ico-share"><svg viewBox="0 0 16 16"><path d="M8 10V2M5 5l3-3 3 3M3 8v5h10V8"/></svg></i>';

function steps() {
  if (isIOS()) return ["iPhone", [["Open this page in Safari", "If you're in Instagram or TikTok, tap ··· and choose Open in browser."], [`Tap Share ${SHARE}`, "At the bottom of the screen."], ["Tap Add to Home Screen", "Scroll down the menu if you don't see it, then tap Add."]]];
  if (/android/i.test(navigator.userAgent)) return ["Android", [["Open this page in Chrome", "If you're in Instagram or TikTok, tap ⋮ and choose Open in Chrome."], ["Tap the ⋮ menu", "Top right corner."], ["Tap Install app", 'Some phones say "Add to Home screen".']]];
  return ["your phone", [["Open Clearsky on your phone", `Type ${SITE} in your phone's browser.`], ["Add it to your home screen", "iPhone: Share → Add to Home Screen. Android: ⋮ → Install app."], ["Or install it here", "In Chrome or Edge, click the install icon at the right of the address bar."]]];
}

export function openAppSheet({ title = "Get the Clearsky app", lead = "Your routine, streak and daily forecast, one tap from your home screen. Free, and no app store needed." } = {}) {
  if (isStandalone()) return;
  const wrap = document.getElementById("appSheet") || Object.assign(document.body.appendChild(document.createElement("div")), { id: "appSheet", className: "sheet-wrap" });
  const [where, list] = steps();
  wrap.innerHTML = `<div class="sheet-bg" data-x></div>
    <section class="sheet" role="dialog" aria-modal="true" aria-label="${esc(title)}">
      <i class="sheet-grab" aria-hidden="true"></i>
      <div class="sheet-head"><img src="icons/icon-192.png" alt="" width="56" height="56"><div><h2>${esc(title)}</h2><p>${esc(lead)}</p></div></div>
      ${installEv ? `<button type="button" class="btn btn-ink sheet-install" data-install>Install Clearsky</button><p class="sheet-or">Takes one tap. You can remove it any time.</p>`
        : `<p class="sheet-where">On ${esc(where)}</p><ol class="sheet-steps">${list.map(([b, s]) => `<li><b>${b}</b><span>${esc(s)}</span></li>`).join("")}</ol>`}
      <button type="button" class="link sheet-later" data-x>Maybe later</button>
    </section>`;
  wrap.hidden = false;
  requestAnimationFrame(() => wrap.classList.add("open"));
  const close = () => { wrap.classList.remove("open"); setTimeout(() => (wrap.hidden = true), 300); };
  wrap.querySelectorAll("[data-x]").forEach((b) => (b.onclick = close));
  wrap.querySelector("[data-install]")?.addEventListener("click", async () => { installEv.prompt(); await installEv.userChoice.catch(() => null); close(); });
  document.addEventListener("keydown", function k(e) { if (e.key === "Escape") { close(); document.removeEventListener("keydown", k); } });
}
