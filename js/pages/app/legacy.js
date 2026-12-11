/* What a wallet can still take out of the previous contract. */
import { LEGACY, NET } from "../../config.js";
import { fmtEth } from "../../lib/format.js";
import { S } from "../../state.js";
import { button, panel, rows } from "./adminParts.js";

export const legacyOwed = () => !!S.legacy && S.legacy.account === S.account && (S.legacy.credit > 0n || S.legacy.earned > 0n);

export function legacyPage() {
  const link = `${NET.explorer}/address/${LEGACY}`;
  const intro = `<p class="muted" style="font-size:14px;max-width:640px;margin-bottom:16px">VANTAGE moved to a new contract. Everyone's territories were carried over automatically. ETH and rewards you had already earned are still held by the previous contract, and only you can take them out. Nothing expires.</p>`;
  let body;
  if (!S.account) body = `<p>Connect the wallet you used before to see what is waiting for you.</p><button class="btn btn-primary" data-act="connect" style="margin-top:12px">Connect wallet</button>`;
  else if (!S.legacy || S.legacy.account !== S.account) body = `<p class="muted">Checking the previous contract…</p>`;
  else {
    const l = S.legacy;
    body = rows([["ETH from takeovers and unused payments", fmtEth(l.credit, 6) + " ETH"], ["Rewards earned", fmtEth(l.earned, 6) + " ETH"]])
      + `<div style="display:flex;gap:8px;margin-top:16px;flex-wrap:wrap">${button("legacywithdrawEth", "Withdraw ETH", `data-act="legacy" data-kind="withdrawEth" ${l.credit === 0n ? "disabled" : ""}`, l.credit > 0n ? "btn-primary" : "btn-secondary")}${button("legacyclaimRewards", "Claim rewards", `data-act="legacy" data-kind="claimRewards" ${l.earned === 0n ? "disabled" : ""}`, l.earned > 0n ? "btn-primary" : "btn-secondary")}</div>`
      + (l.credit === 0n && l.earned === 0n ? `<p class="faint" style="font-size:12px;margin-top:12px">This wallet has nothing waiting on the previous contract.</p>` : "");
  }
  return `<div class="page">${intro}<div class="admin-grid">${panel("Previous contract", body)}${panel("Do it without this site", `<p class="muted" style="font-size:13px">Open the contract on the block explorer, choose Contract, then Write contract, connect your wallet and call <b>withdrawEth</b> or <b>claimRewards</b>.</p><p style="margin-top:10px"><a class="btn btn-secondary btn-sm" href="${link}" target="_blank" rel="noopener">View on block explorer</a></p>`)}</div></div>`;
}
