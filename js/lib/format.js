/* Pure formatting and small utility helpers. */

const WEI = 10n ** 18n;
export function fmtEth(wei, d = 4) {
  const neg = wei < 0n, a = neg ? -wei : wei, w = a / WEI, f = a % WEI;
  let fs = f.toString().padStart(18, "0").slice(0, d).replace(/0+$/, "");
  if (w === 0n && f > 0n && !fs) return (neg ? "-" : "") + "<0." + "0".repeat(Math.max(0, d - 1)) + "1";
  return (neg ? "-" : "") + w.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",") + (fs ? "." + fs : "");
}
export const short = (a, n = 4) => a.slice(0, 2 + n) + "…" + a.slice(-n);
export const shortHash = h => h.slice(0, 10) + "…" + h.slice(-6);
export function ago(s) { const d = Math.max(0, Math.floor(Date.now() / 1000 - s)); if (d < 45) return "just now"; if (d < 3600) return Math.round(d / 60) + "m ago"; if (d < 86400) return Math.round(d / 3600) + "h ago"; if (d < 2592000) return Math.round(d / 86400) + "d ago"; return new Date(s * 1000).toISOString().slice(0, 10); }
export const pct = (p, w, dd = 1) => w <= 0 ? "0%" : ((p / w) * 100).toFixed(dd).replace(/\.0+$/, "") + "%";
export const bps = b => (b / 100).toFixed(2).replace(/\.?0+$/, "") + "%";
export const label = (code, i) => code + "-" + String(i + 1).padStart(2, "0");
export function nextPrice(p, step) { const n = (p * (10000n + BigInt(step))) / 10000n; return n === p ? p + 1n : n; }
export const esc = s => String(s).replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
/* USD amounts use 6 decimals, as in the contract. */
export function fmtUsd(v) { const c = (v + 5000n) / 10000n; return "$" + (c / 100n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ",") + "." + (c % 100n).toString().padStart(2, "0"); }
export const usdToWei = (usd, ethUsd) => (usd * WEI + ethUsd - 1n) / ethUsd;
export const fmtToken = (v, sym) => fmtEth(v, 2) + " " + esc(sym);
/** Right-pad UTF-8 text into `size` bytes of hex, refusing more than `max` bytes. */
export function utf8Hex(s, max, size, what) {
  const b = new TextEncoder().encode(s);
  if (b.length > max) throw new Error(what + " is too long: " + b.length + " of " + max + " bytes.");
  return Array.from(b, x => x.toString(16).padStart(2, "0")).join("").padEnd(size * 2, "0");
}
/** Exact decimal text for a fixed-point integer, and the reverse. */
export function unitsToText(v, decimals) {
  const s = v.toString().padStart(decimals + 1, "0"), frac = s.slice(-decimals).replace(/0+$/, "");
  return s.slice(0, -decimals) + (frac ? "." + frac : "");
}
export function parseUnits(text, decimals, what) {
  const m = /^(\d*)(?:\.(\d*))?$/.exec(String(text).trim().replace(/,/g, ""));
  if (!m || !(m[1] || m[2]) || (m[2] || "").length > decimals) throw new Error("Enter " + what + " as a number with at most " + decimals + " decimal places.");
  const v = BigInt((m[1] || "0") + (m[2] || "").padEnd(decimals, "0"));
  if (v === 0n) throw new Error(what[0].toUpperCase() + what.slice(1) + " must be more than zero.");
  return v;
}
export const percentText = bps => unitsToText(BigInt(bps), 2) + "%";
/** "30" or "12.5" -> basis points. Unlike amounts, zero is allowed. */
export function parsePercent(text) {
  const m = /^(\d{1,3})(?:\.(\d{1,2}))?$/.exec(String(text).trim().replace(/%$/, ""));
  const v = m ? Number(m[1]) * 100 + Number((m[2] || "").padEnd(2, "0")) : NaN;
  if (!(v >= 0 && v <= 10000)) throw new Error("Enter a percentage from 0 to 100, with at most 2 decimal places.");
  return v;
}
export const eq = (a, b) => !!a && !!b && a.toLowerCase() === b.toLowerCase();
