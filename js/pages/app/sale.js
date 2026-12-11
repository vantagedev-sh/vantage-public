/* Sale phase: not started, presale, then the open market. */
import { fmtUsd } from "../../lib/format.js";
import { S } from "../../state.js";
import { countdown } from "../../ui/countdown.js";

export const PRESALE_LIMIT = 5;

export const inPresale = sn => !!sn.state && sn.state.started && sn.state.now < sn.state.activationTime;
export const when = ts => new Date(ts * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
export function duration(s) {
  if (s <= 0) return "now";
  const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.max(1, Math.ceil(s % 3600 / 60));
  return d ? d + "d " + h + "h" : h ? h + "h " + (m % 60) + "m" : m + "m";
}

/** Why this wallet can't buy this territory right now, or null. */
export function blockedReason(sn, t) {
  if (sn.source === "preview") return "Preview mode — acquisitions are disabled until a contract is deployed and configured.";
  if (sn.paused) return "Acquisitions are paused on the contract.";
  if (!sn.state.started) return "The presale hasn't started yet.";
  if (sn.priceStale) return "The ETH price feed is stale, so purchases can't be priced right now. Try again shortly.";
  if (inPresale(sn) && t.owned) return "Takeovers open when the presale ends, " + when(sn.state.activationTime) + ".";
  if (inPresale(sn) && S.account && S.acct && S.acct.presaleClaims >= PRESALE_LIMIT) return "This wallet has used all " + PRESALE_LIMIT + " of its presale claims.";
  return null;
}

/* Standard, Prime and Core cost $2, $3 and $4 in the presale, and double once takeovers open. */
const standardUsd = () => 2000000n;
export function saleBanner(sn) {
  const st = sn.state; if (!st) return "";
  let title, body;
  if (!st.started) { title = "Presale not started"; body = "The team hasn't opened the presale yet. Territories can't be claimed until it starts."; }
  else if (inPresale(sn)) {
    title = "Presale";
    body = `Standard territories cost ${fmtUsd(standardUsd())}, Prime $3 and Core $4, up to ${PRESALE_LIMIT} per wallet. Takeovers open in ${countdown(st.activationTime - st.now)} (${when(st.activationTime)}). The first reward drop is ${when(st.nextDrop)} (02:00 UTC).${S.account && S.acct ? ` You've used ${S.acct.presaleClaims} of ${PRESALE_LIMIT}.` : ""}`;
  } else if (st.saleEnd > st.now) {
    title = "Sale";
    body = `Unclaimed territories cost the presale price: Standard ${fmtUsd(standardUsd())}, Prime $3, Core $4. The sale ends in ${countdown(st.saleEnd - st.now)} (${when(st.saleEnd)}). Owned territories can still be taken over at their current price.`;
  } else {
    title = "Open market";
    body = `Unclaimed territories now cost double the presale price. Owned territories can be taken over at their current price. Next reward drop (02:00 UTC) in ${countdown(st.nextDrop - st.now)}.`;
  }
  return `<div class="sale" role="status"><b>${title}</b><span>${body}</span></div>`;
}
