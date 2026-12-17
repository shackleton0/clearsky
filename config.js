// Clearsky settings. Safe to commit: nothing secret goes in this file.
export const CONFIG = {
  // Accounts (Google sign-in) and access codes, through Supabase. Both values are public by design.
  // Supabase > Project Settings > API: copy "Project URL" and the "anon public" key. Leave empty to turn accounts off.
  supabaseUrl: "https://qwaifhobpjdxgusuiqjp.supabase.co",
  googleSignIn: false, // turn on once the Google client secret in Supabase is fixed
  supabaseAnonKey: "sb_publishable_Wjvb8WdZ2ZPXGUYPaNWIPQ_-GXwC4A1",

  // Amazon Associates (amazon.ca) tracking ID, e.g. "clearsky0c-20". Every product link carries it.
  amazonTag: "",

  // Premium plans shown on pricing.html. Visitors in Canada (by device time zone) see CAD; everyone else sees USD. Same numbers in both.
  // Make a separate Stripe Payment Link per currency and paste each into its url. Empty url = "Launching soon".
  plans: [
    { id: "plus", name: "Plus", per: "/ month", note: "Track and keep your results",
      prices: { CA: { price: "CA$4.99", url: "" }, US: { price: "US$4.99", url: "" } },
      features: ["Your full report: all 22 cuts ranked, every measurement", "Full colour palette, metals and contrast", "Glasses frames sized to your face", "Weekly check-in plan that adapts to how your scores move", "Your full skin score trend"] },
    { id: "pro", name: "Pro", per: "/ month", note: "See the changes before you make them", badge: "Most popular",
      prices: { CA: { price: "CA$9.99", url: "" }, US: { price: "US$9.99", url: "" } },
      features: ["Everything in Plus", "20 AI haircut previews a month", "Try any of the 42 cuts ranked for you", "Hair colour previews", "Beard and brow shape previews", "Glasses try-on previews"] },
    { id: "elite", name: "Elite", per: "/ month", note: "For people who want it all",
      prices: { CA: { price: "CA$19.99", url: "" }, US: { price: "US$19.99", url: "" } },
      features: ["Everything in Pro", "Unlimited AI previews", "Routine updated every month as your skin changes", "Before-and-after progress reel", "Priority generation", "Early access to new features"] },
  ],
  premiumPrice: { CA: "from CA$4.99/month", US: "from US$4.99/month" },
  // Testing only: true shows the unlocked AI preview to everyone. Real unlocks need server-side checks.
  premiumPreview: false,

  // AI hairstyle preview. The Gemini key NEVER goes here; it's the GEMINI_API_KEY variable on Netlify.
  // Once deployed there, set this to "/.netlify/functions/hairstyle".
  hairAiEndpoint: "",
};
