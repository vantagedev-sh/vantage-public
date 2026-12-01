/* Admin tab for takeover rewards: turning the owners' ETH into VANTAGE for the daily drop. */
import { eq, esc, fmtEth, fmtToken, unitsToText } from "../../lib/format.js";
import { S } from "../../state.js";
import { addr, empty, stat } from "../../ui/components.js";
import { button, field, form, note, panel, rows, pill } from "./adminParts.js";

export function rewardsTab(sn) {
  const r = sn.router;
  if (!r) return `<div class="panel">${empty("Couldn't read the reward contract", "Check CONFIG.rewardRouter in js/config.js.")}</div>`;
  const isOperator = eq(r.operator, S.account), linked = eq(r.rewarder, r.address), panels = [];
  const stats = `<div class="panel"><div class="stats g5">${stat("Waiting to buy", fmtEth(r.holderAvailable, 6), "ETH that belongs to owners")}${stat("From takeovers", fmtEth(r.totalGame, 6), "ETH so far")}${stat("Your deposits", fmtEth(r.totalDirect, 6), "ETH so far")}${stat("ETH spent", fmtEth(r.totalSpent, 6))}${stat("Rewards bought", fmtToken(r.totalRewarded, sn.symbol))}</div></div>`;
  if (!linked) panels.push(panel("Setup needed", `<p class="muted" style="font-size:13px;margin-bottom:12px">The game hasn't approved this reward contract yet, so it can't deposit rewards. Approval is permanent.</p>${eq(sn.owner, S.account) ? button("setRewarder", "Approve reward contract", 'data-act="setrewarder"', "btn-primary") : note("Connect the game owner wallet to approve it.")}`));
  panels.push(panel("Buy " + esc(sn.symbol) + " rewards", isOperator ? form("buy", field("buyEth", "ETH to spend", r.holderAvailable > 0n ? unitsToText(r.holderAvailable, 18) : "", "0.0") + field("buyMin", "Minimum " + esc(sn.symbol) + " to accept", "", r.quoteable ? "blank = 1% below the current quote" : "required") + button("buy", "Buy and reward owners") + note(`${r.quoteable && r.holderAvailable > 0n ? `All of it is quoted at about ${fmtToken(r.quote, sn.symbol)}. ` : ""}Everything bought joins the pot for the next 02:00 UTC drop. Buy before 02:00 UTC to make that day's drop. To add your own ETH instead, use the calculator in Controls.`)) : `<p class="muted" style="font-size:13px">Only ${addr(r.operator)} can buy rewards.</p>`));
  panels.push(panel("Reward contract", rows([["Address", addr(r.address)], ["Game approval", linked ? pill("good", "Approved") : pill("warn", "Not approved")], ["Buyer wallet", addr(r.operator)]]) + note("ETH in this contract can only become rewards for territory owners. Nobody can withdraw it, including you.")));
  return `${stats}<div class="admin-grid mt">${panels.join("")}</div>`;
}
