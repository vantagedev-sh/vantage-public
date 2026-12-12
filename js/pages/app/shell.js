/* App shell: side nav, top bar, wallet button and page switch. */
import { LEGACY, LIVE, NET } from "../../config.js";
import { fmtEth, short } from "../../lib/format.js";
import { S } from "../../state.js";
import { empty, wordmark } from "../../ui/components.js";
import { NAV } from "../../router.js";
import { overviewPage } from "./overview.js";
import { mapPage } from "./map.js";
import { sectorPage, sectorsPage } from "./sectors.js";
import { leaderboardPage } from "./leaderboard.js";
import { portfolioPage } from "./portfolio.js";
import { activityPage } from "./activity.js";
import { adminPage, canAdmin } from "./admin.js";
import { profilePage } from "./profile.js";
import { sponsorsPage } from "./sponsors.js";
import { legacyOwed, legacyPage, withUsd } from "./legacy.js";

function walletBtn() {
  if (!S.account) return `<button class="btn btn-primary" data-act="connect">Connect wallet</button>`;
  if (S.chainId !== NET.id) return `<button class="btn btn-warn" data-act="switch">Switch to ${NET.name}</button>`;
  return `<button class="wallet" data-act="disconnect" title="Disconnect ${S.account}"><i></i>${short(S.account)}${S.balance !== null ? `<span class="subtle bal">${fmtEth(S.balance, 4)} ETH</span>` : ""}</button>`;
}
const ADMIN_NAV = ["/app/admin", "Admin", '<circle cx="8" cy="8" r="2.5"/><path d="M8 1.5v2M8 12.5v2M1.5 8h2M12.5 8h2M3.4 3.4l1.4 1.4M11.2 11.2l1.4 1.4M12.6 3.4l-1.4 1.4M4.8 11.2l-1.4 1.4"/>'];
/* Sale proceeds are held in the contract, not sent automatically, so remind the owner to withdraw them. */
function legacyPrompt() {
  if (!LEGACY || !S.account || S.chainId !== NET.id || !legacyOwed() || location.hash.startsWith("#/app/legacy")) return "";
  const l = S.legacy;
  return `<div class="page" style="padding-bottom:0"><div class="sale" role="status"><b>${withUsd(l.credit + l.earned)} is waiting on the previous contract</b><span>It was earned before the move to the new contract. It stays yours until you take it out.</span><a class="btn btn-primary btn-sm" href="#/app/legacy">Open</a></div></div>`;
}
function creditPrompt() {
  const a = S.acct;
  if (!LIVE || !S.account || S.chainId !== NET.id || !a || a.ethCredit <= 0n) return "";
  const busy = S.wd.kind !== "idle", mine = busy && S.wd.action === "withdrawEth";
  return `<div class="page" style="padding-bottom:0"><div class="sale" role="status"><b>${fmtEth(a.ethCredit, 6)} ETH is ready to withdraw</b><span>When someone takes over a territory of yours, your share is held for you in the contract. It isn't sent to your wallet until you withdraw it.</span><button class="btn btn-primary btn-sm" data-act="withdraw" data-kind="withdrawEth" ${busy ? "disabled" : ""}>${mine ? '<span class="spin"></span>' + (S.wd.kind === "sign" ? "Confirm in wallet" : "Confirming") : "Withdraw ETH"}</button></div></div>`;
}
export function appShell(path, q) {
  const items = canAdmin() ? [...NAV, ADMIN_NAV] : NAV;
  const cur = items.find(n => n[0] === "/app" ? path === "/app" : path.startsWith(n[0]));
  const navHtml = items.map(n => { const on = n === cur; return `<a class="it ${on ? "on" : ""}" href="#${n[0]}" ${on ? 'aria-current="page"' : ""}><svg viewBox="0 0 16 16" fill="none" stroke="currentColor" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round">${n[2]}</svg>${n[1]}</a>`; }).join("");
  let page;
  if (path === "/app") page = overviewPage();
  else if (path === "/app/map") page = mapPage(q);
  else if (path === "/app/sectors") page = sectorsPage();
  else if (path.startsWith("/app/sectors/")) page = sectorPage(decodeURIComponent(path.split("/")[3]));
  else if (path === "/app/leaderboard") page = leaderboardPage();
  else if (path === "/app/portfolio") page = portfolioPage();
  else if (path === "/app/activity") page = activityPage();
  else if (path === "/app/sponsors") page = sponsorsPage();
  else if (path === "/app/legacy" && LEGACY) page = legacyPage();
  else if (path === "/app/admin") page = adminPage();
  else if (path.startsWith("/app/profile/")) page = profilePage((path.split("/")[3] || "").toLowerCase());
  else page = `<div class="page">${empty("Page not found", "", '<a class="btn btn-secondary btn-sm" href="#/app">Overview</a>')}</div>`;
  return `<div class="app">
  ${S.navOpen ? `<div class="overlay" data-act="closenav"></div>` : ""}
  <aside class="side-nav ${S.navOpen ? "open" : ""}"><div class="top"><a href="#/">${wordmark()}</a>${S.navOpen ? `<button class="btn btn-ghost btn-sm" data-act="closenav" aria-label="Close menu">&times;</button>` : ""}</div><nav aria-label="Application">${navHtml}</nav><div class="ft"><a href="#/docs">Documentation</a></div></aside>
  <div class="main">
    <header class="topbar"><button class="btn btn-ghost btn-sm only-m" style="padding:0 8px" data-act="opennav" aria-label="Open menu">☰</button><h1>${path.startsWith("/app/profile/") ? "Profile" : cur ? cur[1] : path === "/app/legacy" ? "Previous contract" : "VANTAGE"}</h1>
      <div class="r"><span class="net"><i></i><span class="nm">${NET.name}</span><span class="mono subtle" style="font-size:11px">${NET.id}</span></span>${walletBtn()}</div></header>
    ${!LIVE ? `<div class="banner">The game isn't set up on this site yet. The map shows labelled sample data, and buying is switched off. <a href="#/docs?s=data" data-scroll="data" style="text-decoration:underline">What sample data means</a></div>` : ""}
    ${creditPrompt()}${legacyPrompt()}<main>${page}</main>
  </div></div>`;
}
