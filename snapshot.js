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
  };
  try { localStorage.setItem(ME_KEY, JSON.stringify(me)); } catch { /* private mode */ }
  pushSoon();
  return me;
}
