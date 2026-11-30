/* App overview page. */
import { LIVE } from "../../config.js";
import { esc, fmtEth, fmtUsd, pct } from "../../lib/format.js";
import { leaderboard, portfolio, sectorStats } from "../../data/stats.js";
import { S } from "../../state.js";
import { bar, empty, notDeployed, srcTag, stat } from "../../ui/components.js";
import { player } from "../../ui/badges.js";
import { activityList, snapOrLoading } from "./shared.js";
import { saleBanner } from "./sale.js";

export function overviewPage() {
  const w = snapOrLoading(); if (w) return w;
  const sn = S.snap, owned = sn.territories.filter(t => t.owned).length, total = sn.territories.length, live = sn.source === "live";
  const secs = sn.sectors.map(s => ({ s, st: sectorStats(s, sn.territories, S.events) }));
  const leaders = live ? leaderboard(sn.territories, S.events, "territories").slice(0, 5) : [];
  const pf = live && S.account ? portfolio(S.account, sn.territories, S.events) : null;
  return `<div class="page">${saleBanner(sn)}
  <div class="panel"><div class="panel-h"><div class="l"><h2>Market</h2>${srcTag(sn.source)}</div><a class="btn btn-secondary btn-sm" href="#/app/map">Open map</a></div>
  <div class="stats g5">${stat("Total territories", total)}${stat("Available", total - owned, pct(total - owned, total) + " of supply")}${stat("Owned", owned)}${stat("Active sectors", secs.filter(x => x.st.owned > 0).length + "/" + secs.length)}${stat("Your territories", pf ? pf.holdings.length : "—", !S.account ? "Connect a wallet" : !live ? "Needs live data" : "")}</div></div>
  <div class="two">
    <div class="panel"><div class="panel-h"><div class="l"><h2>Recent acquisitions</h2>${srcTag(LIVE ? "live" : "unconfigured")}</div><a class="subtle" style="font-size:12px" href="#/app/activity">View all</a></div>${activityList(S.events, 7)}</div>
    <div class="stack">
      <div class="panel"><div class="panel-h"><h2>Your position</h2></div>${!LIVE ? notDeployed("Your position") : !S.account ? empty("No wallet connected", "Connect a wallet to see your territories, cost basis and ETH credit.", '<button class="btn btn-primary btn-sm" data-act="connect">Connect wallet</button>') :
        `<div class="stats g2">${stat("Holdings", pf.holdings.length)}${stat("Cost basis", fmtUsd(pf.cost), "paid for current holdings")}${stat("At current prices", fmtEth(pf.current), "ETH")}${stat("ETH credit", S.acct ? fmtEth(S.acct.ethCredit) : "—", '<a href="#/app/portfolio">Withdraw in Portfolio</a>')}</div>`}</div>
      <div class="panel"><div class="panel-h"><h2>Top participants</h2><a class="subtle" style="font-size:12px" href="#/app/leaderboard">Leaderboard</a></div>${!LIVE ? notDeployed("Rankings") : !leaders.length ? empty("No participants yet", "Rankings are built from on-chain ownership and acquisitions.") :
        `<ol class="list">${leaders.map(r => `<li style="display:flex;align-items:center;gap:12px;padding:10px 16px"><span class="mono subtle" style="width:20px;font-size:11.5px">${r.rank}</span><span style="flex:1">${player(r.account)}</span><span class="mono tab" style="font-size:12px">${r.owned}</span></li>`).join("")}</ol>`}</div>
    </div>
  </div>
  <div class="panel mt"><div class="panel-h"><div class="l"><h2>Sectors</h2>${srcTag(sn.source)}</div></div><div class="sector-cards">${secs.map(({ s, st }) => `<a href="#/app/sectors/${s.slug}"><div style="display:flex;justify-content:space-between;align-items:baseline"><span style="font-size:13px;font-weight:500">${esc(s.name)}</span><span class="mono subtle" style="font-size:11px">${s.code}</span></div><div class="mono tab" style="margin-top:16px;font-size:20px">${pct(st.owned, st.total)}</div><div class="subtle" style="font-size:11.5px">claimed · ${st.available} available</div><div style="margin-top:16px">${bar(st.owned, st.total)}</div></a>`).join("")}</div></div>
  </div>`;
}

