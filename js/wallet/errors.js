/* Maps wallet/RPC errors to user-facing messages. */
import { NET } from "../config.js";
import { ERRORS } from "../chain/abi.js";

function revertData(e) {
  for (let x = e, i = 0; x && i < 6; x = x.data || x.error || x.cause, i++) {
    if (typeof x === "string" && /^0x[0-9a-f]{8}/i.test(x)) return x;
    if (typeof x?.data === "string" && /^0x[0-9a-f]{8}/i.test(x.data)) return x.data;
  }
  return null;
}
export function txError(e) {
  const msg = (e?.shortMessage || e?.message || String(e || "")).toString();
  if (e?.code === 4001 || /user rejected|user denied|rejected the request/i.test(msg)) return { kind: "rejected", title: "Request rejected", detail: "You declined the request in your wallet. Nothing was sent." };
  if (e?.kind === "wrong-chain") return { kind: "wrong-chain", title: "Wrong network", detail: "Switch your wallet to " + NET.name + "." };
  if (/insufficient funds/i.test(msg)) return { kind: "funds", title: "Insufficient balance", detail: "Your wallet doesn't hold enough ETH to cover this transaction and its gas." };
  let rd = revertData(e);
  if (!rd) { const m = msg.match(/0x([0-9a-fA-F]{8})/g)?.find(x => ERRORS[x.slice(2).toLowerCase()]); if (m) rd = m; }
  if (rd && ERRORS[rd.slice(2, 10).toLowerCase()]) return { kind: "reverted", title: "Transaction would fail", detail: ERRORS[rd.slice(2, 10).toLowerCase()] };
  if (/execution reverted/i.test(msg)) return { kind: "reverted", title: "Transaction would fail", detail: "The contract rejected this transaction." };
  if (/fetch|network|timeout|RPC responded/i.test(msg)) return { kind: "network", title: "Network error", detail: "Couldn't reach the Robinhood Chain RPC. Check your connection and try again." };
  return { kind: "unknown", title: "Something went wrong", detail: msg.slice(0, 240) };
}
