// Product picks for each plan step. One main pick plus a budget alternative where useful.
// Prices are approximate Canadian retail (CAD) and change often; the UI labels them as estimates.
import { CONFIG } from "./config.js";

export const PRODUCTS = {
  cleanser_sa:      { step: "Cleanser",      name: "Renewing SA Cleanser",                     brand: "CeraVe",          price: 20, size: "237 ml", alt: { brand: "La Roche-Posay", name: "Effaclar Purifying Foaming Gel", price: 26 } },
  cleanser_gentle:  { step: "Cleanser",      name: "Toleriane Hydrating Gentle Cleanser",      brand: "La Roche-Posay",  price: 23, size: "200 ml", alt: { brand: "Vanicream", name: "Gentle Facial Cleanser", price: 15 } },
  cleanser_cream:   { step: "Cleanser",      name: "Hydrating Facial Cleanser",                brand: "CeraVe",          price: 19, size: "236 ml", alt: { brand: "Vanicream", name: "Gentle Facial Cleanser", price: 15 } },
  cleanser_gelcream:{ step: "Cleanser",      name: "Gentle Skin Cleanser",                     brand: "Cetaphil",        price: 15, size: "250 ml", alt: { brand: "CeraVe", name: "Foaming Facial Cleanser", price: 19 } },
  micellar:         { step: "First cleanse", name: "Micellar Cleansing Water",                 brand: "Garnier SkinActive", price: 10, size: "400 ml" },
  niacinamide:      { step: "Serum",         name: "Niacinamide 10% + Zinc 1%",                brand: "The Ordinary",    price: 10, size: "30 ml", tip: "If it stings, mix it into your moisturiser for the first two weeks." },
  centella:         { step: "Serum",         name: "Madagascar Centella Ampoule",              brand: "SKIN1004",        price: 24, size: "100 ml", alt: { brand: "The Ordinary", name: "Niacinamide 10% + Zinc 1%", price: 10 } },
  vitc:             { step: "Serum",         name: "Pure Vitamin C10 Serum",                   brand: "La Roche-Posay",  price: 55, size: "30 ml", alt: { brand: "The Ordinary", name: "Ascorbyl Glucoside Solution 12%", price: 17 } },
  eye_caffeine:     { step: "Eye",           name: "Caffeine Solution 5% + EGCG",              brand: "The Ordinary",    price: 12, size: "30 ml" },
  eye_peptide:      { step: "Eye",           name: "Multi-Peptide Eye Serum",                  brand: "The Ordinary",    price: 22, size: "15 ml" },
  moist_gel:        { step: "Moisturiser",   name: "Hydro Boost Water Gel",                    brand: "Neutrogena",      price: 25, size: "50 ml" },
  moist_lotion:     { step: "Moisturiser",   name: "PM Facial Moisturizing Lotion",            brand: "CeraVe",          price: 22, size: "89 ml" },
  moist_ceramide:   { step: "Moisturiser",   name: "Moisturizing Cream",                       brand: "CeraVe",          price: 22, size: "340 g" },
  spf_mineral:      { step: "Sunscreen",     name: "Anthelios Mineral Zinc Oxide SPF 50",      brand: "La Roche-Posay",  price: 36, size: "50 ml", tip: "Two finger-lengths for face and neck, every morning." },
  spf_sheer:        { step: "Sunscreen",     name: "Anthelios UVMune 400 Invisible Fluid SPF 50", brand: "La Roche-Posay", price: 38, size: "50 ml", tip: "Two finger-lengths for face and neck, every morning.", alt: { brand: "Bioré", name: "UV Aqua Rich Watery Essence SPF 50", price: 22 } },
  retinoid_strong:  { step: "Retinoid",      name: "Retinol B3 Serum",                         brand: "La Roche-Posay",  price: 52, size: "30 ml", tip: "Adapalene 0.1% works better for texture but needs a prescription in Canada. Ask your doctor or pharmacist.", alt: { brand: "The Ordinary", name: "Granactive Retinoid 2% Emulsion", price: 15 } },
  retinal:          { step: "Retinoid",      name: "RetrinAL 0.05 Cream",                      brand: "Avène",           price: 60, size: "30 ml", alt: { brand: "The Ordinary", name: "Granactive Retinoid 2% Emulsion", price: 15 } },
  retinol:          { step: "Retinoid",      name: "Resurfacing Retinol Serum",                brand: "CeraVe",          price: 30, size: "30 ml", alt: { brand: "The Ordinary", name: "Retinol 0.2% in Squalane", price: 9 } },
  azelaic:          { step: "Treatment",     name: "Azelaic Acid Suspension 10%",              brand: "The Ordinary",    price: 14, size: "30 ml" },
  bha:              { step: "Exfoliant",     name: "Skin Perfecting 2% BHA Liquid Exfoliant",  brand: "Paula's Choice",  price: 45, size: "118 ml", alt: { brand: "The Ordinary", name: "Salicylic Acid 2% Solution", price: 10 } },
};

export function buyUrl(brand, name) {
  const q = encodeURIComponent(`${brand} ${name}`);
  const tag = CONFIG.amazonTag ? `&tag=${encodeURIComponent(CONFIG.amazonTag)}` : "";
  return `https://www.amazon.ca/s?k=${q}${tag}`;
}
