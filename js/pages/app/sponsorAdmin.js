/* Admin tab for paid sector billboards: review requests, take ads down, set terms, withdraw. */
import { eq, esc, fmtEth, percentText, unitsToText } from "../../lib/format.js";
import { isQueued, isRunning, shownText } from "../../data/sponsors.js";
import { S } from "../../state.js";
import { addr, empty, stat } from "../../ui/components.js";
import { button, field, form, note, panel, pill } from "./adminParts.js";
import { adTable } from "./sponsors.js";

export function sponsorsTab(sn) {
  const sp = sn.sponsors;
  if (!sp) return `<div class="panel">${empty("Couldn't read the sponsor board", "Check CONFIG.sponsorBoard in js/config.js.")}</div>`;
  const mine = eq(sp.admin, S.account), now = sn.state.now, credit = S.acct?.sponsorCredit ?? 0n;
  const pending = sp.ads.filter(a => a.status === "pending"), running = sp.ads.filter(a => isRunning(a, now) || isQueued(a, now));
  const stats = `<div class="panel"><div class="stats g5">${stat("Waiting for review", pending.length)}${stat("Running or queued", running.length)}${stat("Price per day", fmtEth(sp.pricePerDay, 6), "ETH")}${stat("Sent to owners", fmtEth(sp.toOwners, 6), "ETH")}${stat("Your share so far", fmtEth(sp.toAdmin, 6), "ETH")}</div></div>`;
  if (!mine) return stats + `<div class="panel mt"><p class="muted" style="padding:20px;font-size:13px">Only ${addr(sp.admin)} can manage ads.</p></div>`;
  const review = pending.length ? adTable(sn, pending, a => `${button("adApprove" + a.id, "Approve", `data-act="ad" data-kind="adApprove" data-id="${a.id}"`, "btn-primary")} ${button("adReject" + a.id, "Reject", `data-act="ad" data-kind="adReject" data-id="${a.id}"`)}${shownText(a).hidden ? " " + pill("bad", "Looks like a scam or link: the site will hide it") : ""}`, true) : empty("No requests waiting");
  const live = running.length ? adTable(sn, running, a => button("adTakeDown" + a.id, "Take down", `data-act="ad" data-kind="adTakeDown" data-id="${a.id}"`, "btn-danger"), true) : empty("No ads running");
  return `${stats}<div class="panel mt"><div class="panel-h"><h2>Waiting for your review</h2></div>${review}</div>
  <div class="panel mt"><div class="panel-h"><h2>Running and queued</h2></div>${live}</div>
  <div class="admin-grid mt">
    ${panel("Your earnings", `<div style="margin-bottom:12px">${stat("Ready to withdraw", fmtEth(credit, 6), "ETH")}</div>${button("adWithdraw", "Withdraw", `data-act="adwithdraw" ${credit === 0n ? "disabled" : ""}`, credit > 0n ? "btn-primary" : "btn-secondary")}`)}
    ${panel("Price and split", form("adTerms", field("adPrice", "ETH per day", unitsToText(sp.pricePerDay, 18)) + field("adShare", "Percent to territory owners (30 to 100)", unitsToText(BigInt(sp.ownersBps), 2)) + button("adTerms", "Save terms") + note(`Now <b>${percentText(sp.ownersBps)}</b> to territory owners and <b>${percentText(10000 - sp.ownersBps)}</b> to you. New terms apply to new requests only. The contract never lets the owners' share go below 30%.`)))}
  </div>`;
}
