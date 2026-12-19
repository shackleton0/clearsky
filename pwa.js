// Installable app: registers the offline worker and keeps the browser's install prompt for later.
export let installEvent = null;
const subs = new Set();
export const onInstallable = (f) => { subs.add(f); if (installEvent) f(installEvent); };
export const isStandalone = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;
export const isIOS = () => /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvent = e; subs.forEach((f) => f(e)); });
if ("serviceWorker" in navigator && location.protocol === "https:") navigator.serviceWorker.register("sw.js").catch(() => {});

// Arrived from a friend's invite: a longer free preview of Today.
try { if (new URLSearchParams(location.search).has("invite")) localStorage.setItem("clearsky.invited.v1", "1"); } catch { /* private mode */ }
