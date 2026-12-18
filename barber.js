// Barber card: turns the #1 ranked cut into plain instructions you can show at the chair.
// Free for everyone. Built from the cut's own attributes, so every cut in the library gets one.
import { HAIR } from "./engine.js";

const esc = (t) => String(t ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const TEXTURE = ["straight", "wavy", "curly", "coily"];

function sides(c) {
  if (c.g === "f") return c.len >= 4 ? "Keep the length at the sides. Soft layers that start around the jaw." : "Shaped close to the head, blended into the top. No hard lines.";
  if (c.len === 0) return "Same guard all over, or one guard shorter at the sides. Tapered neckline.";
  if (c.tight && c.height > 1) return "Skin or #1 fade at the bottom, blended up to #3. Keep it tight above the ears.";
  if (c.tight) return "Mid fade: #1 at the bottom, blended to #3 by the temples.";
  if (c.len >= 4) return "No clippers. Leave the length over the ears and just clean up the ends.";
  if (c.len === 3) return "Scissors only. Keep weight over the ears so the sides don't puff out.";
  if (c.classic) return "Scissor cut or a #4 guard, tapered short at the neckline. No fade.";
  return "Low taper with a #3 or #4 guard, blended into the top.";
}

function top(c) {
  if (c.g === "f") return ["", "Short on top, about 5–8 cm (2–3 in) with volume at the crown.", "Short, about 5–8 cm on top.", "Around chin length overall.", "Around the collarbone.", "Past the shoulders."][c.len] || "";
  return [
    "Clipper length, #2 or #3 on top.",
    "About 3–5 cm (1–2 in) on top, cut with scissors for texture.",
    "About 6–9 cm (2½–3½ in) on top, enough to push or sweep.",
    "Chin length, cut in long layers so it moves.",
    "Shoulder length, with long layers.",
    "Past the shoulders. Trim the ends only.",
  ][c.len];
}

function front(c) {
  if (c.fringe > 0.6) return "Fringe falls forward to about mid-forehead, cut a little uneven so it isn't a straight line.";
  if (c.fringe < -0.6) return "No fringe. Leave the front long enough to push back.";
  if (c.asym > 0.6) return "Side part. Leave the front a bit longer so it sweeps across.";
  return "Front left a little longer so it falls just above the brows.";
}

function finish(c, tex) {
  const t = TEXTURE[tex] || "straight";
  if (c.len === 0) return "Nothing needed. Moisturise your scalp if it gets dry.";
  if (t === "curly" || t === "coily") return "Curl cream or leave-in on damp hair, scrunch, then let it dry. Don't brush it dry.";
  if (t === "wavy") return "Sea-salt spray on damp hair, rough-dry with your fingers, then a little cream to hold.";
  if (c.len >= 4) return "Light leave-in on damp hair. Tuck it behind the ears or let it fall.";
  return "Matte clay or paste, fingertip-sized. Warm it in your hands, work it in from the back.";
}

function every(c) {
  if (c.tight || c.len === 0) return "every 2–3 weeks";
  if (c.len <= 2) return "every 4–6 weeks";
  if (c.len === 3) return "every 6–8 weeks";
  return "every 8–12 weeks";
}

export function barberSpec(name, r) {
  const c = HAIR.find((h) => h.name === name);
  if (!c) return null;
  const it = r?.intake || {};
  const tex = r?.hair && !r.hair.none ? r.hair.textureIdx : it.hair !== undefined && it.hair !== "" ? +it.hair : c.tx.indexOf(Math.max(...c.tx));
  const now = r?.hair && !r.hair.none ? r.hair.len : it.len !== undefined ? +it.len : null;
  const grow = now != null && c.len - now >= 1 ? Math.round((c.len - now) * 6) : 0; // ~1 length band ≈ 6 weeks of growth
  const spec = { name: c.name, sides: sides(c), top: top(c), front: front(c), finish: finish(c, tex), every: every(c), grow };
  spec.say = `Hi, can I get a ${c.name.charAt(0).toLowerCase() + c.name.slice(1)}? ${spec.sides} ${spec.top} ${spec.front}`;
  return spec;
}

export function renderBarber(el, rep, r) {
  const s = rep.hairOrder?.[0] && barberSpec(rep.hairOrder[0], r);
  const block = el.closest(".block");
  if (!s) { block.hidden = true; return; }
  block.hidden = false;
  const rows = [["Sides", s.sides], ["Top", s.top], ["Front", s.front], ["Style it", s.finish]];
  el.innerHTML = `
    <article class="bc-card" id="bcCard">
      <header class="bc-head"><p class="label">Show this to your barber</p><h4>${esc(s.name)}</h4></header>
      <dl class="bc-rows">${rows.map(([k, v]) => `<div><dt>${k}</dt><dd>${esc(v)}</dd></div>`).join("")}</dl>
      <p class="bc-say"><span>Or just say</span>“${esc(s.say)}”</p>
      <p class="bc-foot">Get it touched up ${s.every}.${s.grow ? ` Your hair is shorter than this cut right now: ask for a tidy-up that keeps the top length and you'll be there in about ${s.grow} weeks.` : ""}</p>
    </article>
    <div class="bc-actions">
      <button type="button" class="btn btn-ink" data-bc="show">Show at the barber</button>
      <button type="button" class="btn btn-glass" data-bc="copy">Copy text</button>
    </div>`;
  const text = `${s.name}\nSides: ${s.sides}\nTop: ${s.top}\nFront: ${s.front}\nStyle it: ${s.finish}`;
  el.querySelector('[data-bc="copy"]').onclick = async (e) => {
    try { await navigator.clipboard.writeText(text); e.target.textContent = "Copied"; } catch { e.target.textContent = "Couldn't copy"; }
    setTimeout(() => (e.target.textContent = "Copy text"), 1800);
  };
  el.querySelector('[data-bc="show"]').onclick = () => showFull(el.querySelector("#bcCard"));
}

// Full-screen, high-contrast view to hand your phone over at the chair.
export function showFull(card) {
  const o = document.createElement("div");
  o.className = "bc-full";
  o.innerHTML = `<div class="bc-full-in">${card.outerHTML}<button type="button" class="btn btn-glass" data-x>Close</button></div>`;
  o.querySelector(".bc-card").removeAttribute("id");
  const close = () => { o.remove(); document.documentElement.style.overflow = ""; };
  o.querySelector("[data-x]").onclick = close;
  o.addEventListener("keydown", (e) => e.key === "Escape" && close());
  document.body.append(o); document.documentElement.style.overflow = "hidden";
  o.querySelector("[data-x]").focus();
}
