/* Marketing site header and footer. */
import { CONFIG, TOKEN, NET } from "../../config.js";
import { esc } from "../../lib/format.js";
import { S } from "../../state.js";
import { wordmark } from "../../ui/components.js";

export function siteNav() {
  return `<header class="nav" id="nav"><div class="wrap in"><a href="#/" aria-label="VANTAGE home">${wordmark()}</a>
  <ul><li><button data-scroll="product">Product</button></li><li><button data-scroll="markets">Markets</button></li><li><button data-scroll="how">How it works</button></li><li><a href="#/docs">Documentation</a></li></ul>
  <div class="r"><a class="btn btn-primary btn-sm launch" href="#/app">Launch App</a><button class="btn btn-ghost btn-sm mm" data-act="menu" aria-label="Menu">☰</button></div></div>
  <div class="mobile-menu ${S.navOpen ? "open" : ""}"><button data-scroll="product">Product</button><button data-scroll="markets">Markets</button><button data-scroll="how">How it works</button><a href="#/docs">Documentation</a><a class="btn btn-primary w-full" style="margin-top:12px;color:#0B0C0F" href="#/app">Launch App</a></div></header>`;
}
export function siteFooter() {
  const soc = [["X", CONFIG.social.x], ["Discord", CONFIG.social.discord], ["GitHub", CONFIG.social.github]].filter(s => /^https:\/\//.test(s[1]));
  return `<footer><div class="wrap"><div class="cols">
  <div>${wordmark()}<p class="subtle" style="margin-top:16px;max-width:280px;font-size:13px">On-chain market strategy. The market is your territory.</p><p class="mono subtle" style="margin-top:12px;font-size:12px">${TOKEN.symbol} · <a href="${TOKEN.url}" target="_blank" rel="noopener" title="${TOKEN.address}">${TOKEN.address.slice(0, 6)}…${TOKEN.address.slice(-4)}</a></p></div>
  <div><h3 class="label">Product</h3><ul><li><a href="#/app">Overview</a></li><li><a href="#/app/map">Market Map</a></li><li><a href="#/app/sectors">Sectors</a></li><li><a href="#/app/leaderboard">Leaderboard</a></li></ul></div>
  <div><h3 class="label">Resources</h3><ul><li><a href="#/docs">Documentation</a></li><li><a href="#/docs?s=contract" data-scroll="contract">Smart contract</a></li><li><a href="#/docs?s=token" data-scroll="token">VANTAGE token</a></li><li><a href="#/docs?s=legal" data-scroll="legal">Legal</a></li>${soc.map(s => `<li><a href="${esc(s[1])}" target="_blank" rel="noopener">${s[0]}</a></li>`).join("")}</ul></div>
  <div><h3 class="label">Network</h3><ul><li>${NET.name}</li><li class="mono subtle" style="font-size:12px">Chain ID ${NET.id}</li>${NET.explorer ? `<li><a href="${NET.explorer}" target="_blank" rel="noopener">Block explorer</a></li>` : ""}</ul></div>
  </div></div><div class="legal"><div class="wrap"><p>VANTAGE is experimental software. Territories are in-app digital positions; they are not securities, equity, or claims on any company, and sector names are thematic labels only. Nothing here is financial advice. VANTAGE is not affiliated with or endorsed by Robinhood.</p><p style="margin-top:12px">© ${new Date().getFullYear()} VANTAGE</p></div></div></footer>`;
}
