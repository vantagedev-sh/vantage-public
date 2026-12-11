/* Owner dashboard and controls. The contract enforces every permission; this page only hides what would revert. */
import { CONTRACT, LIVE, PRESALE_TEXT, SPONSOR } from "../../config.js";
import { eq, esc, fmtEth, fmtUsd, short, unitsToText } from "../../lib/format.js";
import { leaderboard } from "../../data/stats.js";
import { revenue } from "../../data/admin.js";
import { calculatorPanel } from "./calculator.js";
import { S } from "../../state.js";
import { addr, empty, skelRows, srcTag, stat } from "../../ui/components.js";
import { snapOrLoading } from "./shared.js";
import { duration, inPresale, saleBanner, when } from "./sale.js";
import { button, form, note, panel, pill, rows } from "./adminParts.js";
import { sponsorsTab } from "./sponsorAdmin.js";

export const isOwner = () => LIVE && !!S.snap && eq(S.snap.owner, S.account);
/* The sponsor board has its own admin. */
export const isSponsorAdmin = () => LIVE && !!S.snap?.sponsors && eq(S.snap.sponsors.admin, S.account);
export const canAdmin = () => isOwner() || isSponsorAdmin();

/* ── Status that needs attention, worst first ── */
function alerts(sn) {
  const out = [];
  if (!sn.state.started) out.push(["warn", "The market hasn't opened. Open Controls and press Open the market when you're ready."]);
  if (sn.priceStale) out.push(["bad", "The ETH price feed is stale or invalid, so nobody can buy. Refresh the feed."]);
  if (sn.paused) out.push(["warn", "Acquisitions are paused."]);
  return out.map(([level, text]) => `<p class="alert ${level}" role="alert">${text}</p>`).join("");
}

/* ── Tabs ── */
function overviewTab(sn) {
  if (S.evErr) return `<div class="panel">${empty("Couldn't load activity", esc(S.evErr.message))}</div>`;
  if (S.evLoading) return `<div class="panel">${skelRows(6)}</div>`;
  const r = revenue(S.events), owned = sn.territories.filter(t => t.owned).length;
  const holders = leaderboard(sn.territories, S.events, "territories").filter(h => h.owned > 0);
  const d = S.adminData, st = sn.state;
  return `<div class="panel"><div class="stats g5">${stat("Claimed", owned + "/" + sn.territories.length)}${stat("Holders", holders.length)}${stat("Acquisitions", r.claims + r.takeovers, r.claims + " claims · " + r.takeovers + " takeovers")}${stat("Volume", fmtUsd(r.volumeUsd), "all purchases")}${stat("Buyers ever", r.wallets.size, "unique wallets")}</div></div>
  <div class="admin-grid mt">
    ${panel("Treasury earnings", rows([["Earned in ETH", fmtEth(r.eth, 6) + " ETH"], ["Treasury wallet", addr(d?.treasury || sn.owner)]]) + note("Lifetime credits from first claims and the treasury's share of takeover fees, including anything already withdrawn."))}
    ${panel("Funds in the contract", d ? rows([["ETH held", fmtEth(d.eth, 6) + " ETH"]]) + note("This includes money owed to sellers and holders. It isn't all yours.") : skelRows(2))}
    ${panel("Next reward drop", rows([["When", st.started ? when(st.nextDrop) + " (02:00 UTC)" : "After the market opens"], ["In the pot", fmtEth(st.rewardPot, 6) + " ETH"], ["Status", st.rewardPot === 0n ? pill("", "Nothing deposited") : st.totalWeight === 0n ? pill("warn", "Waiting for holders") : pill("good", "Ready to drop")], ["Total holder weight", st.totalWeight.toString()]]))}
    ${panel("ETH price feed", rows([["Status", sn.priceStale ? pill("bad", "Stale or invalid") : pill("good", "Fresh")], ["USD per ETH", sn.ethUsd > 0n ? unitsToText(sn.ethUsd, 6) : "—"], ["Updated", sn.priceUpdatedAt ? when(sn.priceUpdatedAt) : "never"], ["Counts as stale after", duration(sn.maxPriceAge)], ["Presale", !st.started ? pill("warn", "Not started") : inPresale(sn) ? pill("good", "Open until " + when(st.activationTime)) : pill("", "Ended")]]) + note("Territory prices are fixed in dollars and converted to ETH at the feed's rate when someone buys. If the feed goes stale, buying stops until it is updated."))}
  </div>
  <div class="panel mt"><div class="panel-h"><h2>Top holders</h2></div>${!holders.length ? empty("No holders yet") : `<div class="scroll-x"><table style="min-width:480px"><thead><tr><th>#</th><th>Wallet</th><th class="r">Territories</th><th class="r">Share</th><th class="r">Spent</th></tr></thead><tbody>${holders.slice(0, 10).map((h, i) => `<tr><td class="mono subtle">${i + 1}</td><td>${addr(h.account)}</td><td class="mono tab r">${h.owned}</td><td class="mono tab r">${(h.owned / sn.territories.length * 100).toFixed(1)}%</td><td class="mono tab r">${fmtUsd(h.value)}</td></tr>`).join("")}</tbody></table></div>`}</div>`;
}

function controlsTab(sn) {
  const st = sn.state, a = S.acct, panels = [];
  if (isOwner()) {
    panels.push(panel("Market", st.started
      ? rows([["Opened", when(st.startTime)], ["Status", inPresale(sn) ? pill("good", "Opening") : pill("good", "Open")]])
      : `<p class="muted" style="font-size:13px;margin-bottom:12px">Nobody can buy a territory until you open the market. Opening it is permanent and can be done once. Prices are $4, $6 and $8 for unclaimed tiles, and takeovers open at once.</p>${button("startpresale", "Open the market", 'data-act="startpresale"', "btn-primary")}` + note("The first reward drop is the first 02:00 UTC after you press this. Start a sale from the Sale panel whenever you want discounted prices.")));
    if (st.started && st.hasSale) {
      const live = st.saleEnd > st.now;
      panels.push(panel("Sale", (live ? rows([["Status", pill("good", "Sale running")], ["Ends", when(st.saleEnd)]]) + `<div style="margin-top:12px">${button("endsale", "End sale now", 'data-act="endsale"', "btn-danger")}</div>`
        : `<p class="muted" style="font-size:13px;margin-bottom:12px">No sale is running. A sale makes unclaimed territories cost the sale price ($2, $3 or $4) for a set time.</p>`)
        + form("sale", `<label>${live ? "Change the length (hours from now)" : "Length in hours"}<input name="saleHours" inputmode="decimal" autocomplete="off" value="${esc(S.drafts.saleHours ?? "24")}" placeholder="24"></label>` + button("sale", live ? "Restart with this length" : "Start sale", "", "btn-primary"))
        + note("Standard $2, Prime $3, Core $4 while it runs. Owned territories and takeovers aren't affected. A tile bought in a sale still costs a full everyday price to take over.")));
    }
    panels.push(panel("Acquisitions", `<p class="muted" style="font-size:13px;margin-bottom:12px">Currently <b>${sn.paused ? "paused" : "open"}</b>. Pausing never blocks withdrawals or reward claims.</p><div style="display:flex;gap:8px;flex-wrap:wrap">${button("pause", "Pause acquisitions", `data-act="pause" data-value="1" ${sn.paused ? "disabled" : ""}`, sn.paused ? "btn-secondary" : "btn-danger")}${button("pause", "Resume acquisitions", `data-act="pause" data-value="0" ${sn.paused ? "" : "disabled"}`, sn.paused ? "btn-primary" : "btn-secondary")}</div>`));
  }
  if (S.adminData && eq(S.adminData.treasury, S.account) && a)
    panels.push(panel("Your treasury balance", rows([["ETH to withdraw", fmtEth(a.ethCredit, 6) + " ETH"]]) + `<div style="display:flex;gap:8px;margin-top:14px;flex-wrap:wrap">${button("withdrawEth", "Withdraw ETH", `data-act="withdraw" data-kind="withdrawEth" ${a.ethCredit === 0n ? "disabled" : ""}`, a.ethCredit > 0n ? "btn-primary" : "btn-secondary")}</div>` + note("This wallet is the treasury. The balance also includes any sale proceeds or unused payment credited to it.")));
  if (isOwner()) panels.push(panel("Transfer ownership", form("transfer", `<label>New owner address<input name="newOwner" autocomplete="off" spellcheck="false" value="${esc(S.drafts.newOwner ?? "")}" placeholder="0x…"></label>` + button("transfer", "Transfer ownership…", "", "btn-danger") + note("The new owner gets every owner control and you lose them. It doesn't move the treasury. A wrong address can't be undone."))));
  if (isOwner()) panels.unshift(calculatorPanel(sn));
  return `<div class="admin-grid">${panels.join("")}</div>`;
}

function contractTab(sn) {
  const copy = a => `<span class="copyrow">${addr(a)}<button class="btn btn-ghost btn-sm" data-act="copy" data-text="${a}" aria-label="Copy address ${short(a)}">Copy</button></span>`;
  return `<div class="admin-grid">
    ${panel("Addresses", rows([["Game contract", copy(CONTRACT)], ["Price feed", S.adminData?.feed ? copy(S.adminData.feed) : "—"], ["Owner", copy(sn.owner)], ["Treasury", S.adminData ? copy(S.adminData.treasury) : "—"]]))}
    ${panel("Fixed rules", rows([["Everyday price", "Standard $4 · Prime $6 · Core $8"], ["Sale price", "Standard $2 · Prime $3 · Core $4"], ["Takeover price step", "+" + sn.stepBps / 100 + "%"], ["Takeover fee", sn.feeBps / 100 + "% (80% to holders)"]]) + note("These are built into the contract. Changing them means deploying a new contract."))}
    ${panel("Export", `<p class="muted" style="font-size:13px;margin-bottom:12px">Download all ${S.events.length} acquisitions as a spreadsheet file (CSV). Older entries may not include a time.</p><button class="btn btn-secondary btn-sm" data-act="export" ${S.evLoading || S.evErr ? "disabled" : ""}>Download activity CSV</button>`)}
  </div>`;
}

export function adminPage() {
  const head = `<div class="intro"><div><h2>Admin</h2><p>Dashboard and controls for the contract owner. Every control is a wallet transaction.</p></div>${srcTag(LIVE ? "live" : "unconfigured")}</div>`;
  if (!LIVE) return `<div class="page">${head}<div class="panel">${empty("Admin needs a live deployment")}</div></div>`;
  const w = snapOrLoading(); if (w) return w;
  if (!canAdmin()) return `<div class="page">${head}<div class="panel">${empty("Owner wallet required", S.account ? "The connected wallet doesn't own this contract." : "Connect the owner wallet to continue.", S.account ? "" : '<button class="btn btn-primary btn-sm" data-act="connect">Connect wallet</button>')}</div></div>`;
  const sn = S.snap, tabs = [["overview", "Overview"], ["controls", "Controls"], ...(SPONSOR ? [["sponsors", "Sponsor ads"]] : []), ["contract", "Contract & data"]];
  const tab = tabs.some(t => t[0] === S.adminTab) ? S.adminTab : "overview";
  const body = { overview: overviewTab, controls: controlsTab, sponsors: sponsorsTab, contract: contractTab }[tab](sn);
  return `<div class="page">${saleBanner(sn)}${head}${alerts(sn)}<div class="seg" role="tablist" style="margin-bottom:16px">${tabs.map(([k, l]) => `<button class="${tab === k ? "on" : ""}" data-act="admintab" data-value="${k}" role="tab" aria-selected="${tab === k}">${l}</button>`).join("")}</div>${body}</div>`;
}
