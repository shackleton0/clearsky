// One specific product per plan step. Add an Amazon.ca ASIN (the code after /dp/ in a product URL)
// to link straight to the product page; without one the link goes to an Amazon.ca search.
// Both carry your Associates tag from config.js.
// Prices are approximate Canadian retail (CAD) and change often; the UI labels them as estimates.
import { CONFIG } from "./config.js";

export const PRODUCTS = {
  cleanser_sa:      { step: "Cleanser",      name: "Renewing SA Cleanser",                     brand: "CeraVe",          price: 20, size: "237 ml", asin: "" },
  cleanser_gentle:  { step: "Cleanser",      name: "Toleriane Hydrating Gentle Cleanser",      brand: "La Roche-Posay",  price: 23, size: "200 ml", asin: "" },
  cleanser_cream:   { step: "Cleanser",      name: "Hydrating Facial Cleanser",                brand: "CeraVe",          price: 19, size: "236 ml", asin: "" },
  cleanser_gelcream:{ step: "Cleanser",      name: "Gentle Skin Cleanser",                     brand: "Cetaphil",        price: 15, size: "250 ml", asin: "" },
  micellar:         { step: "First cleanse", name: "Micellar Cleansing Water",                 brand: "Garnier SkinActive", price: 10, size: "400 ml", asin: "" },
  niacinamide:      { step: "Serum",         name: "Niacinamide 10% + Zinc 1%",                brand: "The Ordinary",    price: 10, size: "30 ml", asin: "" },
  centella:         { step: "Serum",         name: "Madagascar Centella Ampoule",              brand: "SKIN1004",        price: 24, size: "100 ml", asin: "" },
  vitc:             { step: "Serum",         name: "Pure Vitamin C10 Serum",                   brand: "La Roche-Posay",  price: 55, size: "30 ml", asin: "" },
  eye_caffeine:     { step: "Eye",           name: "Caffeine Solution 5% + EGCG",              brand: "The Ordinary",    price: 12, size: "30 ml", asin: "" },
  eye_peptide:      { step: "Eye",           name: "Multi-Peptide Eye Serum",                  brand: "The Ordinary",    price: 22, size: "15 ml", asin: "" },
  moist_gel:        { step: "Moisturiser",   name: "Hydro Boost Water Gel",                    brand: "Neutrogena",      price: 25, size: "50 ml", asin: "" },
  moist_lotion:     { step: "Moisturiser",   name: "PM Facial Moisturizing Lotion",            brand: "CeraVe",          price: 22, size: "89 ml", asin: "" },
  moist_ceramide:   { step: "Moisturiser",   name: "Moisturizing Cream",                       brand: "CeraVe",          price: 22, size: "340 g", asin: "" },
  spf_mineral:      { step: "Sunscreen",     name: "Anthelios Mineral Zinc Oxide SPF 50",      brand: "La Roche-Posay",  price: 36, size: "50 ml", asin: "" },
  spf_sheer:        { step: "Sunscreen",     name: "Anthelios UVMune 400 Invisible Fluid SPF 50", brand: "La Roche-Posay", price: 38, size: "50 ml", asin: "" },
  retinoid_strong:  { step: "Retinoid",      name: "Retinol B3 Serum",                         brand: "La Roche-Posay",  price: 52, size: "30 ml", asin: "" },
  retinal:          { step: "Retinoid",      name: "RetrinAL 0.05 Cream",                      brand: "Avène",           price: 60, size: "30 ml", asin: "" },
  retinol:          { step: "Retinoid",      name: "Resurfacing Retinol Serum",                brand: "CeraVe",          price: 30, size: "30 ml", asin: "" },
  azelaic:          { step: "Treatment",     name: "Azelaic Acid Suspension 10%",              brand: "The Ordinary",    price: 14, size: "30 ml", asin: "" },
  bha:              { step: "Exfoliant",     name: "Skin Perfecting 2% BHA Liquid Exfoliant",  brand: "Paula's Choice",  price: 45, size: "118 ml", asin: "" },
};

export function buyUrl(p) {
  const tag = CONFIG.amazonTag ? encodeURIComponent(CONFIG.amazonTag) : "";
  if (p.asin) return `https://www.amazon.ca/dp/${p.asin}${tag ? `?tag=${tag}` : ""}`;
  return `https://www.amazon.ca/s?k=${encodeURIComponent(`${p.brand} ${p.name}`)}${tag ? `&tag=${tag}` : ""}`;
}
