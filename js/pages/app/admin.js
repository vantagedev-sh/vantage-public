/* Owner dashboard and controls. The contract enforces every permission; this page only hides what would revert. */
import { CONTRACT, LIVE, NET } from "../../config.js";
import { eq, esc, fmtEth, fmtToken, fmtUsd, short, unitsToText } from "../../lib/format.js";
import { leaderboard } from "../../data/stats.js";
import { revenue, rewardStream } from "../../data/admin.js";
import { S } from "../../state.js";
import { addr, empty, skelRows, srcTag, stat } from "../../ui/components.js";
import { snapOrLoading } from "./shared.js";
import { duration, inPresale, saleBanner, when } from "./sale.js";

export const isOwner = () => LIVE && !!S.snap && eq(S.snap.owner, S.account);
export const isPriceOwner = () => LIVE && !!S.snap && NET.id !== 4663 && eq(S.snap.priceOwner, S.account);
export const canAdmin = () => isOwner() || isPriceOwner();

const WEEK = 7 * 86400;
function button(action, text, attrs = "", cls = "btn-secondary") {
  const busy = S.wd.kind !== "idle", mine = busy && S.wd.action === action;
  return `<button class="btn ${cls} btn-sm" ${attrs} ${busy ? "disabled" : ""}>${mine ? '<span class="spin"></span>' + (S.wd.kind === "sign" ? "Confirm in wallet" : "Confirming") : text}</button>`;
}
const field = (name, label, value, hint = "") => `<label>${label}<input name="${name}" inputmode="decimal" autocomplete="off" value="${esc(S.drafts[name] ?? value)}" placeholder="${hint}"></label>`;
const panel = (title, body, cls = "") => `<div class="panel ${cls}"><div class="panel-h"><h2>${title}</h2></div><div style="padding:20px">${body}</div></div>`;
const form = (action, body) => `<form class="op-form" data-admin="${action}">${body}</form>`;
const note = t => `<p class="faint" style="font-size:11.5px">${t}</p>`;
const rows = list => `<dl class="meta">${list.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
const pill = (level, text) => `<span class="badge ${{ good: "b-lime", warn: "b-warn", bad: "b-bad" }[level] || ""}">${text}</span>`;

/* ── Status that needs attention, worst first ── */
function alerts(sn) {
  const out = [], left = sn.priceUpdatedAt + sn.maxPriceAge - sn.state.now;
  if (sn.priceStale) out.push(["bad", "Prices are stale, so nobody can buy. Update the price source."]);
  else if (left < WEEK) out.push(["warn", `Prices expire in ${duration(left)}. Update them before then or buying stops.`]);
  if (sn.paused) out.push(["warn", "Acquisitions are paused."]);
  const d = S.adminData;
  if (d && NET.id !== 4663 && d.priceOwnerEth !== null && d.priceOwnerEth < 10n ** 14n) out.push(["warn", "The price-source wallet is low on ETH for gas."]);
  return out.map(([level, text]) => `<p class="alert ${level}" role="alert">${text}</p>`).join("");
}

/* ── Tabs ── */
function overviewTab(sn) {
  if (S.evErr) return `<div class="panel">${empty("Couldn't load activity", esc(S.evErr.message))}</div>`;
  if (S.evLoading) return `<div class="panel">${skelRows(6)}</div>`;
  const r = revenue(S.events), owned = sn.territories.filter(t => t.owned).length;
  const holders = leaderboard(sn.territories, S.events, "territories").filter(h => h.owned > 0);
  const d = S.adminData, st = sn.state, stream = rewardStream(st);
  const expires = sn.priceUpdatedAt + sn.maxPriceAge - st.now;
  return `<div class="panel"><div class="stats g5">${stat("Claimed", owned + "/" + sn.territories.length)}${stat("Holders", holders.length)}${stat("Acquisitions", r.claims + r.takeovers, r.claims + " claims · " + r.takeovers + " takeovers")}${stat("Volume", fmtUsd(r.volumeUsd), "all purchases")}${stat("Buyers ever", r.wallets.size, "unique wallets")}</div></div>
  <div class="admin-grid mt">
    ${panel("Treasury earnings", rows([["Earned in ETH", fmtEth(r.eth, 6) + " ETH"], ["Earned in " + esc(sn.symbol), fmtToken(r.token, sn.symbol)], ["Treasury wallet", addr(d?.treasury || sn.owner)]]) + note("Lifetime credits from first claims and the treasury's share of takeover fees, including anything already withdrawn."))}
    ${panel("Funds in the contract", d ? rows([["ETH held", fmtEth(d.eth, 6) + " ETH"], [esc(sn.symbol) + " held", fmtToken(d.token, sn.symbol)], ["Set aside for buyback", fmtEth(st.ethForBuyback, 6) + " ETH"]]) + note("These balances include money owed to sellers and holders. It isn't all yours.") : skelRows(3))}
    ${panel("Reward stream", rows([["Status", stream.active ? (stream.waiting ? pill("warn", "Starts after presale") : st.totalWeight === 0n ? pill("warn", "Waiting for holders") : pill("good", "Streaming")) : pill("", "No active stream")], ["Left to stream", fmtToken(stream.remaining, sn.symbol)], ["Rate per day", stream.active ? fmtToken(stream.perDay, sn.symbol) : "—"], ["Ends", stream.active ? when(stream.endsAt) : "—"], ["Total holder weight", st.totalWeight.toString()]]))}
    ${panel("Price feed", rows([["Status", sn.priceStale ? pill("bad", "Stale") : expires < WEEK ? pill("warn", "Expires soon") : pill("good", "Fresh")], ["USD per ETH", unitsToText(sn.ethUsd, 6)], ["USD per " + esc(sn.symbol), unitsToText(sn.tokenUsd, 18)], ["Expires", sn.priceStale ? "Expired" : "in " + duration(expires)], ["Can be updated by", sn.priceOwner ? addr(sn.priceOwner) : "External source"]]))}
  </div>
  <div class="panel mt"><div class="panel-h"><h2>Top holders</h2></div>${!holders.length ? empty("No holders yet") : `<div class="scroll-x"><table style="min-width:480px"><thead><tr><th>#</th><th>Wallet</th><th class="r">Territories</th><th class="r">Share</th><th class="r">Spent</th></tr></thead><tbody>${holders.slice(0, 10).map((h, i) => `<tr><td class="mono subtle">${i + 1}</td><td>${addr(h.account)}</td><td class="mono tab r">${h.owned}</td><td class="mono tab r">${(h.owned / sn.territories.length * 100).toFixed(1)}%</td><td class="mono tab r">${fmtUsd(h.value)}</td></tr>`).join("")}</tbody></table></div>`}</div>`;
}

function controlsTab(sn) {
  const st = sn.state, a = S.acct, panels = [];
  if (isOwner()) {
    panels.push(panel("Acquisitions", `<p class="muted" style="font-size:13px;margin-bottom:12px">Currently <b>${sn.paused ? "paused" : "open"}</b>. Pausing never blocks withdrawals or reward claims.</p>${button("pause", sn.paused ? "Resume acquisitions" : "Pause acquisitions", `data-act="pause" data-value="${sn.paused ? 0 : 1}"`)}`));
    panels.push(panel("Deposit rewards", form("deposit", field("deposit", "Amount in " + esc(sn.symbol), "", "e.g. 1000") + button("deposit", "Deposit") + note(`Your wallet holds ${a ? fmtToken(a.tokenBalance, sn.symbol) : "—"}. The deposit and any unpaid remainder stream to holders over 24 hours${inPresale(sn) ? ", starting when the presale ends" : ""}. You may be asked to approve first.`))));
    panels.push(panel("ETH set aside for buyback", `<div style="margin-bottom:12px">${stat("Held in the contract", fmtEth(st.ethForBuyback, 6), "ETH")}</div>` + form("buyback", field("buyback", "ETH to withdraw", st.ethForBuyback > 0n ? unitsToText(st.ethForBuyback, 18) : "", "0.0") + button("buyback", "Withdraw") + note("This is the holders' share of ETH takeover fees. Use it to buy tokens, then deposit them as rewards. The contract can't enforce that step."))));
  }
  if (S.adminData && eq(S.adminData.treasury, S.account) && a)
    panels.push(panel("Your treasury balance", rows([["ETH to withdraw", fmtEth(a.ethCredit, 6) + " ETH"], [esc(sn.symbol) + " to withdraw", fmtToken(a.tokenCredit, sn.symbol)]]) + `<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">${button("withdrawEth", "Withdraw ETH", `data-act="withdraw" data-kind="withdrawEth" ${a.ethCredit === 0n ? "disabled" : ""}`, a.ethCredit > 0n ? "btn-primary" : "btn-secondary")}${button("withdrawToken", "Withdraw tokens", `data-act="withdraw" data-kind="withdrawToken" ${a.tokenCredit === 0n ? "disabled" : ""}`, a.tokenCredit > 0n ? "btn-primary" : "btn-secondary")}</div>` + note("This wallet is the treasury. The balance also includes any sale proceeds or unused payment credited to it.")));
  if (isPriceOwner()) panels.push(panel("Test price source", form("prices", field("ethUsd", "USD per ETH", unitsToText(sn.ethUsd, 6)) + field("tokenUsd", "USD per token", unitsToText(sn.tokenUsd, 18)) + button("prices", "Update prices") + note(`Last updated ${when(sn.priceUpdatedAt)}. Purchases stop when prices are ${duration(sn.maxPriceAge)} old; saving, even unchanged, resets that clock. Test networks only.`))));
  else if (sn.priceOwner) panels.push(panel("Test price source", `<p class="muted" style="font-size:13px">Only ${addr(sn.priceOwner)} can update prices. That can't be changed on this deployment. Connect that wallet to see the price form.</p>`));
  panels.push(panel("Price level", `<p class="muted" style="font-size:13px;margin-bottom:12px">Level ${st.level} of 3. Unclaimed price: ${fmtUsd(st.claimPriceUsd)}. Market cap at the current token price: ${fmtUsd(sn.marketCapUsd)}.</p>${inPresale(sn) ? note("Market-cap checks start when the presale ends.") : button("checkpoint", "Check market cap now", 'data-act="checkpoint"')}`));
  if (isOwner()) panels.push(panel("Transfer ownership", form("transfer", `<label>New owner address<input name="newOwner" autocomplete="off" spellcheck="false" value="${esc(S.drafts.newOwner ?? "")}" placeholder="0x…"></label>` + button("transfer", "Transfer ownership…", "", "btn-danger") + note("The new owner gets every owner control and you lose them. It doesn't move the treasury or the price source. A wrong address can't be undone."))));
  return `<div class="admin-grid">${panels.join("")}</div>`;
}

function contractTab(sn) {
  const copy = a => `<span class="copyrow">${addr(a)}<button class="btn btn-ghost btn-sm" data-act="copy" data-text="${a}" aria-label="Copy address ${short(a)}">Copy</button></span>`;
  return `<div class="admin-grid">
    ${panel("Addresses", rows([["Game contract", copy(CONTRACT)], ["Token", copy(sn.token)], ["Price source", copy(S.adminData?.source || CONTRACT)], ["Owner", copy(sn.owner)], ["Treasury", S.adminData ? copy(S.adminData.treasury) : "—"]]))}
    ${panel("Fixed rules", rows([["Presale price", "$1.00"], ["Level prices", "$1 · $3 · $5 · $8"], ["Presale limit", "5 per wallet"], ["Presale ends", when(sn.state.activationTime)], ["Takeover price step", "+" + sn.stepBps / 100 + "%"], ["Takeover fee", sn.feeBps / 100 + "% (80% to holders)"]]) + note("These are built into the contract. Changing them means deploying a new contract."))}
    ${panel("Export", `<p class="muted" style="font-size:13px;margin-bottom:12px">Download all ${S.events.length} acquisitions as a spreadsheet file (CSV). Older entries may not include a time.</p><button class="btn btn-secondary btn-sm" data-act="export" ${S.evLoading || S.evErr ? "disabled" : ""}>Download activity CSV</button>`)}
  </div>`;
}

export function adminPage() {
  const head = `<div class="intro"><div><h2>Admin</h2><p>Dashboard and controls for the contract owner. Every control is a wallet transaction.</p></div>${srcTag(LIVE ? "live" : "unconfigured")}</div>`;
  if (!LIVE) return `<div class="page">${head}<div class="panel">${empty("Admin needs a live deployment")}</div></div>`;
  const w = snapOrLoading(); if (w) return w;
  if (!canAdmin()) return `<div class="page">${head}<div class="panel">${empty("Owner wallet required", S.account ? "The connected wallet doesn't own this contract or its test price source." : "Connect the owner wallet to continue.", S.account ? "" : '<button class="btn btn-primary btn-sm" data-act="connect">Connect wallet</button>')}</div></div>`;
  const sn = S.snap, tabs = [["overview", "Overview"], ["controls", "Controls"], ["contract", "Contract & data"]];
  const body = { overview: overviewTab, controls: controlsTab, contract: contractTab }[S.adminTab](sn);
  return `<div class="page">${saleBanner(sn)}${head}${alerts(sn)}<div class="seg" role="tablist" style="margin-bottom:16px">${tabs.map(([k, l]) => `<button class="${S.adminTab === k ? "on" : ""}" data-act="admintab" data-value="${k}" role="tab" aria-selected="${S.adminTab === k}">${l}</button>`).join("")}</div>${body}</div>`;
}
