// Home page: show the right install steps for this device, an Install button when the browser
// offers one, and a small banner on phones so the app is always easy to find.
import { onInstallable, isStandalone, isIOS } from "./pwa.js";

const os = isIOS() ? "ios" : /android/i.test(navigator.userAgent) ? "android" : "desktop";
document.querySelectorAll(".app-way").forEach((c) => c.classList.toggle("is-yours", c.dataset.os === os));
const mine = document.querySelector(`.app-way[data-os="${os}"]`);
if (mine) { mine.parentElement.prepend(mine); mine.insertAdjacentHTML("afterbegin", '<span class="app-yours">Your device</span>'); }

onInstallable((ev) => {
  const box = document.getElementById("appInstall"); if (!box) return;
  box.hidden = false;
  document.getElementById("appInstallBtn").onclick = async () => { ev.prompt(); const r = await ev.userChoice.catch(() => null); if (r?.outcome === "accepted") box.hidden = true; };
});

const KEY = "clearsky.appbanner.v1";
let hidden = false; try { hidden = localStorage.getItem(KEY) === "hide"; } catch { /* private mode */ }
if (!isStandalone() && !hidden && matchMedia("(max-width: 760px)").matches) {
  const b = document.createElement("div");
  b.className = "app-banner";
  b.innerHTML = `<img src="icons/icon-192.png" alt="" width="40" height="40"><span><b>Get the Clearsky app</b><small>Free · installs from this site</small></span><a class="btn btn-ink btn-sm" href="#app">How</a><button type="button" aria-label="Hide">×</button>`;
  b.querySelector("button").onclick = () => { b.remove(); try { localStorage.setItem(KEY, "hide"); } catch { /* private mode */ } };
  b.querySelector("a").onclick = () => setTimeout(() => b.remove(), 300);
  setTimeout(() => document.body.append(b), 2500);
}
