// Clearsky settings. Safe to commit: nothing secret goes in this file.
export const CONFIG = {
  // Amazon Associates tag (e.g. "clearsky-20"). Leave empty until your Associates account is approved.
  amazonTag: "",

  // AI hairstyle preview. The Gemini API key must NEVER go in this file or anywhere in the site's code.
  // It lives on the server as the GEMINI_API_KEY environment variable (see netlify/functions/hairstyle.mjs).
  // Once the site is deployed on Netlify with that variable set, change this to "/.netlify/functions/hairstyle".
  // While it's empty, the feature shows as "Coming soon".
  hairAiEndpoint: "",
};
