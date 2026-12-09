/* Reward calculator: what an ETH deposit would pay each territory and wallet at the next drop. */
import { esc, fmtEth, fmtUsd, parseUnits, unitsToText, usdToWei } from "../../lib/format.js";
import { PAIR_WEIGHT, TIERS } from "../../data/tiers.js";
import { holders } from "../../data/social.js";
import { S } from "../../state.js";
import { player } from "../../ui/badges.js";
import { button, note, panel } from "./adminParts.js";
import { when } from "./sale.js";

const WEI = 10n ** 18n;
export const weiToUsd = (sn, wei) => wei * sn.ethUsd / WEI;

/** A full day with unchanged ownership: pot × weight ÷ total weight. */
export const shareOf = (pot, weight, total) => total > 0n ? pot * BigInt(weight) / total : 0n;

export function calcResult(sn, text) {
  let wei;
  try { wei = parseUnits(text, 18, "the ETH amount"); } catch (e) { return `<p class="faint" style="font-size:12.5px">${String(text || "").trim() ? esc(e.message) : "Enter an amount to see what each territory would get."}</p>`; }
  const tokens = wei, total = sn.state.totalWeight, pot = sn.state.rewardPot;
  const amount = v => `${fmtEth(v, 6)} ETH <span class="subtle">≈ ${fmtUsd(weiToUsd(sn, v))}</span>`;
  let out = `<p style="font-size:13px">You pay exactly <b>${fmtEth(wei, 6)} ETH</b> (≈ ${fmtUsd(weiToUsd(sn, wei))}) plus network gas. All of it goes to territory owners.</p>`;
  if (total === 0n) return out + `<p class="note" style="margin-top:12px">No territory is held yet. A deposit would wait in the pot until someone holds land at a drop.</p>`;
  // Largest possible dilution: every tile held, with no neighbour bonus.
  const full = BigInt(Object.values(TIERS).reduce((n, t) => n + t.weight * t.count, 0) * 4);
  const rows = Object.values(TIERS).reverse().map(t => `<tr><td><span class="tier-tag ${t.key}">${t.name}</span> <span class="subtle">${t.weight / 100}×</span></td><td class="mono tab r">${amount(shareOf(tokens, t.weight, total))}</td><td class="mono tab r">${amount(shareOf(tokens + pot, t.weight, total))}</td><td class="mono tab r">${amount(shareOf(tokens, t.weight, full))}</td></tr>`).join("");
  out += `<div class="scroll-x" style="margin-top:14px"><table style="min-width:640px"><thead><tr><th>One territory, full day</th><th class="r">From this deposit</th><th class="r">With the current pot added</th><th class="r">If all 256 held*</th></tr></thead><tbody>${rows}</tbody></table></div>`;
  out += note(`Each pair of touching territories with the same owner adds ${PAIR_WEIGHT} weight: about ${fmtEth(shareOf(tokens, PAIR_WEIGHT, total), 8)} ETH more from this deposit. The pot already holds ${fmtEth(pot, 6)} ETH. These rows assume today's owners hold for a whole day. *Deposit only, without neighbour bonuses.`);
  return out + walletTable(sn, tokens, pot, amount) + note(`Estimate. The pot is split by each wallet's weight × time held up to ${sn.state.started ? when(sn.state.nextDrop) + " (02:00 UTC)" : "the first drop, which is scheduled once the presale starts"}, so takeovers before then change it. Dollar values use the contract's ETH price and can change.`);
}

/* The coming drop wallet by wallet, counting the hours each has really held. */
function walletTable(sn, tokens, pot, amount) {
  const all = sn.state.dropWeightTime, held = holders(sn.territories);
  if (!sn.dropTimes || !(all > 0n)) return note("The wallet breakdown isn't available right now. Refresh to try again.");
  const list = [...sn.dropTimes].sort((a, b) => a[1] > b[1] ? -1 : a[1] < b[1] ? 1 : 0).slice(0, 10);
  const part = (v, t) => v * t / all;
  const rows = list.map(([who, t]) => `<tr><td>${player(who)}</td><td class="mono tab r">${held.get(who)?.ids.length ?? 0}</td><td class="mono tab r">${(Number(t * 10000n / all) / 100).toFixed(2)}%</td><td class="mono tab r">${amount(part(tokens, t))}</td><td class="mono tab r">${amount(part(tokens + pot, t))}</td></tr>`).join("");
  return `<h3 class="label" style="margin:18px 0 8px">The next drop by wallet, if ownership stays as it is now</h3><div class="scroll-x"><table style="min-width:660px"><thead><tr><th>Wallet</th><th class="r">Held now</th><th class="r">Share</th><th class="r">From this deposit</th><th class="r">Whole next drop</th></tr></thead><tbody>${rows}</tbody></table></div>`
    + note("Shares count time already held since the last drop plus the time left. A wallet showing 0 territories lost its land during this period and is still paid for those hours.");
}

export function calculatorPanel(sn) {
  const eth = S.drafts.calcEth ?? "", usd = S.drafts.calcUsd ?? "";
  const send = `<div style="margin-top:14px">${button("direct", "Add this ETH to the next drop…", "", "btn-primary")}</div>${note("Only the amount shown is spent, plus gas. None of it comes back to you or is split into your share.")}`;
  return panel("Reward calculator and ETH deposit", `<form class="op-form" data-admin="direct"><div class="calc-in"><label>ETH to deposit<input name="calcEth" data-calc="eth" inputmode="decimal" autocomplete="off" value="${esc(eth)}" placeholder="0.05"></label><label>or in US dollars<input name="calcUsd" data-calc="usd" inputmode="decimal" autocomplete="off" value="${esc(usd)}" placeholder="100"></label></div>${note(`1 ETH = ${fmtUsd(sn.ethUsd)} at the contract's current price.`)}<div data-calc-out>${calcResult(sn, eth)}</div>${send}</form>`, "span-all");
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
