import { CONFIG } from "./config.js";
import { localPlan, region } from "./region.js";

const esc = (t) => String(t).replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]);
const TICK = '<svg viewBox="0 0 16 16" aria-hidden="true"><path d="M3.5 8.5l3 3 6-7"/></svg>';
const el = document.getElementById("plans");

el.innerHTML = (CONFIG.plans || []).map(localPlan).map((p) => `
  <article class="plan-card glass${p.badge ? " featured" : ""}">
    ${p.badge ? `<span class="plan-badge">${esc(p.badge)}</span>` : ""}
    <h3>${esc(p.name)}</h3>
    <p class="plan-price"><b>${esc(p.price)}</b><span>${esc(p.per)}</span></p>
    <p class="plan-sub">${esc(p.note)}</p>
    <ul>${p.features.map((f) => `<li>${TICK}${esc(f)}</li>`).join("")}</ul>
    <a class="btn ${p.badge ? "btn-ink" : ""} plan-cta" ${p.url ? `href="${esc(p.url)}"` : 'href="#" data-soon'}>Choose ${esc(p.name)}</a>
    <small class="plan-msg"></small>
  </article>`).join("");

el.querySelectorAll("[data-soon]").forEach((a) => a.addEventListener("click", (e) => {
  e.preventDefault();
  a.nextElementSibling.textContent = "Launching soon.";
}));

const fine = document.querySelector(".pricing-fine");
if (fine) fine.textContent = fine.textContent.replace("Prices in Canadian dollars.", region() === "US" ? "Prices in US dollars." : "Prices in Canadian dollars.");
