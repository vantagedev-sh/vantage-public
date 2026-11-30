/* Reward calculator: what an ETH deposit would pay each territory and wallet at the next drop. */
import { NET } from "../../config.js";
import { eq, esc, fmtEth, fmtToken, fmtUsd, parseUnits, unitsToText, usdToWei } from "../../lib/format.js";
import { PAIR_WEIGHT, TIERS } from "../../data/tiers.js";
import { holders } from "../../data/social.js";
import { S } from "../../state.js";
import { player } from "../../ui/badges.js";
import { button, note, panel } from "./adminParts.js";
import { when } from "./sale.js";

const WEI = 10n ** 18n;
const tokensFor = (sn, wei) => wei * sn.ethUsd * 10n ** 12n / sn.tokenUsd;
const usdOf = (sn, tokens) => tokens * sn.tokenUsd / 10n ** 30n; // 6-decimal USD
export const weiToUsd = (sn, wei) => wei * sn.ethUsd / WEI;

/** Same split as the contract: pot × weight ÷ total weight. */
export const shareOf = (pot, weight, total) => total > 0n ? pot * BigInt(weight) / total : 0n;

export function calcResult(sn, text) {
  let wei;
  try { wei = parseUnits(text, 18, "the ETH amount"); } catch (e) { return `<p class="faint" style="font-size:12.5px">${String(text || "").trim() ? esc(e.message) : "Enter an amount to see what each territory would get."}</p>`; }
  const tokens = tokensFor(sn, wei), total = sn.state.totalWeight, pot = sn.state.rewardPot;
  const amount = v => `${fmtToken(v, sn.symbol)} <span class="subtle">≈ ${fmtUsd(usdOf(sn, v))}</span>`;
  let out = `<p style="font-size:13px">You pay exactly <b>${fmtEth(wei, 6)} ETH</b> (≈ ${fmtUsd(weiToUsd(sn, wei))}) plus network gas. All of it buys about <b>${fmtToken(tokens, sn.symbol)}</b> for territory owners.</p>`;
  if (total === 0n) return out + `<p class="note" style="margin-top:12px">No territory is held yet. A deposit would wait in the pot until someone holds land at a drop.</p>`;
  // Largest possible dilution: every tile held, with no neighbour bonus.
  const full = BigInt(Object.values(TIERS).reduce((n, t) => n + t.weight * t.count, 0) * 4);
  const rows = Object.values(TIERS).reverse().map(t => `<tr><td><span class="tier-tag ${t.key}">${t.name}</span> <span class="subtle">${t.weight / 100}×</span></td><td class="mono tab r">${amount(shareOf(tokens, t.weight, total))}</td><td class="mono tab r">${amount(shareOf(tokens + pot, t.weight, total))}</td><td class="mono tab r">${amount(shareOf(tokens, t.weight, full))}</td></tr>`).join("");
  out += `<div class="scroll-x" style="margin-top:14px"><table style="min-width:640px"><thead><tr><th>One territory</th><th class="r">From this deposit</th><th class="r">Whole next drop</th><th class="r">If all 256 held*</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  out += note(`Each pair of touching territories with the same owner adds ${PAIR_WEIGHT} weight: about ${fmtToken(shareOf(tokens, PAIR_WEIGHT, total), sn.symbol)} more from this deposit. "Whole next drop" includes ${fmtToken(pot, sn.symbol)} already in the pot. *Deposit only, without neighbour bonuses.`);
  const list = [...holders(sn.territories).values()].sort((a, b) => b.weight - a.weight).slice(0, 10);
  out += `<h3 class="label" style="margin:18px 0 8px">By wallet, if ownership stays as it is now</h3><div class="scroll-x"><table style="min-width:520px"><thead><tr><th>Wallet</th><th class="r">Territories</th><th class="r">Weight</th><th class="r">From this deposit</th></tr></thead><tbody>${list.map(h => `<tr><td>${player(h.account)}</td><td class="mono tab r">${h.ids.length}</td><td class="mono tab r">${h.weight}</td><td class="mono tab r">${amount(shareOf(tokens, h.weight, total))}</td></tr>`).join("")}</tbody></table></div>`;
  return out + note(`Estimate. The final split uses whoever holds land at ${when(sn.state.nextDrop)} (02:00 UTC), and the number of tokens bought depends on the price when you deposit. Dollar values use the contract's price source and can change.`);
}

export function calculatorPanel(sn) {
  const r = sn.router, canDeposit = !!r && eq(r.operator, S.account) && eq(r.rewarder, r.address);
  const eth = S.drafts.calcEth ?? "", usd = S.drafts.calcUsd ?? "";
  const send = canDeposit ? `<div style="margin-top:14px">${button("direct", "Deposit this ETH as rewards…", "", "btn-primary")}</div>${note("Only the amount shown is spent, plus gas. None of it comes back to you or is split into your share, and no token approval is needed.")}`
    : `<p class="note" style="margin-top:14px">${r ? "Connect the buyer wallet, with the reward contract approved, to deposit ETH from here." : "Depositing ETH needs the reward contract, which isn't set up on this deployment. This calculator still shows the split."}</p>`;
  return panel("Reward calculator and ETH deposit", `<form class="op-form" data-admin="direct"><div class="calc-in"><label>ETH to deposit<input name="calcEth" data-calc="eth" inputmode="decimal" autocomplete="off" value="${esc(eth)}" placeholder="0.05"></label><label>or in US dollars<input name="calcUsd" data-calc="usd" inputmode="decimal" autocomplete="off" value="${esc(usd)}" placeholder="100"></label></div>${note(`1 ETH = ${fmtUsd(sn.ethUsd)} from the price source${NET.id !== 4663 ? " (test price)" : ""}.`)}<div data-calc-out>${calcResult(sn, eth)}</div>${send}</form>`, "span-all");
}

/** Keeps the two amount boxes in step and redraws only the results. */
export function onCalcInput(input) {
  const sn = S.snap, form = input.closest("form"), eth = form.elements.calcEth, usd = form.elements.calcUsd;
  try {
    if (input === usd) eth.value = unitsToText(usdToWei(parseUnits(usd.value, 6, "the dollar amount"), sn.ethUsd), 18);
    else usd.value = unitsToText(weiToUsd(sn, parseUnits(eth.value, 18, "the ETH amount")) / 10000n * 10000n, 6);
  } catch { (input === usd ? eth : usd).value = ""; }
  S.drafts.calcEth = eth.value; S.drafts.calcUsd = usd.value;
  form.querySelector("[data-calc-out]").innerHTML = calcResult(sn, eth.value);
}
