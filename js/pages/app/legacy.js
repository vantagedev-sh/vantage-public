/* What a wallet can still take out of the previous contract. */
import { LEGACY, NET } from "../../config.js";
import { eq, fmtEth, fmtUsd, short } from "../../lib/format.js";
import { S } from "../../state.js";
import { button, panel, rows } from "./adminParts.js";
import { weiToUsd } from "./calculator.js";

export const legacyOwed = () => !!S.legacy && S.legacy.account === S.account && (S.legacy.credit > 0n || S.legacy.earned > 0n);

/* An ETH amount with its dollar value beside it, at the contract's price feed. USDT tracks the dollar. */
export const withUsd = wei => `${fmtEth(wei, 6)} ETH` + (S.snap?.ethUsd > 0n ? ` <span class="subtle">≈ ${fmtUsd(weiToUsd(S.snap, wei))}</span>` : "");

function potPanel() {
  const g = S.legacyPot;
  if (!g) return panel("Reward pot", `<p class="muted">Loading the reward pot…</p>`);
  const when = ts => new Date(ts * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
  // While a pot is waiting, each wallet's slice is its weight × time held over everyone's. Once it has dropped, `earned` is exact.
  const waiting = g.pot > 0n;
  const rows = g.rows.map(r => ({ ...r, amount: r.earned + (waiting && g.total > 0n ? g.pot * r.weightTime / g.total : 0n), pct: waiting && g.total > 0n ? Number(r.weightTime * 10000n / g.total) / 100 : 0 }))
    .filter(r => r.amount > 0n).sort((a, b) => a.amount === b.amount ? 0 : a.amount > b.amount ? -1 : 1);
  const status = waiting
    ? `Pays out at ${when(g.nextDrop)} (02:00 UTC). Amounts are estimates until then. They won't change, because the old contract is paused.`
    : "The last drop has been paid into each wallet's rewards. Amounts below are ready to claim.";
  const body = rows.length
    ? `<div class="scroll-x"><table style="min-width:420px"><thead><tr><th>Wallet</th>${waiting ? '<th class="r">Share</th>' : ""}<th class="r">${waiting ? "Estimated" : "To claim"}</th></tr></thead><tbody>${rows.map(r => `<tr><td class="mono">${short(r.wallet, 6)}${S.account && eq(r.wallet, S.account) ? " (you)" : ""}</td>${waiting ? `<td class="r">${r.pct.toFixed(2)}%</td>` : ""}<td class="r">${withUsd(r.amount)}</td></tr>`).join("")}</tbody></table></div>`
    : `<p class="muted">No wallet has rewards waiting.</p>`;
  return panel("Reward pot", `${waiting ? `<p style="font-size:22px;font-weight:500">${withUsd(g.pot)}</p>` : ""}<p class="muted" style="font-size:13px;margin:6px 0 14px">${status} A wallet's share follows how much land it held, and for how long, since the last drop. Wallets that lost land are still paid for the hours they held it.</p>${body}`);
}

export function legacyPage() {
  const link = `${NET.explorer}/address/${LEGACY}`;
  const intro = `<p class="muted" style="font-size:14px;max-width:640px;margin-bottom:16px">VANTAGE moved to a new contract. Everyone's territories were carried over automatically. ETH and rewards you had already earned are still held by the previous contract, and only you can take them out. Nothing expires.</p>`;
  let body;
  if (!S.account) body = `<p>Connect the wallet you used before to see what is waiting for you.</p><button class="btn btn-primary" data-act="connect" style="margin-top:12px">Connect wallet</button>`;
  else if (!S.legacy || S.legacy.account !== S.account) body = `<p class="muted">Checking the previous contract…</p>`;
  else {
    const l = S.legacy;
    body = rows([["ETH from takeovers and unused payments", withUsd(l.credit)], ["Rewards earned", withUsd(l.earned)]])
      + `<div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap">${button("legacywithdrawEth", "Withdraw ETH", `data-act="legacy" data-kind="withdrawEth" ${l.credit === 0n ? "disabled" : ""}`, l.credit > 0n ? "btn-primary" : "btn-secondary")}${button("legacyclaimRewards", "Claim rewards", `data-act="legacy" data-kind="claimRewards" ${l.earned === 0n ? "disabled" : ""}`, l.earned > 0n ? "btn-primary" : "btn-secondary")}</div>`
      + (l.credit === 0n && l.earned === 0n ? `<p class="faint" style="font-size:12px;margin-top:12px">This wallet has nothing waiting on the previous contract.</p>` : "");
  }
  return `<div class="page">${intro}<div class="admin-grid">${panel("Previous contract", body)}${potPanel()}${panel("Do it without this site", `<p class="muted" style="font-size:13px">Open the contract on the block explorer, choose Contract, then Write contract, connect your wallet and call <b>withdrawEth</b> or <b>claimRewards</b>.</p><p style="margin-top:10px"><a class="btn btn-secondary btn-sm" href="${link}" target="_blank" rel="noopener">View on block explorer</a></p>`)}</div></div>`;
}
