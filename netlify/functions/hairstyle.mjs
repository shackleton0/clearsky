// Netlify Function: POST /.netlify/functions/hairstyle
// Takes { image: base64 JPEG, mime, style, shape } and returns { image, mime } from Gemini.
// The key is read from the GEMINI_API_KEY environment variable (Netlify > Site settings >
// Environment variables). Never put the key in the site's code or commit it to GitHub.

const MODEL = process.env.GEMINI_IMAGE_MODEL || "gemini-2.5-flash-image";
const MAX_BYTES = 4 * 1024 * 1024; // ~4 MB of base64

const json = (status, body) => new Response(JSON.stringify(body), {
  status, headers: { "Content-Type": "application/json", "Cache-Control": "no-store" },
});

export default async (req) => {
  if (req.method !== "POST") return json(405, { error: "Use POST" });
  const key = process.env.GEMINI_API_KEY;
  if (!key) return json(503, { error: "AI preview isn't configured yet" });

  let body;
  try { body = await req.json(); } catch { return json(400, { error: "Bad request" }); }
  const { image, mime = "image/jpeg", style = "", shape = "" } = body || {};
  if (typeof image !== "string" || !image || image.length > MAX_BYTES) return json(400, { error: "Missing or oversized image" });
  if (!/^image\/(jpeg|png|webp)$/.test(mime)) return json(400, { error: "Unsupported image type" });
  const cut = String(style).replace(/[^\w\s(),'-]/g, "").slice(0, 80);
  if (!cut) return json(400, { error: "Missing style" });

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
    return json(502, { error: "The image service is busy. Try again in a minute." });
  }
  const data = await r.json();
  const parts = data?.candidates?.[0]?.content?.parts || [];
  const img = parts.find((p) => p.inlineData || p.inline_data);
  const d = img?.inlineData || img?.inline_data;
  if (!d?.data) return json(422, { error: "No image came back. Try a clearer, front-facing photo." });
  return json(200, { image: d.data, mime: d.mimeType || d.mime_type || "image/png" });
};
