/* Admin tab for the Pons fee reward contract: the owners' share, claiming, buying and withdrawing. */
import { NET } from "../../config.js";
import { eq, esc, fmtEth, fmtToken, unitsToText, percentText } from "../../lib/format.js";
import { S } from "../../state.js";
import { addr, empty, stat } from "../../ui/components.js";
import { button, field, form, note, panel, rows, pill } from "./adminParts.js";

export function ponsTab(sn) {
  const r = sn.router;
  if (!r) return `<div class="panel">${empty("Couldn't read the reward contract", "Check CONFIG.rewardRouter in js/config.js.")}</div>`;
  const isCreator = eq(r.creator, S.account), isOperator = eq(r.operator, S.account), linked = eq(r.rewarder, r.address);
  const share = percentText(r.holderBps), panels = [];
  const stats = `<div class="panel"><div class="stats g5">${stat("Owners' share", share)}${stat("Waiting to claim", fmtEth(r.inEscrow, 6), "ETH in fee escrow")}${stat("For owner rewards", fmtEth(r.holderAvailable, 6), "ETH from fees and takeovers")}${stat("Your share", fmtEth(r.creatorAvailable, 6), "ETH to withdraw")}${stat("Rewards bought", fmtToken(r.totalRewarded, sn.symbol), fmtEth(r.totalSpent, 6) + " ETH spent")}</div></div>`;
  if (!linked) panels.push(panel("Setup needed", `<p class="muted" style="font-size:13px;margin-bottom:12px">The game hasn't approved this reward contract yet, so it can't deposit rewards. Approval is permanent.</p>${eq(sn.owner, S.account) ? button("setRewarder", "Approve reward contract", 'data-act="setrewarder"', "btn-primary") : note("Connect the game owner wallet to approve it.")}`));
  if (isCreator) panels.push(panel("Territory owners' share", form("share", field("share", "Percent of Pons creator fees (0 to 100)", unitsToText(BigInt(r.holderBps), 2)) + button("share", "Change share…") + note(`Currently <b>${share}</b> to territory owners and <b>${percentText(10000 - r.holderBps)}</b> to you. A change applies to later fees. Fees already here or waiting to be claimed are split at the old share first.`))));
  panels.push(panel("1. Claim fees", `<p class="muted" style="font-size:13px;margin-bottom:12px">Moves fees waiting in the escrow into the reward contract and splits them.</p>${button("collect", "Claim fees", `data-act="collect" ${r.inEscrow === 0n && r.unsplit === 0n ? "disabled" : ""}`)}`));
  panels.push(panel("2. Buy " + esc(sn.symbol) + " rewards", isOperator ? form("buy", field("buyEth", "ETH to spend", r.holderAvailable > 0n ? unitsToText(r.holderAvailable, 18) : "", "0.0") + field("buyMin", "Minimum " + esc(sn.symbol) + " to accept", "", r.quoteable ? "blank = 1% below the current quote" : "required") + button("buy", "Buy and reward owners") + note(`${r.quoteable && r.holderAvailable > 0n ? `All of it is quoted at about ${fmtToken(r.quote, sn.symbol)}. ` : ""}Everything bought joins the pot for the next 02:00 UTC drop. Buy before 02:00 UTC to make that day's drop. To add your own ETH instead, use the calculator in Controls.`)) : `<p class="muted" style="font-size:13px">Only ${addr(r.operator)} can buy rewards.</p>`));
  if (isCreator) panels.push(panel("3. Withdraw your share", `<div style="margin-bottom:12px">${stat("Available", fmtEth(r.creatorAvailable, 6), "ETH")}</div>${button("withdrawCreator", "Withdraw my share", `data-act="withdrawcreator" ${r.creatorAvailable === 0n ? "disabled" : ""}`, r.creatorAvailable > 0n ? "btn-primary" : "btn-secondary")}`));
  if (NET.id !== 4663 && r.quoteable) panels.push(panel("Test: simulate trading fees", form("simulate", field("simEth", "Test ETH to send as fees", "", "e.g. 0.001") + button("simulate", "Add test fees") + note("Test networks only. Stands in for Pons paying creator fees. It spends your own test ETH."))));
  panels.push(panel("Reward contract", rows([["Address", addr(r.address)], ["From game takeovers", fmtEth(r.totalGame, 6) + " ETH · all to owners"], ["Game approval", linked ? pill("good", "Approved") : pill("warn", "Not approved")], ["Your share goes to", addr(r.creator)], ["Buyer wallet", addr(r.operator)], ["Your direct deposits", fmtEth(r.totalDirect, 6) + " ETH · all to owners"], ["Pons fees received", fmtEth(r.totalReceived, 6) + " ETH"]])));
  return `${stats}<div class="admin-grid mt">${panels.join("")}</div>`;
}
