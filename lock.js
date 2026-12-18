// Free vs Premium gating in the report. Locked items are rendered as scrambled
// placeholder text under a blur, so the real answer isn't in the page to copy.
// NOTE: real paywalls must be enforced on a server; this is the display layer.
import { isPremium } from "./aihair.js";

const LOCK_SVG = `<svg viewBox="0 0 24 24" aria-hidden="true"><rect x="5" y="10.5" width="14" height="10" rx="3"/><path d="M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5"/></svg>`;
const LETTERS = "abcdefghiklmnoprstuvwy";
let seed = 7;
const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);

export const premium = () => isPremium();

export function scramble(t) {
  return String(t).replace(/<[^>]*>/g, "").replace(/[A-Za-z]/g, (c) => {
    const x = LETTERS[Math.floor(rnd() * LETTERS.length)];
    return c === c.toUpperCase() ? x.toUpperCase() : x;
  }).replace(/\d/g, () => String(Math.floor(rnd() * 10)));
}

const plural = (w, n) => (n === 1 ? w : w.endsWith("y") ? w.slice(0, -1) + "ies" : w + "s");

export function unlockBar(count, what) {
  return `<a class="unlock-bar" href="pricing.html" target="_blank" rel="noopener">
    <span class="unlock-ic">${LOCK_SVG}</span>
    <span class="unlock-text"><b>${count} more ${plural(what, count)}</b><small>Included with Premium</small></span>
    <span class="unlock-cta">Unlock</span></a>`;
}

// items: array; free: how many to show; render(item, locked) returns html for one item.
// Locked items sit under a blur; tapping them opens the plans. No "buy" banner.
// The whole first report is free now, so gate() shows everything. Paid features live on the Today page.
export function gate(items, free, render) {
  if (true || premium() || items.length <= free) return items.map((i) => render(i, false)).join("");
  const open = items.slice(0, free).map((i) => render(i, false)).join("");
  const shut = items.slice(free, free + 2);
  return open + `<a class="locked-wrap" href="pricing.html" target="_blank" rel="noopener" aria-label="Unlock with Premium"><span class="locked" aria-hidden="true">${shut.map((i) => render(i, true)).join("")}</span><span class="lock-badge">${LOCK_SVG}</span></a>`;
}
