/* Portfolio page. */
import { LIVE, NET } from "../../config.js";
import { esc, fmtEth, fmtToken, fmtUsd, label, pct } from "../../lib/format.js";
import { portfolio } from "../../data/stats.js";
import { S } from "../../state.js";
import { bar, empty, notDeployed, paidText, skelRows, srcTag, stat, txLink } from "../../ui/components.js";
import { activityList, snapOrLoading } from "./shared.js";
import { countdown } from "../../ui/countdown.js";
import { when } from "./sale.js";
import { ponsNote } from "./ponsNote.js";

function action(kind, text, enabled) {
  const busy = S.wd.kind !== "idle", mine = busy && S.wd.action === kind;
  return `<button class="btn btn-sm ${enabled ? "btn-primary" : "btn-secondary"}" style="margin-top:12px" data-act="${kind === "faucet" ? "faucet" : "withdraw"}" data-kind="${kind}" ${!enabled || busy ? "disabled" : ""}>${mine ? '<span class="spin"></span>' + (S.wd.kind === "sign" ? "Confirm in wallet" : "Confirming") : text}</button>`;
}
/* Money the contract owes this wallet: sale proceeds in two currencies, plus dropped rewards. */
function balances(sn, a) {
  const cell = (title, value, sub, button) => `<div>${stat(title, value, sub)}${button}</div>`;
  if (!a) return `<div class="panel mt">${skelRows(2)}</div>`;
  const faucetOk = NET.id !== 4663 && sn.symbol === "tVANTAGE";
  return `<div class="panel mt"><div class="panel-h"><div class="l"><h2>Balances</h2><span class="subtle" style="font-size:11.5px">credits stay in the contract until you withdraw</span></div></div><div class="stats g4">
  ${cell("ETH credit", fmtEth(a.ethCredit, 6), "ETH sales and unused payment", action("withdrawEth", "Withdraw ETH", a.ethCredit > 0n))}
  ${cell("Token credit", fmtToken(a.tokenCredit, sn.symbol), "from token sales", action("withdrawToken", "Withdraw tokens", a.tokenCredit > 0n))}
  ${cell("Rewards earned", fmtToken(a.earned, sn.symbol), "added at each 02:00 UTC drop; claim any time", action("claimRewards", "Claim rewards", a.earned > 0n))}
  ${cell("Wallet balance", fmtToken(a.tokenBalance, sn.symbol), faucetOk ? "test tokens have no value" : "in your wallet", faucetOk ? action("faucet", "Get test tokens", true) : "")}
  </div></div>`;
}
/* What this wallet would get from the pot as it stands. */
function nextDrop(sn, a) {
  const st = sn.state; if (!a) return "";
  const mine = st.dropWeightTime > 0n ? st.rewardPot * a.dropWeightTime / st.dropWeightTime : 0n;
  return `<p class="muted" style="margin-top:12px;font-size:12.5px">Next reward drop in ${countdown(st.nextDrop - st.now)} (${when(st.nextDrop)}, 02:00 UTC). ${a.dropWeightTime === 0n ? "Hold a territory to start building your share." : st.rewardPot === 0n ? "Nothing is in the pot yet. The hours you hold still count if a deposit arrives before the drop." : `Your estimated share of the current pot: <b>${fmtToken(mine, sn.symbol)}</b>, counting the time you've held since the last drop${a.weight > 0n ? " and assuming you keep your land until the next one" : ". You hold nothing now, but your earlier hours still count"}. It changes if the pot or ownership changes.`}</p>`;
}
export function portfolioPage() {
  const head = `<div class="intro"><div><h2>Portfolio</h2><p>Holdings for the connected wallet, read from contract state and on-chain events.</p></div><div style="display:flex;gap:8px;align-items:center">${LIVE && S.account ? `<a class="btn btn-secondary btn-sm" href="#/app/profile/${S.account}">My profile &amp; badges</a>` : ""}${srcTag(LIVE ? "live" : "unconfigured")}</div></div>`;
  if (!LIVE) return `<div class="page">${head}<div class="panel">${notDeployed("Your portfolio")}</div></div>`;
  if (!S.account) return `<div class="page">${head}<div class="panel">${empty("Connect a wallet", "Your holdings, cost basis and balances are read from the contract for the connected address.", '<button class="btn btn-primary" data-act="connect">Connect wallet</button>')}</div></div>`;
  const w = snapOrLoading(); if (w) return w;
  const pf = portfolio(S.account, S.snap.territories, S.events), maxS = Math.max(1, ...pf.bySector.map(x => x[1]));
  return `<div class="page">${head}
  <div class="panel"><div class="stats g4">${stat("Territories owned", pf.holdings.length)}${stat("Total acquisition value", fmtUsd(pf.cost), "paid for current holdings")}${stat("At current prices", fmtEth(pf.current), "ETH — what the next buyer would pay")}${stat("Reward weight", S.acct ? S.acct.weight.toString() : "—", S.acct && S.snap.state.totalWeight > 0n ? pct(Number(S.acct.weight), Number(S.snap.state.totalWeight)) + " of all weight" : "Standard 100 · Prime 200 · Core 300, plus neighbors")}</div></div>
  ${balances(S.snap, S.acct)}
  ${nextDrop(S.snap, S.acct)}
  ${ponsNote(S.snap)}
  <div class="two" style="grid-template-columns:1.5fr 1fr">
    <div class="panel"><div class="panel-h"><h2>Holdings</h2></div>${S.evLoading ? skelRows(4) : !pf.holdings.length ? empty("No territories yet", "Acquire an available territory from the Market Map to start building your position.", '<a class="lime" style="font-size:12.5px" href="#/app/map">Open the Market Map</a>') :
      `<div class="scroll-x"><table style="min-width:560px"><thead><tr><th>Territory</th><th>Sector</th><th class="r">Paid</th><th class="r">Current price</th><th class="r">Tx</th></tr></thead><tbody>${pf.holdings.map(({ t, ev }) => { const s = S.snap.sectors[t.sectorId]; return `<tr><td><a class="mono lime" href="#/app/map?t=${t.id}">${label(s?.code || "SEC", t.index)}</a></td><td class="muted">${esc(s?.name || "")}</td><td class="mono tab r">${ev ? paidText(ev) : "—"}</td><td class="mono tab r">${fmtEth(t.price)} ETH</td><td class="r">${ev ? txLink(ev.tx) : '<span class="faint">—</span>'}</td></tr>`; }).join("")}</tbody></table></div>`}</div>
    <div class="panel"><div class="panel-h"><h2>Sector distribution</h2></div>${!pf.bySector.length ? empty("No exposure yet") : `<ul style="list-style:none;padding:20px">${pf.bySector.map(([id, c]) => `<li style="margin-bottom:16px"><div style="display:flex;justify-content:space-between;font-size:12.5px"><span>${esc(S.snap.sectors[id]?.name || "")}</span><span class="mono muted">${c} · ${pct(c, pf.holdings.length)}</span></div><div style="margin-top:8px">${bar(c, maxS, true)}</div></li>`).join("")}</ul>`}</div>
  </div>
  <div class="panel mt"><div class="panel-h"><div class="l"><h2>Transaction history</h2><span class="subtle" style="font-size:11.5px">acquisitions and sales involving this wallet</span></div></div>${activityList(pf.history, 0, "No transactions for this wallet yet")}</div></div>`;
}
