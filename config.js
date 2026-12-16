// Clearsky settings. Safe to commit: nothing secret goes in this file.
export const CONFIG = {
  // Amazon Associates (amazon.ca) tracking ID, e.g. "clearsky0c-20". Every product link carries it.
  amazonTag: "",

  // Premium plans shown on pricing.html. Paste each plan's Stripe Payment Link (https://buy.stripe.com/...)
  // into its url. Empty url shows "Launching soon" on that plan's button.
  plans: [
    { id: "plus", name: "Plus", price: "CA$4.99", per: "/ month", note: "Track and keep your results", url: "",
      features: ["Save every scan and see your history", "Monthly progress check-in, side by side", "Your full colour palette for clothes and glasses", "Download your report as a PDF", "Restock reminders for your products"] },
    { id: "pro", name: "Pro", price: "CA$9.99", per: "/ month", note: "See the changes before you make them", badge: "Most popular", url: "",
      features: ["Everything in Plus", "20 AI haircut previews a month", "Try any of the 42 cuts ranked for you", "Hair colour previews", "Beard and brow shape previews", "Glasses frames matched to your face"] },
    { id: "elite", name: "Elite", price: "CA$19.99", per: "/ month", note: "For people who want it all", url: "",
      features: ["Everything in Pro", "Unlimited AI previews", "Routine updated every month as your skin changes", "Before-and-after progress reel", "Priority generation", "Early access to new features"] },
  ],
  premiumPrice: "from CA$4.99/month",
  // Testing only: true shows the unlocked AI preview to everyone. Real unlocks need server-side checks.
  premiumPreview: false,

  // AI hairstyle preview. The Gemini key NEVER goes here; it's the GEMINI_API_KEY variable on Netlify.
  // Once deployed there, set this to "/.netlify/functions/hairstyle".
  hairAiEndpoint: "",
};
