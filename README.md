# Clearsky ☁️

A clean, sky-blue glow-up site with a private face scan and personalized recommendations.

## Features
- **On-device analysis**: MediaPipe Face Landmarker (478 points) runs in the browser. Images are never uploaded, except by the optional AI hairstyle preview, which asks first.
- **Geometry**: the portrait is levelled and normalised, then 14 measurements are taken: face shape, symmetry, facial thirds, canthal tilt, width-to-height, eye spacing and openness, brow position, nose, mouth and lip ratios, chin-to-philtrum and jaw contour, each against a reference range.
- **Skin reading**: CIELAB sampling of cheeks, forehead, nose and under-eye for redness, texture (high-pass), T-zone shine and under-eye contrast.
- **Scale**: iris-calibrated (11.7 mm) pupillary distance and face width, used for exact frame sizing.
- **Colour**: skin undertone (CIELAB hue angle), hair, iris and lip colour, and skin-to-hair contrast set a personal palette, metals, frame colours and lip shades.
- **Ranked advice**: 22 haircuts, 12 frame shapes and 8 beard styles are scored against the measured needs of each face. The top picks and the worst fit are shown with the numbers that chose them.
- **Report**: capture confidence, ranked priorities, a morning and evening regimen, and hair, frames, facial hair, brows and makeup recommendations, each with the measurement behind it. Can be saved as a PDF.

## Run locally
The camera needs `https://` or `localhost`:
```bash
python3 -m http.server 8000
```

## Deploy
Static, no build step: GitHub Pages, Netlify or Vercel.

## Files
- `analysis.js`: alignment, geometry, skin and scale engine
- `engine.js`: reference ranges and the rules-based recommendation engine
- `app.js`: camera and upload, pipeline, report rendering
- `index.html`, `styles.css`: liquid-glass interface

*Estimates from a 2D image. Not medical advice.*

## Plan and products

`engine.js` builds a morning/evening routine from the skin reading, with a start week for each step. `plan.js` turns it into a phased plan and a product list; picks live in `products.js` (approximate CAD prices, Amazon.ca search links). Set `amazonTag` in `config.js` to your Amazon.ca Associates tracking ID; every link carries it and the affiliate disclosure appears automatically. For an exact product page instead of a search, paste the product's ASIN (the code after `/dp/` in its Amazon URL) into its `asin` field in `products.js`.

## Premium

The AI cut preview is locked behind a blurred teaser. Unlock opens `pricing.html` (three plans, defined in `plans` in `config.js`). Visitors in Canadian time zones see CAD; everyone else sees USD (same numbers) (`region.js`, test with `?region=US`). Make one Stripe Payment Link per plan per currency and paste each into its `url`. `premiumPreview: true` unlocks it for everyone (testing only); real unlocks need a server-side check.

## AI hairstyle preview (Gemini)

Off until configured. GitHub Pages can't hold a secret, so this needs Netlify:

1. Deploy the repo on Netlify (it picks up `netlify/functions/hairstyle.mjs`).
2. In Netlify > Site configuration > Environment variables, add `GEMINI_API_KEY` with your key from Google AI Studio. Optional: `GEMINI_IMAGE_MODEL` (default `gemini-2.5-flash-image`).
3. In `config.js`, set `hairAiEndpoint: "/.netlify/functions/hairstyle"` and push.

Never put the API key in `config.js` or any file in this repo.

## Light vs in-depth scan

Light scan uses Face Landmarker only. In-depth scan also runs MediaPipe's multiclass selfie segmenter (`hair.js`, loaded on demand) to read hair length, texture, the real hairline and temple coverage. These feed the haircut ranking (`len` and `tx` on each cut in `engine.js`), and people can correct length and texture in the "Your hair" block.

## Weekly check-in

`checkin.js` turns the skin reading (redness, texture, T-zone shine, under-eye) into a 0 to 100 skin score with four sub-scores, a tier (Starting, Building, Clear, ClearSky) and a target. Face geometry is left out on purpose: it can't change, skin can. A score is only given when the photo passes `skinQuality`: face at least 300 px wide in the original image, sharp, skin brightness L* 45 to 88, cheeks within 7 L* of each other, and head within 12° of straight on. Otherwise the report says why, with fixes, and skin readings and skin-based advice are held back (a basic routine is shown instead). Each usable scan is saved as a few numbers in `localStorage` (no photos; a same-day rescan replaces that day). The report then shows the change since the last check-in, a personal best, a weekly streak, the next check-in date with a calendar reminder, and one step for the week.

Free: the score, sub-scores, change since last time and a steady step for the weakest area. Plus: an 8-week program (Reset, Target, Optimise) whose weekly step adapts to whether the focus score rose, held or dropped, and the full trend chart. The rules are `BASIC`, `ACTIVE` and `weeklyStep` in `checkin.js`.

## Accounts and access codes (Supabase)

Off until `supabaseUrl` and `supabaseAnonKey` are set in `config.js`. Then a "Sign in" button appears in the nav, and the pricing page asks people to sign in with Google first, then enter a code or choose a plan.

- `supabase.sql` creates `profiles` (one per account, made on first sign-in), `coupons`, `redeem_code()` and `my_access()`. Codes can only be checked by the database, never read from the site.
- `TRIAL2027` gives the Elite plan (every feature). Switch it off for everyone with `update public.coupons set active = false where code = 'TRIAL2027';` in the SQL Editor.
- Stripe Payment Links get `client_reference_id` (the user's id) and `prefilled_email`, so a future webhook can set `profiles.plan` for paid users.

## Account page

`account.html` + `account.js`: sign in or create an account (email and password), sign in with an email link, forgot / reset password, and when signed in: plan and access code, name, change email, change password, sign out (here or everywhere) and delete account. The nav shows an account menu on every page. Google sign-in appears too once `googleSignIn: true` is set in `config.js`.

## Checkout

Choosing a plan on `pricing.html` opens `checkout.html?plan=…`. Signed-out visitors are sent to create an account first (`account.html?mode=signup&next=checkout.html?plan=…`, carried through the confirmation email) and come back to checkout. Checkout shows the plan, an order summary, a discount code box (codes from the `coupons` table, e.g. TRIAL2027) and "Continue to payment", which opens the plan's Stripe Payment Link once its `url` is set in `config.js`.

## Today: your look and your goals

Today opens on **Your look**: face shape, the skin score gauge with its four sub-scores and trend, symmetry, eye tilt, undertone and contrast, best cut and frames, your colours and the top things to work on, with the rescan button beside it. These come from a small `looks` summary saved by `snapshot.js` (words and numbers only, no photo or landmarks). Section tabs jump to Your look, Goals, Routine, Body and Progress.

**Your goals** (`goals.js`, free): people set their own goals: daily habits with streaks, number targets with a progress bar (skin-score goals update from each scan) and one-off goals. Suggestions come from the scan. Synced with the account like the rest of Today.

**Forecast**: until someone sets their location, the card shows a real forecast for Newport Beach, CA, marked "Sample", with a "Set my location" button (`SAMPLE_LOC` in `daily.js`).

**Tabs and tour**: Today is four tabs (Your look, Goals, Daily, Progress) kept in the URL hash, so `today.html#goals` opens Goals. The phone bottom bar is Today, Scan, Goals, Plus, Account (Products is still in the top menu and on the Daily tab). First visit after a scan shows a 3-step tour (`tour.js`) with Skip on every step; it never shows again after it's finished or skipped.

## Trial and owner dashboard

The 7-day free trial now needs an account: signed-out visitors see "Start your free 7-day trial" (email sign-up, no card). The trial start is stored on the server (`profiles.trial_started_at`, set once by `start_trial()`), so it can't be restarted by clearing the browser.

`admin.html` lists every account with status (on trial with days left, paying, access code, trial ended, no trial yet), sign-up date and last active, plus a CSV download. It shows no names, photos or scan data. Only emails in `public.admins` can load it: run the new parts of `supabase.sql`, then `insert into public.admins (email) values ('you@example.com');`.

## Website only

ClearSky is a website, not an installable app: no manifest, no install prompts, no offline worker.
`sw.js` is a retired worker that clears old caches and removes itself for anyone who installed the
earlier app version. `about.html` and `app.html` just redirect to the home page.
The home page doesn't load the face model; the scan runs on `start.html`, which copies the scan
and results layout from the hidden `#scanParts` block in `index.html`.

## Trust and progress

- Every skin score shows a ± range (`scoreMargin` in `checkin.js`), and each check-in stores its light
  (brightness, evenness, time of day). If the light clearly differs from last time, the change is
  flagged as possibly the light instead of shown as progress (`lightShift`).
- Before a rescan, the scan screen shows when and in what light the last check-in was ("Match your last scan").
- Good scans save a levelled face crop as a progress photo in this browser only (`photostore.js`,
  IndexedDB), with Undo on the results. The Progress tab leads with the before/after slider
  (first vs now, a month ago, last time), the change in points, and the score chart.
- Daily keeps the skin routine, forecast and check-in up front; workouts, body habits and products
  are folded under "Body & lifestyle".

## Long-term: reminders, photo safety, score scale

- **Score scale:** a sub-score of 90 means "good"; 91–100 needs better than good. The total is
  65% average + 35% weakest area. Redness is shown as an amount (lower is better) via `shown()`.
- **Since last time:** a rescan shows the total change and each area that moved beyond normal variation.
- **Rounds:** the 8-week skin program restarts on the new weakest area after each round (Round 2, 3…).
- **Monthly recap** on the Your look card once there's a month of check-ins.
- **Photo safety:** the site asks the browser to keep its storage (`navigator.storage.persist`), and
  signed-in users can turn on a private backup (Supabase Storage bucket `progress`, own folder only).
- **Reminder emails:** "Email me when it's time" on Today. `netlify/functions/checkin-reminders.mjs`
  runs daily and emails people whose check-in is due through Resend; `unsubscribe.html` turns them
  off with one click. Needs Netlify env vars: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY,
  RESEND_API_KEY, REMINDER_FROM, SITE_URL. Database parts: sections 8 and 9 of `supabase.sql`.
