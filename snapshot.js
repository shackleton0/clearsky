// What the Today page needs from your latest scan: the routine, your cuts and the barber card.
// Kept in this browser only. No photo, no measurements beyond what's listed here.
import { barberSpec } from "./barber.js";
import { pushSoon } from "./sync.js";

export const ME_KEY = "clearsky.me.v1";
export const loadMe = () => { try { return JSON.parse(localStorage.getItem(ME_KEY)) || null; } catch { return null; } };

export function saveSnapshot(r, rep) {
  const prev = loadMe();
  const slim = (l) => l.map(({ key, week, dup }) => ({ key, week, dup: !!dup }));
  const me = {
    at: Date.now(),
    firstAt: prev?.firstAt || Date.now(),
    shape: rep.shape.name,
    regimen: { am: slim(rep.regimen.am), pm: slim(rep.regimen.pm) },
    cuts: (rep.hairOrder || []).slice(0, 3),
    barber: rep.hairOrder?.[0] ? barberSpec(rep.hairOrder[0], r) : null,
    priorities: rep.priorities.map((p) => p.title),
    // Looks summary for Today: a handful of words and numbers, nothing that could rebuild the face.
    looks: {
      shapePath: rep.shape.path,
      symmetry: Math.round(r.geo?.symmetry ?? 0) || null,
      tilt: r.geo?.canthal == null ? null : r.geo.canthal > 4 ? "Positive" : r.geo.canthal >= 0 ? "Neutral" : "Slightly negative",
      undertone: rep.colour?.undertone || null,
      contrast: rep.colour?.contrast || null,
      palette: (rep.colour?.palette || []).slice(0, 5).map(({ name, hex }) => ({ name, hex })),
      hair: rep.hairTop || null,
      frames: rep.frameTop || null,
      focus: rep.priorities.slice(0, 3).map((p) => ({ title: p.title, text: p.text })),
      skinOk: !r.skinUnread,
    },
  };
  try { localStorage.setItem(ME_KEY, JSON.stringify(me)); } catch { /* private mode */ }
  pushSoon();
  return me;
}
