// Clearsky settings. Safe to commit: nothing secret goes in this file.
export const CONFIG = {
  // Amazon Associates (amazon.ca) tracking ID, e.g. "clearsky0c-20". Every product link carries it.
  amazonTag: "",

  // Premium plans shown on pricing.html. Paste each plan's Stripe Payment Link (https://buy.stripe.com/...)
  // into its url. Empty url shows "Launching soon" on that plan's button.
  plans: [
    { id: "monthly",  name: "Monthly",  price: "CA$7.99",  per: "/ month", note: "Cancel anytime", url: "",
      features: ["See your #1 cut, sharp", "10 AI haircut previews a month", "Your top 3 cuts"] },
    { id: "yearly",   name: "Yearly",   price: "CA$39.99", per: "/ year",  note: "CA$3.33 a month, billed yearly", badge: "Most popular", url: "",
      features: ["Everything in Monthly", "30 AI haircut previews a month", "Try any of the 42 ranked cuts", "Save 58%"] },
    { id: "lifetime", name: "Lifetime", price: "CA$79",    per: "once",    note: "Pay once, keep it forever", url: "",
      features: ["Everything in Yearly", "Every future Premium feature", "No subscription"] },
  ],
  premiumPrice: "from CA$3.33/mo",
  // Testing only: true shows the unlocked AI preview to everyone. Real unlocks need server-side checks.
  premiumPreview: false,

  // AI hairstyle preview. The Gemini key NEVER goes here; it's the GEMINI_API_KEY variable on Netlify.
  // Once deployed there, set this to "/.netlify/functions/hairstyle".
  hairAiEndpoint: "",
};
