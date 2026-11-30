/* JSON-RPC transport and ABI word helpers. */
import { CONTRACT, RPC_URL } from "../config.js";

let rpcId = 1;
export async function rpc(method, params = []) {
  const res = await fetch(RPC_URL, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ jsonrpc: "2.0", id: rpcId++, method, params }) });
  if (!res.ok) throw new Error("RPC responded " + res.status);
  const j = await res.json();
  if (j.error) { const e = new Error(j.error.message || "RPC error"); e.data = j.error.data; throw e; }
  return j.result;
}
export const pad = v => BigInt(v).toString(16).padStart(64, "0");
export const padAddr = a => a.toLowerCase().replace(/^0x/, "").padStart(64, "0");
export const callAt = (to, sel, args = "") => rpc("eth_call", [{ to, data: "0x" + sel + args }, "latest"]);
export const call = (sel, args = "") => callAt(CONTRACT, sel, args);
export function words(hex) { const h = hex.replace(/^0x/, ""); const w = []; for (let i = 0; i < h.length; i += 64) w.push(h.slice(i, i + 64)); return w; }
export const W = w => BigInt("0x" + (w || "0"));
export const wAddr = w => "0x" + w.slice(24);
/** Decode UTF-8 from hex: the first `len` bytes, or everything up to the zero padding. */
export function text(h, len) {
  let bytes = (h.match(/../g) || []).map(b => parseInt(b, 16));
  if (len !== undefined) bytes = bytes.slice(0, len);
  else while (bytes.length && bytes[bytes.length - 1] === 0) bytes.pop();
  return new TextDecoder().decode(new Uint8Array(bytes));
}
