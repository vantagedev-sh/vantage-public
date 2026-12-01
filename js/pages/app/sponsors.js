/* Sponsor a sector: the public page for booking a paid billboard. */
import { SPONSOR } from "../../config.js";
import { eq, esc, fmtEth, fmtUsd, percentText } from "../../lib/format.js";
import { weiToUsd } from "./calculator.js";
import { isQueued, isRunning, liveAd } from "../../data/sponsors.js";
import { S } from "../../state.js";
import { addr, empty, srcTag, stat } from "../../ui/components.js";
import { button, field, form, note, panel, pill } from "./adminParts.js";
import { snapOrLoading } from "./shared.js";
import { when } from "./sale.js";

const STATE = { pending: ["warn", "Waiting for review"], rejected: ["bad", "Rejected · refunded"], cancelled: ["", "Withdrawn · refunded"], takendown: ["bad", "Taken down"] };
export const adState = (a, now) => isRunning(a, now) ? ["good", "Running"] : isQueued(a, now) ? ["good", "Starts " + when(a.start)] : STATE[a.status] || ["", "Finished"];

/** `raw` shows the exact stored text, for the admin's review. Everyone else only sees their own. */
export function adTable(sn, list, actions, raw = false) {
  return `<div class="scroll-x"><table style="min-width:640px"><thead><tr><th>Ad</th><th>Sector</th><th class="r">Days</th><th class="r">Paid</th><th>${raw ? "From" : "Status"}</th><th></th></tr></thead><tbody>${list.map(a => {
    const [level, label] = adState(a, sn.state.now);
    return `<tr><td style="max-width:280px;white-space:normal;overflow-wrap:anywhere"><b>${esc(a.name)}</b>${a.message ? `<div class="subtle">${esc(a.message)}</div>` : ""}</td><td class="mono">${sn.sectors[a.sector].code}</td><td class="mono tab r">${a.days}</td><td class="mono tab r">${fmtEth(a.paid, 6)} ETH</td><td>${raw ? addr(a.sponsor) : pill(level, label)}</td><td>${actions(a)}</td></tr>`;
  }).join("")}</tbody></table></div>`;
}

export function adTotal(sp, days) {
  const n = /^\d+$/.test(days) ? Number(days) : 0;
  return n >= 1 && n <= 30 ? `${fmtEth(sp.pricePerDay * BigInt(n), 6)} ETH for ${n} day${n > 1 ? "s" : ""}` : "Choose 1 to 30 days";
}

function booking(sn) {
  const sp = sn.sponsors, d = S.drafts, days = d.adDays ?? "7", sector = d.adSector ?? "0";
  const options = sn.sectors.map(s => `<option value="${s.id}" ${String(s.id) === sector ? "selected" : ""}>${esc(s.name)}${liveAd(sn, s.id) ? " (booked now: yours would follow)" : ""}</option>`).join("");
  return form("sponsor", `<label>Sector<select name="adSector">${options}</select></label>
    ${field("adDays", "Days (1 to 30)", days)}
    <label>Ad name<input name="adName" maxlength="24" autocomplete="off" value="${esc(d.adName ?? "")}" placeholder="Up to 24 bytes"></label>
    <label>Message<input name="adMsg" maxlength="80" autocomplete="off" value="${esc(d.adMsg ?? "")}" placeholder="Up to 80 bytes. No links or wallet addresses"></label>
    <p class="mono" data-ad-total style="font-size:15px">${adTotal(sp, days)}</p>
    ${S.account ? button("sponsor", "Send for review…", "", "btn-primary") : '<button type="button" class="btn btn-primary btn-sm" data-act="connect">Connect wallet</button>'}`)
    + note("Your payment is held until the team reviews your ad. If it's rejected, or you withdraw it first, you get all of it back. An approved ad can be taken down for breaking the rules, without a refund. Ad text is stored publicly on-chain.");
}

export function sponsorsPage() {
  const head = `<div class="intro"><div><h2>Sponsor a sector</h2><p>Pay to put your project on one of the four sides of the VANTAGE cube. Part of every approved ad goes to territory owners.</p></div>${srcTag(SPONSOR ? "live" : "unconfigured")}</div>`;
  if (!SPONSOR) return `<div class="page">${head}<div class="panel">${empty("Sponsor ads aren't open yet", "They start once the sponsor contract is set up on this network.")}</div></div>`;
  const w = snapOrLoading(); if (w) return w;
  const sn = S.snap, sp = sn.sponsors;
  if (!sp) return `<div class="page">${head}<div class="panel">${empty("Couldn't read the sponsor board", "Try again in a moment.")}</div></div>`;
  const mine = S.account ? sp.ads.filter(a => eq(a.sponsor, S.account)).reverse() : [], credit = S.acct?.sponsorCredit ?? 0n;
  const banners = sn.sectors.map(s => { const ad = liveAd(sn, s.id); return stat(s.code + " banner", ad ? esc(ad.name) : "Open", ad ? "until " + when(ad.end) : "available"); }).join("");
  return `<div class="page">${head}<div class="panel"><div class="stats">${banners}</div></div>
  <div class="admin-grid mt">
    ${panel("Book a banner", booking(sn))}
    ${panel("Where your payment goes", `<p style="font-size:26px;letter-spacing:-.02em"><span class="lime">${percentText(sp.ownersBps)}</span> to territory owners</p><p class="muted" style="font-size:13px;margin-top:6px">${percentText(10000 - sp.ownersBps)} goes to the VANTAGE team. The owners' part buys ${esc(sn.symbol)} for the daily 02:00 UTC drop.</p><p class="muted" style="font-size:13px;margin-top:12px">${fmtEth(sp.pricePerDay, 6)} ETH (about ${fmtUsd(weiToUsd(sn, sp.pricePerDay))}) per day. So far owners have been sent ${fmtEth(sp.toOwners, 6)} ETH from sponsors.</p>`)}
  </div>
  ${credit > 0n ? `<div class="panel mt" style="padding:18px 20px;display:flex;gap:14px;align-items:center;flex-wrap:wrap"><span>You have <b>${fmtEth(credit, 6)} ETH</b> to withdraw from the sponsor board.</span>${button("adWithdraw", "Withdraw", 'data-act="adwithdraw"', "btn-primary")}</div>` : ""}
  ${mine.length ? `<div class="panel mt"><div class="panel-h"><h2>Your ads</h2></div>${adTable(sn, mine, a => a.status === "pending" ? button("adCancel" + a.id, "Withdraw request", `data-act="ad" data-kind="adCancel" data-id="${a.id}"`) : "")}</div>` : ""}</div>`;
}
