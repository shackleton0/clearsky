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
  // One plan, two ways to pay. Only list features that work today.
  plans: [
    { id: "plus", name: "Plus monthly", per: "/ month", cycle: "monthly", note: "Stay on track, see your progress",
      prices: { CA: { price: "CA$4.99", url: "" }, US: { price: "US$4.99", url: "" } },
      features: ["Today: your skin routine and daily body habits, with streaks", "A 10-minute workout every day that gets harder each week", "Daily reminders in your phone's calendar", "Four 30-day programs: clear skin, strong body, sharp habits, grow into your cut", "Progress photos with a before-and-after slider, kept on your phone", "Weekly skin check-ins with your score trend and a plan that adapts"] },
    { id: "plus-year", name: "Plus yearly", per: "/ year", cycle: "yearly", note: "Same as monthly, half the price", badge: "Save 50%",
      prices: { CA: { price: "CA$29.99", url: "" }, US: { price: "US$29.99", url: "" } },
      features: ["Today: your skin routine and daily body habits, with streaks", "A 10-minute workout every day that gets harder each week", "Daily reminders in your phone's calendar", "Four 30-day programs: clear skin, strong body, sharp habits, grow into your cut", "Progress photos with a before-and-after slider, kept on your phone", "Weekly skin check-ins with your score trend and a plan that adapts"] },
  ],
  premiumPrice: { CA: "CA$4.99/month", US: "US$4.99/month" },
  // Testing only: true shows the unlocked AI preview to everyone. Real unlocks need server-side checks.
  premiumPreview: false,

  // AI hairstyle preview. The Gemini key NEVER goes here; it's the GEMINI_API_KEY variable on Netlify.
  // Once deployed there, set this to "/.netlify/functions/hairstyle".
  hairAiEndpoint: "",
};
