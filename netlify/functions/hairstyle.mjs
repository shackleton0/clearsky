// Netlify Function: POST /.netlify/functions/hairstyle
// Takes { image: base64 JPEG, mime, style, shape } and returns { image, mime } from Gemini.
// The key is read from the GEMINI_API_KEY environment variable (Netlify > Site settings >
// Environment variables). Never put the key in the site's code or commit it to GitHub.

const MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
const MAX_BYTES = 4 * 1024 * 1024; // ~4 MB of base64
// Public values (same as config.js). Each preview is checked against the caller's Supabase account,
// so a leaked URL can't be used to run up the Gemini bill.
const SUPABASE_URL = process.env.SUPABASE_URL || "https://qwaifhobpjdxgusuiqjp.supabase.co";
const SUPABASE_ANON = process.env.SUPABASE_ANON_KEY || "sb_publishable_Wjvb8WdZ2ZPXGUYPaNWIPQ_-GXwC4A1";
// Only these sites may call the function from a browser. Add your own domain here when you have one.
const ORIGINS = (process.env.ALLOWED_ORIGINS || "https://shackleton0.github.io").split(",").map((s) => s.trim());

const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
});

export default async (req) => {
  const origin = req.headers.get("origin") || "";
  const allowed = ORIGINS.includes(origin) || /^http:\/\/localhost(:\d+)?$/.test(origin);
  const cors = allowed ? { "Access-Control-Allow-Origin": origin, "Access-Control-Allow-Headers": "Content-Type, Authorization", "Vary": "Origin" } : {};
  if (req.method === "OPTIONS") return new Response(null, { status: allowed ? 204 : 403, headers: cors });
  const reply = (status, body) => { const r = json(status, body); for (const [k, v] of Object.entries(cors)) r.headers.set(k, v); return r; };
  if (req.method !== "POST") return reply(405, { error: "Use POST" });
  if (!allowed) return reply(403, { error: "Not allowed" });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return reply(503, { error: "AI preview isn't configured yet" });

  // Signed in, on a paid plan, and under the daily/monthly cap? Supabase decides (use_ai_preview in supabase.sql).
  const token = (req.headers.get("authorization") || "").replace(/^Bearer\s+/i, "");
  if (!token) return reply(401, { error: "Sign in to use AI previews." });
  const gate = await fetch(`${SUPABASE_URL}/rest/v1/rpc/use_ai_preview`, {
    method: "POST", headers: { "Content-Type": "application/json", apikey: SUPABASE_ANON, Authorization: `Bearer ${token}` }, body: "{}",
  }).catch(() => null);
  const g = gate && gate.ok ? await gate.json().catch(() => null) : null;
  if (!g) return reply(gate && gate.status === 401 ? 401 : 503, { error: gate && gate.status === 401 ? "Sign in again to use AI previews." : "Couldn't check your account. Try again." });
  if (!g.ok) return reply(/Plus/.test(g.error) ? 402 : /Sign in/.test(g.error) ? 401 : 429, { error: g.error });

  let body;
  try { body = await req.json(); } catch { return reply(400, { error: "Bad request" }); }
  const { image, mime = "image/jpeg", style = "", shape = "" } = body || {};
  if (typeof image !== "string" || !image || image.length > MAX_BYTES) return reply(400, { error: "Missing or oversized image" });
  if (!/^image\/(jpeg|png|webp)$/.test(mime)) return reply(400, { error: "Unsupported image type" });
  const cut = String(style).replace(/[^\w\s(),'-]/g, "").slice(0, 80);
  if (!cut) return reply(400, { error: "Missing style" });

  const prompt =
    `Edit this photo so the person has this haircut: ${cut}.` +
    (shape ? ` It was chosen to suit a ${String(shape).slice(0, 30).toLowerCase()} face.` : "") +
    " Keep their natural hair colour and texture. Change only the hair." +
    " Keep the face, identity, expression, skin, lighting, clothing, background and framing exactly the same." +
    " Photorealistic, like a real photo taken right after a professional cut. No filters or retouching.";

  const r = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${MODEL}:generateContent`, {
    method: "POST",
    headers: { "Content-Type": "application/json", "x-goog-api-key": key },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }, { inline_data: { mime_type: mime, data: image } }] }],
      generationConfig: { responseModalities: ["TEXT", "IMAGE"] },
    }),
  });
  if (!r.ok) {
    console.error("Gemini error", r.status, (await r.text()).slice(0, 500));
    return reply(502, { error: "The image service is busy. Try again in a minute." });
  }
  const data = await r.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const img = parts.find((p) => p.inlineData || p.inline_data);
  const d = img?.inlineData || img?.inline_data;
  if (!d?.data) return reply(422, { error: "No image came back. Try a clearer, front-facing photo." });
  return reply(200, { image: d.data, mime: d.mimeType || d.mime_type || "image/png" });
};
