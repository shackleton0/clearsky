// Your products: everything your routine uses, in one place you can always find (Products tab).
import { loadMe } from "./snapshot.js";
import { renderShop } from "./plan.js";
import { accountsOn, initAuth, mountNavAccount } from "./auth.js";
import "./sync.js";

const root = document.getElementById("products");
function render() {
  const me = loadMe();
  if (!me) {
    root.innerHTML = `<div class="td-empty glass"><p class="label">Your products</p><h1>Scan first, then your list shows up here.</h1>
      <p class="muted">Your products are picked from your scan: the right cleanser, moisturiser and sunscreen for your skin. It takes about a minute.</p>
      <a class="btn btn-ink" href="start.html">Start my scan</a></div>`;
    return;
  }
  root.innerHTML = `<header class="td-head"><div><p class="label">Your routine</p><h1>Your products</h1>
      <p class="td-hello">Everything your routine uses. Start with the first few, tick what you already have.</p></div></header>
    <div class="block glass pr-block"><div class="shop" id="prShop"></div></div>`;
  renderShop(root.querySelector("#prShop"), me.regimen);
}
window.addEventListener("clearsky:synced", render);
render();
if (accountsOn()) { mountNavAccount(); initAuth(); }
