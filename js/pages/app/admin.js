/* Owner controls. The contract enforces every permission; this page only hides what would revert. */
import { LIVE, NET } from "../../config.js";
import { eq, esc, fmtEth, fmtToken, fmtUsd, unitsToText } from "../../lib/format.js";
import { S } from "../../state.js";
import { empty, srcTag, stat } from "../../ui/components.js";
import { snapOrLoading } from "./shared.js";
import { duration, inPresale, saleBanner, when } from "./sale.js";

export const isOwner = () => LIVE && !!S.snap && eq(S.snap.owner, S.account);
export const isPriceOwner = () => LIVE && !!S.snap && NET.id !== 4663 && eq(S.snap.priceOwner, S.account);
export const canAdmin = () => isOwner() || isPriceOwner();

function button(action, text, attrs = "") {
  const busy = S.wd.kind !== "idle", mine = busy && S.wd.action === action;
  return `<button class="btn btn-secondary btn-sm" ${busy ? "disabled" : ""} ${attrs}>${mine ? '<span class="spin"></span>' + (S.wd.kind === "sign" ? "Confirm in wallet" : "Confirming") : text}</button>`;
}
const field = (name, label, value, hint = "") => `<label>${label}<input name="${name}" inputmode="decimal" autocomplete="off" value="${esc(S.drafts[name] ?? value)}" placeholder="${hint}"></label>`;
const panel = (title, body) => `<div class="panel"><div class="panel-h"><h2>${title}</h2></div><div style="padding:20px">${body}</div></div>`;
const form = (action, body) => `<form class="op-form" data-admin="${action}">${body}</form>`;
const note = t => `<p class="faint" style="font-size:11.5px">${t}</p>`;

export function adminPage() {
  const head = `<div class="intro"><div><h2>Admin</h2><p>Controls for the contract owner. Every action is a wallet transaction.</p></div>${srcTag(LIVE ? "live" : "unconfigured")}</div>`;
  if (!LIVE) return `<div class="page">${head}<div class="panel">${empty("Admin needs a live deployment")}</div></div>`;
  const w = snapOrLoading(); if (w) return w;
  if (!canAdmin()) return `<div class="page">${head}<div class="panel">${empty("Owner wallet required", S.account ? "The connected wallet doesn't own this contract or its test price source." : "Connect the owner wallet to continue.", S.account ? "" : '<button class="btn btn-primary btn-sm" data-act="connect">Connect wallet</button>')}</div></div>`;
  const sn = S.snap, st = sn.state, panels = [];
  if (isOwner()) {
    panels.push(panel("Acquisitions", `<p class="muted" style="font-size:13px;margin-bottom:12px">Currently <b>${sn.paused ? "paused" : "open"}</b>. Pausing never blocks withdrawals or reward claims.</p>${button("pause", sn.paused ? "Resume acquisitions" : "Pause acquisitions", `data-act="pause" data-value="${sn.paused ? 0 : 1}"`)}`));
    panels.push(panel("Deposit rewards", form("deposit", field("deposit", "Amount in " + esc(sn.symbol), "", "e.g. 1000") + button("deposit", "Deposit") + note(`Your wallet holds ${S.acct ? fmtToken(S.acct.tokenBalance, sn.symbol) : "—"}. The deposit and any unpaid remainder stream to holders over 24 hours${inPresale(sn) ? ", starting when the presale ends" : ""}. You may be asked to approve first.`))));
    panels.push(panel("ETH set aside for buyback", `<div style="margin-bottom:12px">${stat("Held in the contract", fmtEth(st.ethForBuyback, 6), "ETH")}</div>` + form("buyback", field("buyback", "ETH to withdraw", st.ethForBuyback > 0n ? unitsToText(st.ethForBuyback, 18) : "", "0.0") + button("buyback", "Withdraw") + note("This is the holders' share of ETH takeover fees. Use it to buy tokens, then deposit them as rewards. The contract can't enforce that step."))));
  }
  if (isPriceOwner()) panels.push(panel("Test price source", form("prices", field("ethUsd", "USD per ETH", unitsToText(sn.ethUsd, 6)) + field("tokenUsd", "USD per token", unitsToText(sn.tokenUsd, 18)) + button("prices", "Update prices") + note(`Last updated ${when(sn.priceUpdatedAt)}. Purchases stop when prices are ${duration(sn.maxPriceAge)} old; saving, even unchanged, resets that clock. Test networks only.`))));
  panels.push(panel("Price level", `<p class="muted" style="font-size:13px;margin-bottom:12px">Level ${st.level} of 3. Unclaimed price: ${fmtUsd(st.claimPriceUsd)}. Market cap at the current token price: ${fmtUsd(sn.marketCapUsd)}.</p>${inPresale(sn) ? note("Market-cap checks start when the presale ends.") : button("checkpoint", "Check market cap now", 'data-act="checkpoint"')}`));
  return `<div class="page">${saleBanner(sn)}${head}<div class="admin-grid">${panels.join("")}</div></div>`;
}
