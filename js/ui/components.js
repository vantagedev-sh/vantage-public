/* Small reusable HTML view helpers. */
import { NET } from "../config.js";
import { eq, fmtEth, fmtToken, label, short, shortHash } from "../lib/format.js";
import { S } from "../state.js";

const MARK = `<svg viewBox="0 0 20 18" width="20" height="18" aria-hidden="true"><g fill="currentColor"><rect width="5" height="5" rx="1"/><rect x="15" width="5" height="5" rx="1"/><rect x="3.5" y="6.5" width="5" height="5" rx="1"/><rect x="11.5" y="6.5" width="5" height="5" rx="1"/></g><rect x="7.5" y="13" width="5" height="5" rx="1" fill="#C6F432"/></svg>`;
export const wordmark = () => `<span class="wm">${MARK}<b>VANTAGE</b></span>`;
/* Networks without a block explorer (local) render plain text instead of links. */
const link = (cls, path, inner, extra = "") => NET.explorer ? `<a class="${cls}" href="${NET.explorer}${path}" target="_blank" rel="noopener" ${extra}>${inner}</a>` : `<span class="${cls}" ${extra}>${inner}</span>`;
export const addr = a => link("addr", "/address/" + a, short(a) + (eq(a, S.account) ? '<span class="you">You</span>' : ""), `title="${a}"`);
export const txLink = h => link("txl", "/tx/" + h, shortHash(h) + (NET.explorer ? " ↗" : ""));
export function srcTag(src) {
  const c = { live: ["Live", "b-lime", "Read directly from the VANTAGE contract on " + NET.name + "."], preview: ["Sample data", "b-warn", "Illustrative preview. Not blockchain data."], unconfigured: ["Not deployed", "", "No contract address is configured."] }[src];
  return `<span class="badge ${c[1]}" title="${c[2]}"><span class="dot ${src === "live" ? "pulse" : ""}"></span>${c[0]}</span>`;
}
export const empty = (t, b = "", a = "") => `<div class="empty"><div class="g">${"<span></span>".repeat(9)}</div><p class="t">${t}</p>${b ? `<p class="b">${b}</p>` : ""}${a ? `<div class="a">${a}</div>` : ""}</div>`;
export const notDeployed = what => empty(what + " needs a live deployment", "This view only shows verifiable on-chain data, so it stays empty until a VANTAGE contract is configured.", `<a class="btn btn-secondary btn-sm" href="#/docs" data-scroll="deployment">Deployment guide</a>`);
export const paidText = e => e.inToken ? fmtToken(e.paid, S.snap?.symbol || "VANTAGE") : fmtEth(e.paid) + " ETH";
export const stat = (l, v, s = "") => `<div class="stat"><div class="label">${l}</div><div class="v">${v}</div>${s ? `<div class="s">${s}</div>` : ""}</div>`;
export const bar = (v, m, lime) => `<div class="bar ${lime ? "lime" : ""}"><i style="width:${m > 0 ? Math.min(100, v / m * 100) : 0}%"></i></div>`;
export const skelRows = n => Array.from({ length: n }, () => `<div style="padding:12px 16px"><span class="skel" style="height:16px"></span></div>`).join("");
export function labelFor(id) { const t = S.snap?.territories[id]; const s = t && S.snap.sectors[t.sectorId]; return t ? label(s?.code || "SEC", t.index) : "#" + id; }
export const legend = (mine = true) => `<ul class="legend"><li><i style="background:var(--ink-850);border:1px solid rgba(255,255,255,.1)"></i>Available</li><li><i style="background:#30353D"></i>Owned</li><li><i style="background:#4A515B"></i>Contested</li>${mine ? `<li><i style="background:rgba(198,244,50,.85)"></i>Yours</li>` : ""}</ul>`;
