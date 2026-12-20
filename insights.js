// Insights: turns everything Clearsky knows about you (check-ins, routine ticks, scan scores,
// program days) into a plain-English read. It gets deeper as data builds up:
//   3+ days  first look      · 5+ days  what helps your skin
//   7+ days  your week vs last week · 14+ days next-day effects, weekdays, trend
//   28+ days your month, and how consistency moved your scan score
// Everything is computed on the device. These are patterns in your own log, not medical findings.

const DAY = 864e5;
const dk = (t) => { const d = new Date(t); return `${d.getFullYear()}-${d.getMonth() + 1}-${d.getDate()}`; };
const avg = (a) => (a.length ? a.reduce((t, x) => t + x, 0) / a.length : NaN);
const r1 = (n) => (Math.round(n * 10) / 10).toFixed(1);
const WD = ["Sundays", "Mondays", "Tuesdays", "Wednesdays", "Thursdays", "Fridays", "Saturdays"];

export const FACTS = [
  "Your skin replaces its outer layer about every four weeks. That's why most routines need 6 to 8 weeks before you really see the change.",
  "UVA light goes through clouds and windows. A grey day can still darken marks and spots, so SPF isn't just for summer.",
  "SPF 30 blocks about 97% of UVB rays. SPF 50 blocks about 98%. Wearing it every day matters more than the number.",
  "Most people use a quarter to half the sunscreen they need. For your face, aim for about two finger-lengths.",
  "Picking a spot can turn a five-day pimple into a mark that lasts months. A pimple patch keeps your hands off it.",
  "Hair grows about 1 to 1.5 cm a month. A cut that needs 3 cm more on top is roughly two months away.",
  "Your pillowcase collects oil, sweat and hair product every night. Swapping it twice a week is one of the easiest skin wins.",
  "Hot water strips the oils that keep your skin calm. Lukewarm cleans just as well without the redness.",
  "Teen oil glands are extra active because of hormones called androgens. It's normal, and a steady routine keeps it under control.",
  "Stress raises cortisol, which can push your oil glands to make more oil. That's why breakouts often show up after exam weeks.",
  "Benzoyl peroxide bleaches fabric. If you use it, white towels and pillowcases save you from orange stains.",
  "Salicylic acid dissolves in oil, so it can get inside your pores instead of just sitting on top.",
  "Retinoids make your skin more sensitive to the sun. On a retinoid, daily SPF goes from good idea to non-negotiable.",
  "Skipping moisturiser doesn't fix oily skin. Dry, tight skin can actually make more oil to make up for it.",
  "A fade starts looking grown out after about two to three weeks. That's why barbers suggest a touch-up every three or four.",
  "Washing your hair every day can dry it out. Two or three times a week suits most hair types.",
  "Curly hair is naturally drier because scalp oil struggles to travel down the curl. Conditioner matters more for curls.",
  "Most acne treatments take 6 to 8 weeks to work. Quitting after one week is the most common reason they 'don't work'.",
  "Your lips have almost no oil glands of their own. That's why they're the first thing to crack in winter.",
  "Cold air holds less water, so winter dries your skin out even when it doesn't feel dry.",
  "Shaving with the grain, not against it, cuts down on razor bumps and ingrown hairs.",
  "The skin under your eyes is much thinner than the rest of your face. That's why sleep shows there first.",
  "Fragrance is one of the most common reasons a skincare product stings or irritates.",
  "Your scalp can burn too. With a buzz cut or a short fade, a hat or SPF on top helps in summer.",
  "A simple routine done every day beats a complicated one done some days. Consistency is the whole trick.",
  "Screens haven't been shown to cause acne. Losing sleep to late-night scrolling is the bigger problem for your skin.",
  "A face towel used for a week holds a lot of bacteria. Swap it every few days.",
  "Hair cut with texture looks thicker than hair cut to one blunt length.",
  "A matte clay or paste looks more natural on short hair than a shiny gel.",
  "Sunscreen has an expiry date. Past it, it protects less, so check the bottle.",
  "Popping a pimple can push bacteria deeper and make it bigger, not smaller.",
  "Your T-zone (forehead, nose and chin) has the most oil glands on your face. That's why it shines first.",
  "Dark marks left after spots usually fade over a few months on their own. Daily SPF stops them getting darker while they do.",
  "Sweat sitting on your skin after sport is a common cause of forehead and back breakouts. A quick rinse fixes it.",
  "Standing tall with your chin slightly forward and down is the easiest way to look better in photos.",
  "Water helps, but how moisturised your skin feels mostly depends on your moisturiser, not how much you drink.",
  "In some studies, high-sugar foods and lots of milk are linked to more breakouts, but it varies a lot from person to person.",
  "Sleep is when your skin does most of its repair. Short nights show up as duller skin within a day or two.",
  "Clean pillowcases, clean phone, clean hands. Most of what touches your face is part of your skincare.",
  "A good cut can change your look more than any product. Getting it matched to your face shape is the shortcut.",
  "Teens need 8 to 10 hours of sleep a night. Growth hormone is mostly released during deep sleep.",
  "Muscles get stronger during rest, not during the workout. That's why rest days are part of the plan.",
  "A 10-minute walk after a meal helps your body handle the sugar from it.",
  "Mild dehydration can feel like tiredness, a headache or even hunger. Water first, then decide.",
  "Strength training a few times a week improves sleep, mood and focus, not just muscle.",
  "Looking down at a phone puts far more load on your neck than holding your head upright.",
  "Morning daylight helps set your body clock, so you get sleepy at a sensible time at night.",
  "Most visible change from exercise shows after 4 to 8 weeks. The first two weeks are mostly your brain learning the moves.",
  "Protein spread across your meals helps your muscles recover better than one big protein meal.",
  "Exercise is one of the best-studied ways to lower stress. Even a 10-minute walk helps.",
];

export const factOfDay = (t = Date.now()) => {
  const d = new Date(t), start = new Date(d.getFullYear(), 0, 0);
  return FACTS[Math.floor((d - start) / DAY) % FACTS.length];
};

export function greeting(name, h = new Date().getHours()) {
  const n = name ? `, ${name}` : "";
  if (h < 5) return `Still up${n}?`;
  if (h < 12) return `Morning${n}.`;
  if (h < 17) return `Hey${n}.`;
  if (h < 22) return `Evening${n}.`;
  return `Hey${n}.`;
}

// days: { "Y-M-D": { am:[], pm:[] } }, done(rec) -> bool, log: check-ins, scans: [{t, score}]
export function analyse({ log = {}, days = {}, done = () => false, scans = [], firstAt = Date.now() }) {
  const now = Date.now();
  const rows = [];
  for (let i = 0; i < 90; i++) {
    const t = now - i * DAY, k = dk(t), c = log[k], r = days[k];
    rows.push({ i, t, k, wd: new Date(t).getDay(), c: c && c.skin ? c : null, routine: done(r), partial: !!(r && (r.am?.length || r.pm?.length)) });
  }
  const logged = rows.filter((x) => x.c);
  const n = logged.length;
  const out = { n, level: 0, headline: "", lines: [], stats: [], focus: null };
  const win = (a, b) => rows.slice(a, b);
  const skinIn = (a, b) => avg(win(a, b).filter((x) => x.c).map((x) => x.c.skin));
  const routinePct = (a, b) => { const w = win(a, b).filter((x) => x.t >= firstAt - DAY); return w.length ? Math.round((w.filter((x) => x.routine).length / w.length) * 100) : 0; };

  if (n < 3) {
    out.headline = n === 0 ? "Do your first check-in and Clearsky starts learning your skin." : `${3 - n} more check-in${3 - n === 1 ? "" : "s"} and your first read appears here.`;
    return out;
  }
  out.level = 1;
  const levers = []; // { key, gap, say, focus }

  // What helps: same-day/previous-night comparisons
  const cmp = (key, good, gw, bw, focus) => {
    const a = logged.filter((x) => x.c[key] != null && good(x)), b = logged.filter((x) => x.c[key] != null && !good(x));
    if (a.length >= 2 && b.length >= 2) {
      const g = avg(a.map((x) => x.c.skin)) - avg(b.map((x) => x.c.skin));
      if (g >= 0.4) levers.push({ key, gap: g, say: `Your skin rates ${r1(g)} points higher ${gw} than ${bw}.`, focus });
    }
  };
  if (n >= 5) {
    out.level = 2;
    cmp("sleep", (x) => x.c.sleep >= 7, "after 7+ hours of sleep", "after shorter nights", ["Protect your sleep", "Aim for 7+ hours this week. Phone across the room, same bedtime each night."]);
    cmp("stress", (x) => x.c.stress <= 1, "on low-stress days", "on stressful ones", ["Plan for stressful days", "On busy days, don't skip the evening routine. A 10-minute walk helps more than you'd think."]);
    cmp("water", (x) => x.c.water >= 3, "after drinking plenty of water", "after drinking less", ["Keep a water bottle on you", "It's the easiest habit on this list."]);
    const ra = logged.filter((x) => x.routine), rb = logged.filter((x) => !x.routine);
    if (ra.length >= 2 && rb.length >= 2) { const g = avg(ra.map((x) => x.c.skin)) - avg(rb.map((x) => x.c.skin)); if (g >= 0.4) levers.push({ key: "routine", gap: g, say: `On days you finish your routine, your skin rates ${r1(g)} points higher.`, focus: ["Don't break the chain", "Your skin is measurably better on routine days. Set the calendar reminders if you haven't."] }); }
  }

  // Next-day effects (14+): last night's sleep / yesterday's stress against tomorrow's skin & spots
  if (n >= 14) {
    out.level = 3;
    const pairs = rows.slice(0, 89).map((x, j) => ({ today: x, prev: rows[j + 1] })).filter((p) => p.today.c && p.prev.c);
    const after = (f) => pairs.filter((p) => f(p.prev.c));
    const sp = (a) => avg(a.map((p) => (p.today.c.spots >= 1 ? 1 : 0)));
    const hs = after((c) => c.stress >= 3), ls = after((c) => c.stress < 3);
    if (hs.length >= 2 && ls.length >= 3) {
      const a = sp(hs), b = sp(ls);
      if (a - b >= 0.2) levers.push({ key: "stress", gap: (a - b) * 3, say: `New spots show up ${Math.round(a * 100)}% of the time the day after a stressful day, versus ${Math.round(b * 100)}% otherwise. Your skin reacts a day late.`, focus: ["Look after the day after", "After a stressful day, be extra gentle: full evening routine, no picking, early night."] });
    }
    const short = after((c) => c.sleep < 6), ok = after((c) => c.sleep >= 7);
    if (short.length >= 2 && ok.length >= 3) {
      const g = avg(ok.map((p) => p.today.c.skin)) - avg(short.map((p) => p.today.c.skin));
      if (g >= 0.5) levers.push({ key: "sleep", gap: g, say: `A night under 6 hours costs your skin about ${r1(g)} points the next day.`, focus: ["Protect your sleep", "Under 6 hours is when it shows. Aim for 7+ this week."] });
    }
    // Weekday pattern
    const byWd = Array.from({ length: 7 }, (_, d) => logged.filter((x) => x.wd === d).map((x) => x.c.skin));
    const wds = byWd.map((a, d) => ({ d, m: avg(a), c: a.length })).filter((x) => x.c >= 2);
    if (wds.length >= 4) {
      const all = avg(logged.map((x) => x.c.skin)), worst = wds.reduce((a, b) => (b.m < a.m ? b : a));
      if (all - worst.m >= 0.6) out.lines.push(`${WD[worst.d]} are your roughest skin days (${r1(worst.m)} vs ${r1(all)} on average). Worth thinking about what happens the night before.`);
    }
    // 14-day trend
    const last14 = logged.filter((x) => x.i < 14);
    if (last14.length >= 8) {
      const xs = last14.map((x) => -x.i), ys = last14.map((x) => x.c.skin), mx = avg(xs), my = avg(ys);
      const slope = xs.reduce((t, x, j) => t + (x - mx) * (ys[j] - my), 0) / xs.reduce((t, x) => t + (x - mx) ** 2, 0);
      const change = slope * 14;
      if (Math.abs(change) >= 0.4) out.lines.push(change > 0 ? `Over the last two weeks your skin has been trending up, about ${r1(change)} points. Whatever you're doing, keep it.` : `Your skin has drifted down about ${r1(-change)} points over two weeks. Check the levers below: sleep and routine are usually the first to slip.`);
    }
  }

  // Weekly comparison (7+)
  const thisWk = skinIn(0, 7), lastWk = skinIn(7, 14);
  if (n >= 7) {
    out.level = Math.max(out.level, 2);
    out.stats.push({ k: "Skin this week", v: r1(thisWk), d: isNaN(lastWk) ? null : thisWk - lastWk });
  }
  out.stats.push({ k: "Routine this week", v: `${routinePct(0, 7)}%`, d: n >= 7 ? routinePct(0, 7) - routinePct(7, 14) : null, pct: true });
  const sl = avg(win(0, 7).filter((x) => x.c?.sleep).map((x) => x.c.sleep));
  if (!isNaN(sl)) out.stats.push({ k: "Avg sleep", v: `${r1(sl)}h`, d: null });

  // Month (28+) and scan score
  if (n >= 28) {
    out.level = 4;
    const m1 = skinIn(0, 28), m0 = skinIn(28, 56);
    if (!isNaN(m0)) out.lines.push(`This month your skin averaged ${r1(m1)}, ${m1 >= m0 ? "up" : "down"} from ${r1(m0)} the month before.`);
    else out.lines.push(`A full month logged. Your skin averaged ${r1(m1)} out of 5, and you finished your routine on ${routinePct(0, 28)}% of days.`);
  }
  const sc = scans.filter((s) => s.score != null);
  if (sc.length >= 2) {
    const d = sc[sc.length - 1].score - sc[0].score;
    out.stats.push({ k: "Skin score", v: String(sc[sc.length - 1].score), d });
    if (Math.abs(d) >= 3) out.lines.push(d > 0 ? `Your measured skin score is up ${d} points since your first check-in scan. That's the routine working.` : `Your measured skin score is down ${-d} since your first scan. Lighting changes it a little, so scan in the same spot each week.`);
  }

  levers.sort((a, b) => b.gap - a.gap);
  const seen = new Set(), top = levers.filter((l) => !seen.has(l.key) && seen.add(l.key)).slice(0, 3);
  out.lines = [...top.map((l) => l.say), ...out.lines];
  out.focus = top[0]?.focus || (routinePct(0, 7) < 70 ? ["Finish your routine more often", `You did your full routine on ${routinePct(0, 7)}% of days this week. Getting that to 6 out of 7 is the single biggest win.`] : null);

  // The headline: one sentence that sums it up
  if (n >= 7 && !isNaN(lastWk) && Math.abs(thisWk - lastWk) >= 0.3) out.headline = thisWk > lastWk ? `Better week: your skin averaged ${r1(thisWk)}, up from ${r1(lastWk)}.` : `Rougher week: your skin averaged ${r1(thisWk)}, down from ${r1(lastWk)}.`;
  else if (top[0]) out.headline = top[0].key === "sleep" ? "Sleep is your skin's biggest lever right now." : top[0].key === "routine" ? "Your routine is clearly working when you do it." : top[0].key === "stress" ? "Stress shows up on your skin." : "You're starting to see what your skin likes.";
  else out.headline = n < 5 ? `${5 - n} more check-in${5 - n === 1 ? "" : "s"} until Clearsky can spot patterns.` : "No clear pattern yet. Keep logging: most people see one by day 10.";
  return out;
}
