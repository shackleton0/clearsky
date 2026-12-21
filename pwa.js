// Site shell: the phone bottom bar and invite handling. (No install prompt: Clearsky is a website.)
export let installEvent = null;
const subs = new Set();
export const onInstallable = (f) => { subs.add(f); if (installEvent) f(installEvent); };
export const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
// Website only: no install prompt, no offline worker. Remove any worker left from the old app version.
if ("serviceWorker" in navigator) navigator.serviceWorker.getRegistrations().then((rs) => rs.forEach((r) => r.unregister())).catch(() => {});

// Arrived from a friend's invite: a longer free preview of Today.
try { if (new URLSearchParams(location.search).has("invite")) localStorage.setItem("clearsky.invited.v1", "1"); } catch { /* private mode */ }

// ---------- App shell: bottom tab bar on phones and in the installed app ----------
const TABS = [
  ["today.html#look", "Today", '<path d="M4 11.5 12 5l8 6.5V20a1 1 0 0 1-1 1h-4.5v-5.5h-5V21H5a1 1 0 0 1-1-1z"/>'],
  ["start.html#scan", "Scan", '<path d="M4 8V6a2 2 0 0 1 2-2h2M16 4h2a2 2 0 0 1 2 2v2M20 16v2a2 2 0 0 1-2 2h-2M8 20H6a2 2 0 0 1-2-2v-2"/><circle cx="12" cy="12" r="3.5"/>'],
  ["today.html#goals", "Goals", '<circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><circle cx="12" cy="12" r=".9"/>'],
  ["pricing.html", "Plus", '<path d="M12 3.5l2.5 5.2 5.7.8-4.1 4 1 5.6L12 16.4l-5.1 2.7 1-5.6-4.1-4 5.7-.8z"/>'],
  ["account.html", "Account", '<circle cx="12" cy="8.5" r="3.8"/><path d="M4.5 20.5c1.2-3.6 4-5.5 7.5-5.5s6.3 1.9 7.5 5.5"/>'],
];
function mountTabs() {
  const page = location.pathname.split("/").pop() || "index.html";
  const appPages = ["today.html", "products.html", "start.html", "pricing.html", "account.html", "checkout.html"];
  const standalone = isStandalone();
  if (standalone) document.documentElement.classList.add("app-mode");
  if (!appPages.includes(page) && (!standalone || page === "index.html" || page === "")) return;
  const activeHref = () => {
    if (page === "checkout.html") return "pricing.html";
    if (page === "today.html") return location.hash === "#goals" ? "today.html#goals" : "today.html#look";
    if (page === "start.html") return "start.html#scan";
    return page;
  };
  const active = activeHref();
  const bar = document.createElement("nav");
  bar.className = "tabbar"; bar.setAttribute("aria-label", "App");
  bar.innerHTML = TABS.map(([href, label, d]) => `<a href="${href}" ${href === active ? 'aria-current="page"' : ""}><svg viewBox="0 0 24 24" aria-hidden="true">${d}</svg><span>${label}</span></a>`).join("");
  const blob = document.createElement("i"); blob.className = "tab-blob"; bar.prepend(blob);
  document.body.append(bar);
  document.documentElement.classList.add("has-tabbar");
  // Glass bubble that sits under the current tab and glides to the one you tap.
  const place = (a, instant) => { if (!a) { blob.style.opacity = 0; return; } if (instant) blob.style.transition = "none";
    blob.style.width = `${a.offsetWidth}px`; blob.style.transform = `translateX(${a.offsetLeft}px)`; if (instant) requestAnimationFrame(() => (blob.style.transition = "")); };
  requestAnimationFrame(() => place(bar.querySelector('[aria-current="page"]'), true));
  addEventListener("resize", () => place(bar.querySelector('[aria-current="page"]'), true));
  const sync = () => { const h = activeHref(); bar.querySelectorAll("a").forEach((x) => x.getAttribute("href") === h ? x.setAttribute("aria-current", "page") : x.removeAttribute("aria-current")); place(bar.querySelector('[aria-current="page"]')); };
  addEventListener("hashchange", sync); addEventListener("clearsky:tab", sync);
  bar.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => { bar.querySelectorAll("a").forEach((x) => x.removeAttribute("aria-current")); a.setAttribute("aria-current", "page"); place(a); }));
}
if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mountTabs); else mountTabs();
