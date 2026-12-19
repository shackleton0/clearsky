// One specific product per plan step. Add an Amazon.ca ASIN (the code after /dp/ in a product URL)
// to link straight to the product page; without one the link goes to an Amazon.ca search.
// Both carry your Associates tag from config.js.
// Prices are approximate Canadian retail (CAD) and change often; the UI labels them as estimates.
import { CONFIG } from "./config.js";

export const PRODUCTS = {
  cleanser_sa:      { step: "Cleanser",      name: "Renewing SA Cleanser",                     brand: "CeraVe",          price: 20, size: "237 ml", asin: "", fixes: "Oily T-zone and clogged pores", how: "Salicylic acid dissolves oil inside the pore, so pores look smaller and clog less." },
  cleanser_gentle:  { step: "Cleanser",      name: "Toleriane Hydrating Gentle Cleanser",      brand: "La Roche-Posay",  price: 23, size: "200 ml", asin: "", fixes: "Redness and irritation", how: "Cleans without stripping, so a reactive barrier can settle down." },
  cleanser_cream:   { step: "Cleanser",      name: "Hydrating Facial Cleanser",                brand: "CeraVe",          price: 19, size: "236 ml", asin: "", fixes: "Dryness and tightness", how: "Ceramides and glycerin clean while putting moisture back." },
  cleanser_gelcream:{ step: "Cleanser",      name: "Gentle Skin Cleanser",                     brand: "Cetaphil",        price: 15, size: "250 ml", asin: "", fixes: "Daily buildup", how: "Gentle enough for twice a day without drying you out." },
  micellar:         { step: "First cleanse", name: "Micellar Cleansing Water",                 brand: "Garnier SkinActive", price: 10, size: "400 ml", asin: "", fixes: "Leftover sunscreen and oil", how: "Lifts sunscreen first so your cleanser can reach the skin." },
  niacinamide:      { step: "Serum",         name: "Niacinamide 10% + Zinc 1%",                brand: "The Ordinary",    price: 10, size: "30 ml", asin: "", fixes: "Shine, redness and visible pores", how: "Niacinamide slows oil production and strengthens the skin barrier." },
  centella:         { step: "Serum",         name: "Madagascar Centella Ampoule",              brand: "SKIN1004",        price: 24, size: "100 ml", asin: "", fixes: "Redness and sensitivity", how: "Centella calms inflammation and helps irritated skin repair." },
  vitc:             { step: "Serum",         name: "Pure Vitamin C10 Serum",                   brand: "La Roche-Posay",  price: 55, size: "30 ml", asin: "", fixes: "Dullness and uneven tone", how: "Vitamin C brightens and shields skin from sun and pollution damage." },
  eye_caffeine:     { step: "Eye",           name: "Caffeine Solution 5% + EGCG",              brand: "The Ordinary",    price: 12, size: "30 ml", asin: "", fixes: "Puffiness and dark circles", how: "Caffeine constricts tiny blood vessels, so the under-eye looks less shadowed." },
  eye_peptide:      { step: "Eye",           name: "Multi-Peptide Eye Serum",                  brand: "The Ordinary",    price: 22, size: "15 ml", asin: "", fixes: "Dark circles and fine lines", how: "Peptides support collagen in the thin skin under the eyes." },
  moist_gel:        { step: "Moisturiser",   name: "Hydro Boost Water Gel",                    brand: "Neutrogena",      price: 25, size: "50 ml", asin: "", fixes: "Dehydration, without shine", how: "Hyaluronic acid adds water, not oil." },
  moist_lotion:     { step: "Moisturiser",   name: "PM Facial Moisturizing Lotion",            brand: "CeraVe",          price: 22, size: "89 ml", asin: "", fixes: "Barrier upkeep", how: "Ceramides and niacinamide keep skin balanced overnight." },
  moist_ceramide:   { step: "Moisturiser",   name: "Moisturizing Cream",                       brand: "CeraVe",          price: 22, size: "340 g", asin: "", fixes: "Dry, flaky patches", how: "Ceramides rebuild the barrier that holds moisture in." },
  spf_mineral:      { step: "Sunscreen",     name: "Anthelios Mineral Zinc Oxide SPF 50",      brand: "La Roche-Posay",  price: 36, size: "50 ml", asin: "", fixes: "Sun damage, dark spots and early ageing", how: "Zinc oxide blocks UV without irritating sensitive skin. The sun causes most visible ageing." },
  spf_sheer:        { step: "Sunscreen",     name: "Anthelios UVMune 400 Invisible Fluid SPF 50", brand: "La Roche-Posay", price: 38, size: "50 ml", asin: "", fixes: "Sun damage, dark spots and early ageing", how: "Broad-spectrum filters block UVA and UVB with no white cast. The sun causes most visible ageing." },
  retinoid_strong:  { step: "Retinoid",      name: "Retinol B3 Serum",                         brand: "La Roche-Posay",  price: 52, size: "30 ml", asin: "", fixes: "Rough texture, marks and fine lines", how: "Retinoids speed up skin renewal, so new skin comes through smoother." },
  retinal:          { step: "Retinoid",      name: "RetrinAL 0.05 Cream",                      brand: "Avène",           price: 60, size: "30 ml", asin: "", fixes: "Early fine lines and texture", how: "Retinal is a fast-acting retinoid that stays gentle on skin." },
  retinol:          { step: "Retinoid",      name: "Resurfacing Retinol Serum",                brand: "CeraVe",          price: 30, size: "30 ml", asin: "", fixes: "Texture and fine lines", how: "A low-strength retinoid that builds results slowly with little irritation." },
  azelaic:          { step: "Treatment",     name: "Azelaic Acid Suspension 10%",              brand: "The Ordinary",    price: 14, size: "30 ml", asin: "", fixes: "Redness, bumps and dark marks", how: "Azelaic acid calms redness and fades leftover marks." },
  bha:              { step: "Exfoliant",     name: "Skin Perfecting 2% BHA Liquid Exfoliant",  brand: "Paula's Choice",  price: 45, size: "118 ml", asin: "", fixes: "Blackheads and shine", how: "Exfoliates inside the pore to clear buildup." },
};

export function buyUrl(p) {
  const tag = CONFIG.amazonTag ? encodeURIComponent(CONFIG.amazonTag) : "";
  if (p.asin) return `https://www.amazon.ca/dp/${p.asin}${tag ? `?tag=${tag}` : ""}`;
  return `https://www.amazon.ca/s?k=${encodeURIComponent(`${p.brand} ${p.name}`)}${tag ? `&tag=${tag}` : ""}`;
}

// Budget swaps: a cheaper drugstore pick that does the same job, for each step. "skip" means the
// step is optional and fine to leave out if money is tight. Prices are rough CAD estimates.
export const BUDGET = {
  cleanser_sa:       { brand: "Neutrogena", name: "Oil-Free Acne Wash", price: 11 },
  cleanser_gentle:   { brand: "Cetaphil", name: "Gentle Skin Cleanser", price: 15 },
  cleanser_cream:    { brand: "Simple", name: "Kind to Skin Moisturising Facial Wash", price: 9 },
  cleanser_gelcream: { brand: "Life Brand", name: "Gentle Skin Cleanser", price: 9 },
  centella:          "skip",
  vitc:              { brand: "The Ordinary", name: "Ascorbyl Glucoside Solution 12%", price: 18 },
  eye_peptide:       { brand: "The Ordinary", name: "Caffeine Solution 5% + EGCG", price: 12 },
  moist_gel:         { brand: "The Ordinary", name: "Natural Moisturizing Factors + HA", price: 11 },
  moist_lotion:      { brand: "The Ordinary", name: "Natural Moisturizing Factors + HA", price: 11 },
  moist_ceramide:    { brand: "Life Brand", name: "Moisturizing Cream", price: 11 },
  spf_mineral:       { brand: "Neutrogena", name: "Sheer Zinc Face SPF 50", price: 20 },
  spf_sheer:         { brand: "Ombrelle", name: "Ultra Light Advanced Lotion SPF 50", price: 18 },
  retinoid_strong:   { brand: "The Ordinary", name: "Retinol 0.5% in Squalane", price: 13 },
  retinal:           { brand: "The Ordinary", name: "Retinal 0.2% Emulsion", price: 25 },
  retinol:           { brand: "The Ordinary", name: "Retinol 0.2% in Squalane", price: 11 },
  bha:               { brand: "The Ordinary", name: "Salicylic Acid 2% Solution", price: 11 },
};
