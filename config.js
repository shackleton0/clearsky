// Clearsky settings. Safe to commit: nothing secret goes in this file.
export const CONFIG = {
  // Amazon Associates (amazon.ca) tracking ID, e.g. "clearsky0c-20". Every product link carries it.
  amazonTag: "",

  // Premium. upgradeUrl = your Stripe Payment Link (https://buy.stripe.com/...). Empty shows "Premium launches soon".
  upgradeUrl: "",
  premiumPrice: "CA$7.99",
  // Testing only: true shows the unlocked AI preview to everyone. Real unlocks need server-side checks.
  premiumPreview: false,

  // AI hairstyle preview. The Gemini key NEVER goes here; it's the GEMINI_API_KEY variable on Netlify.
  // Once deployed there, set this to "/.netlify/functions/hairstyle".
  hairAiEndpoint: "",
};
