/* Sale phase: presale rules before activation, price levels after it. */
import { fmtUsd } from "../../lib/format.js";
import { S } from "../../state.js";
import { countdown } from "../../ui/countdown.js";

export const PRESALE_LIMIT = 5;
const LEVEL_HOLD = 3600;
const LEVEL_PRICES = [1000000n, 3000000n, 5000000n, 8000000n];

export const inPresale = sn => !!sn.state && sn.state.now < sn.state.activationTime;
export const when = ts => new Date(ts * 1000).toLocaleString(undefined, { dateStyle: "medium", timeStyle: "short" });
export function duration(s) {
  if (s <= 0) return "now";
  const d = Math.floor(s / 86400), h = Math.floor(s % 86400 / 3600), m = Math.max(1, Math.ceil(s % 3600 / 60));
  return d ? d + "d " + h + "h" : h ? h + "h " + (m % 60) + "m" : m + "m";
}

/** Why this wallet can't buy this territory right now, or null. */
export function blockedReason(sn, t) {
  if (sn.source === "preview") return "Preview mode — acquisitions are disabled until a VANTAGE contract is deployed and configured.";
  if (sn.paused) return "Acquisitions are paused on the contract.";
  if (sn.state.now < sn.state.startTime) return "The sale starts " + when(sn.state.startTime) + ".";
  if (sn.priceStale) return "The contract's price feed is stale, so purchases can't be priced right now.";
  if (inPresale(sn) && t.owned) return "Takeovers open when the presale ends, " + when(sn.state.activationTime) + ".";
  if (inPresale(sn) && S.account && S.acct && S.acct.presaleClaims >= PRESALE_LIMIT) return "This wallet has used all " + PRESALE_LIMIT + " of its presale claims.";
  return null;
}

export function saleBanner(sn) {
  const st = sn.state; if (!st) return "";
  let title, body, action = "";
  if (st.now < st.startTime) { title = "Sale not started"; body = "Opens in " + countdown(st.startTime - st.now) + " (" + when(st.startTime) + ")."; }
  else if (inPresale(sn)) {
    title = "Presale";
    body = `Unclaimed territories cost ${fmtUsd(st.claimPriceUsd)}, up to ${PRESALE_LIMIT} per wallet. Takeovers open in ${countdown(st.activationTime - st.now)} (${when(st.activationTime)}). The first reward drop is ${when(st.nextDrop)} (02:00 UTC).${S.account && S.acct ? ` You've used ${S.acct.presaleClaims} of ${PRESALE_LIMIT}.` : ""}`;
  } else {
    title = "Open market · level " + st.level + " of 3";
    body = `Unclaimed territories cost ${fmtUsd(st.claimPriceUsd)}. Owned territories can be taken over at their current price. Next reward drop (02:00 UTC) in ${countdown(st.nextDrop - st.now)}.`;
    if (st.candidateLevel > 0) {
      const wait = st.candidateSince + LEVEL_HOLD - st.now;
      body += ` Level ${st.candidateLevel} (${fmtUsd(LEVEL_PRICES[st.candidateLevel])}) is pending. ${wait > 0 ? "It can be confirmed in " + duration(wait) + "." : "It's ready: the next purchase or market-cap check confirms it if the market cap still qualifies."}`;
      if (wait <= 0 && S.account) action = `<button class="btn btn-secondary btn-sm" data-act="checkpoint" ${S.wd.kind !== "idle" ? "disabled" : ""}>Check market cap</button>`;
    }
  }
  return `<div class="sale" role="status"><b>${title}</b><span>${body}</span>${action}</div>`;
}
