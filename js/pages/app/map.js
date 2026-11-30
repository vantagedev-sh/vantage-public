/* Market map page, detail panel and acquire flow UI. */
import { LIVE, NET } from "../../config.js";
import { ago, bps, eq, esc, fmtEth, fmtToken, fmtUsd, label, pct, short } from "../../lib/format.js";
import { S } from "../../state.js";
import { SLIPPAGE_BPS, cancelFlow } from "../../wallet/transactions.js";
import { empty, labelFor, legend, paidText, srcTag, txLink } from "../../ui/components.js";
import { player } from "../../ui/badges.js";
import { grid } from "../../ui/grid.js";
import { cube, cubeControls, cubeLegend } from "../../ui/cube.js";
import { finder } from "../../ui/finder.js";
import { tierOf } from "../../data/tiers.js";
import { snapOrLoading } from "./shared.js";
import { blockedReason, saleBanner } from "./sale.js";
import { outpostSection } from "./outpost.js";

export function mapPage(q) {
  const w = snapOrLoading(); if (w) return w;
  const sn = S.snap;
  if (!sn.sectors.length) return `<div class="page"><div class="panel">${empty("No sectors on-chain yet", "The contract is deployed but no sectors have been created yet.")}</div></div>`;
  const sel = q.get("t") !== null && /^\d+$/.test(q.get("t")) ? Number(q.get("t")) : null;
  // Leaving a territory resets its purchase panel, but never abandons a transaction in the wallet or on-chain.
  if (sel !== S.selected) { S.selected = sel; if (!["sign", "pending"].includes(S.flow.kind)) { S.flow = { kind: "idle" }; cancelFlow(); } }
  const slug = q.get("sector"), active = slug ? sn.sectors.find(s => s.slug === slug) : null;
  const t = sel !== null ? sn.territories[sel] || null : null;
  const mobile = matchMedia("(max-width: 767px)").matches, desktop = matchMedia("(min-width: 1024px)").matches;
  const mobileSec = active || (t ? sn.sectors[t.sectorId] : sn.sectors[0]);
  const ids = mobile ? [mobileSec.id] : active ? [active.id] : null;
  const is3d = S.mapView === "cube", shown = is3d ? active : mobile ? mobileSec : active;
  const view = (v, l) => `<button class="${S.mapView === v ? "on" : ""}" data-act="mapview" data-value="${v}" aria-pressed="${S.mapView === v}">${l}</button>`;
  const owned = sn.territories.filter(x => x.owned).length, total = sn.territories.length, av = sn.territories.filter(x => !x.owned);
  const floor = av.length ? av.reduce((m, x) => x.price < m ? x.price : m, av[0].price) : null;
  const chip = (on, href, inner, cls = "") => `<button class="${on ? "on" : ""} ${cls}" data-href="${href}" role="tab" aria-selected="${on}">${inner}</button>`;
  const base = "/app/map" + (sel !== null ? "?t=" + sel : "");
  const withSector = s => "/app/map?sector=" + s + (sel !== null ? "&t=" + sel : "");
  return `<div class="mapwrap"><section class="mapmain" aria-label="Territory map">
    ${saleBanner(sn)}
    <div class="toolbar"><div style="display:flex;gap:10px;align-items:center">${srcTag(sn.source)}<div class="seg" role="group" aria-label="Map view">${view("cube", "3D cube")}${view("flat", "Flat")}</div>${sn.paused ? '<span class="warn" style="font-size:12px">Acquisitions paused</span>' : ""}</div>
    <div class="ministats"><div><span>Owned</span>${owned}/${total}</div><div><span>Claimed</span>${pct(owned, total)}</div><div><span>Floor</span>${floor !== null ? fmtEth(floor) + " ETH" : "—"}</div></div></div>
    <div class="scroll-x" style="margin-top:16px"><div class="seg" role="tablist" aria-label="Sector filter">${mobile && !is3d ? "" : chip(!active, base, "All sectors")}${sn.sectors.map(s => chip(shown?.id === s.id, withSector(s.slug), `<span class="mono subtle" style="font-size:10.5px">${s.code}</span> ${esc(s.name)}`)).join("")}</div></div>
    <div style="margin-top:12px">${finder("map")}</div>
    <div class="canvas" id="canvas" data-tiphost><div class="grid-bg"></div><div style="position:relative" data-map>${is3d ? cube(sn, { id: "map", selected: sel, face: active ? active.id : null }) + cubeControls(sn, "map") : grid(sn, { sectorIds: ids, selected: sel })}</div></div>
    <div style="margin-top:16px;display:flex;flex-wrap:wrap;justify-content:space-between;gap:12px;align-items:center">${is3d ? cubeLegend(!!S.account && LIVE) : legend(!!S.account && LIVE)}<p class="faint only-d" style="font-size:11.5px;display:flex;gap:6px;align-items:center"><span class="kbd">←↑→↓</span> move <span class="kbd">Enter</span> inspect <span class="kbd">Esc</span> close</p></div>
  </section>
  ${desktop ? `<aside class="detail" aria-label="Territory details"><div class="stick">${t ? detailPanel(t) : empty("Select a territory", "Inspect ownership, price and on-chain history. Available territories can be acquired with your connected wallet.")}</div></aside>`
    : t ? `<div class="overlay" data-act="clearsel"></div><div class="sheet" role="dialog" aria-modal="true" aria-label="Territory details"><div class="grab"><i></i></div>${detailPanel(t)}</div>` : ""}
  </div>`;
}
/** The buy controls and progress for one territory, shared with the landing page. */
export function purchasePanel(t) {
  const sn = S.snap, s = sn.sectors[t.sectorId];
  return acquireFlow(t, label(s?.code || "SEC", t.index), blockedReason(sn, t), eq(t.owner, S.account));
}
function detailPanel(t) {
  const sn = S.snap, s = sn.sectors[t.sectorId], lbl = label(s?.code || "SEC", t.index), mine = eq(t.owner, S.account), preview = sn.source === "preview";
  const hist = S.events.filter(e => e.territoryId === t.id);
  return `<div class="fade"><div class="dp-h"><div style="min-width:0"><div style="display:flex;gap:8px;align-items:center"><span class="label">${esc(s?.name || "")}</span>${srcTag(sn.source)}</div><h2 class="mono" style="margin-top:6px;font-size:22px;font-weight:500;letter-spacing:-.02em">${lbl}</h2></div>
  <div style="display:flex;gap:8px;align-items:center"><span class="badge ${!t.owned || mine ? "b-lime" : ""}">${!t.owned ? "Available" : mine ? "Yours" : "Owned"}</span><button class="btn btn-ghost btn-sm" style="padding:0 8px" data-act="clearsel" aria-label="Close details">&times;</button></div></div>
  <div class="dp-b">
    <div class="cells"><div><div class="label">${t.owned ? "Takeover price" : "Price"}</div><div class="v lime">${fmtUsd(t.priceUsd)}</div></div><div><div class="label">After next acquisition</div><div class="v">${fmtUsd(nextUsd(sn, t))}</div></div><div><div class="label">Acquisitions</div><div class="v">${t.count}</div></div><div><div class="label">Price step</div><div class="v">+${bps(sn.stepBps)}</div></div></div>
    <dl class="meta"><div><dt>Tier</dt><dd><span class="tier-tag ${tierOf(t.id).key}">${tierOf(t.id).name}</span> <span class="mono subtle">${tierOf(t.id).weight} weight</span></dd></div><div><dt>In ETH</dt><dd class="mono muted">≈ ${fmtEth(t.price, 6)} ETH</dd></div><div><dt>Owner</dt><dd>${!t.owned ? '<span class="subtle">None</span>' : t.owner ? player(t.owner) : '<span class="subtle">Sample owner</span>'}</dd></div><div><dt>Sector</dt><dd class="muted">${esc(s?.name || "")} <span class="mono subtle">· ${s?.code}</span></dd></div><div><dt>Territory ID</dt><dd class="mono muted">#${t.id}</dd></div>${t.last ? `<div><dt>Last acquired</dt><dd class="muted">${ago(t.last)}</dd></div>` : ""}${t.owned ? `<div><dt>Seller receives</dt><dd class="mono muted">${bps(10000 - sn.feeBps)} of price</dd></div>` : ""}</dl>
    <button class="btn btn-secondary w-full" data-act="inside" data-where="map" data-id="${t.id}">Go inside this territory</button>
    <div>${acquireFlow(t, lbl, blockedReason(sn, t), mine)}</div>
    ${outpostSection(t)}
    <section><h3 class="label" style="margin-bottom:10px">Transaction history</h3>${preview ? '<p class="subtle" style="font-size:12.5px">History appears once the contract is live.</p>' : S.evLoading ? '<p class="subtle" style="font-size:12.5px">Loading on-chain history…</p>' : !hist.length ? '<p class="subtle" style="font-size:12.5px">No acquisitions recorded on-chain yet.</p>' :
      `<ol class="list" style="border:1px solid var(--line);border-radius:6px;overflow:hidden">${hist.slice(0, 12).map(e => `<li style="display:flex;justify-content:space-between;gap:12px;padding:8px 12px;background:var(--ink-850)"><div>${player(e.buyer)}<div class="subtle" style="font-size:11px">${e.ts ? ago(e.ts) : "Block " + e.block}${e.previousOwner ? " · resale" : " · primary"}</div></div><div class="r"><div class="mono tab" style="font-size:12px">${paidText(e)}</div>${txLink(e.tx)}</div></li>`).join("")}</ol>`}</section>
  </div></div>`;
}
/* Prices are set in USD. */
const nextUsd = (sn, t) => t.priceUsd * BigInt(10000 + sn.stepBps) / 10000n;

function currencyPicker(busy) {
  const b = (v, l) => `<button class="${S.currency === v ? "on" : ""}" data-act="currency" data-value="${v}" aria-pressed="${S.currency === v}" ${busy ? "disabled" : ""}>${l}</button>`;
  return `<div style="display:flex;justify-content:space-between;align-items:center;gap:12px;margin-bottom:12px"><span class="label">Pay with</span><div class="seg">${b("eth", "ETH")}${b("token", esc(S.snap.symbol))}</div></div>`;
}
function review(f, lbl) {
  const sym = S.snap.symbol, amount = v => f.inToken ? fmtToken(v, sym) : fmtEth(v, 6) + " ETH";
  const row = (k, v, cls = "") => `<div><dt>${k}</dt><dd class="${cls}">${v}</dd></div>`;
  let out = `<dl class="review fade">${row("Territory", lbl)}${row("Price", fmtUsd(f.usd) + " · " + amount(f.cost))}${row(f.inToken ? "Maximum you pay" : "You send (maximum price)", amount(f.max))}${row("Seller", f.prev ? short(f.prev) : "Primary — protocol")}${f.fee !== null ? row("Protocol fee (from seller)", amount(f.fee)) : ""}${row("Est. network fee", "≈ " + fmtEth(f.gasCost, 6) + " ETH")}${row("Your ETH balance", fmtEth(f.balance, 6) + " ETH")}${f.inToken ? row("Your " + esc(sym) + " balance", fmtToken(f.tokenBalance, sym), f.shortToken ? "down" : "") : ""}</dl>`;
  const buffer = bps(Number(SLIPPAGE_BPS));
  out += `<p class="faint" style="font-size:11.5px;margin-top:8px">${f.inToken ? `The maximum is ${buffer} above the quote; only the exact price is taken.${f.needsApproval ? " Your wallet will ask twice: first to approve the maximum, then to acquire." : ""}` : `The amount sent is ${buffer} above the quote to absorb price-feed moves. Any unused ETH is added to your ETH credit, which you withdraw from Portfolio.`}</p>`;
  if (!f.ok) out += `<p class="down" style="font-size:12.5px;margin-top:10px">${f.shortToken ? `Not enough ${esc(sym)} for this purchase.` : "Not enough ETH to cover this purchase and its network fee."}</p>`;
  return out;
}
function acquireFlow(t, lbl, disabled, mine) {
  const f = S.flow, here = f.id === t.id;
  if (mine && !(f.kind === "success" && here)) return `<p class="note ok">You hold this territory. Another participant can acquire it at the current price; your proceeds are credited for withdrawal.</p>`;
  if (["sign", "pending"].includes(f.kind) && !here) return `<p class="note">A transaction for ${labelFor(f.id)} is still in progress. Wait for it to finish before acquiring another territory.</p>`;
  if (disabled && !(f.kind === "success" && here)) return `<p class="note">${disabled}</p>`;
  if (!S.account) return `<button class="btn btn-primary btn-lg w-full" data-act="connect">Connect wallet to acquire</button>`;
  const stages = ["Wallet connected", "On " + NET.name, "Live price fetched", "Review details", "Confirm in wallet", "Awaiting block confirmation"];
  const idx = here ? ({ prep: f.stage === "network" ? 1 : 2, review: 3, sign: 4, pending: 5 }[f.kind] ?? -1) : -1;
  const busy = ["prep", "sign", "pending"].includes(f.kind);
  const done = f.kind === "success" && here;
  let out = done || mine ? "" : currencyPicker(busy);
  if (f.kind === "review" && here) out += review(f, lbl);
  if (f.kind === "failed" && here) out += `<div class="note err" role="alert"><p class="down" style="font-weight:500">${esc(f.error.title)}</p><p class="muted" style="margin-top:4px">${esc(f.error.detail)}</p>${f.hash ? `<div style="margin-top:8px">${txLink(f.hash)}</div>` : ""}</div>`;
  if (done) out += `<div class="note ok" role="status"><p style="font-weight:500">Confirmed in block ${f.block}</p><p class="muted" style="margin-top:4px">You paid ${f.inToken ? fmtToken(f.paid, S.snap.symbol) : fmtEth(f.paid, 6) + " ETH"}.${f.excess > 0n ? ` The unused ${fmtEth(f.excess, 6)} ETH is in your ETH credit.` : ""}</p><div style="margin-top:8px">${txLink(f.hash)}</div></div>`;
  if (idx > 0) out += `<ol class="prog" style="margin-top:14px">${stages.map((s, i) => `<li class="${i < idx ? "done" : i === idx ? "cur" : ""}"><span class="c">${i === idx && busy ? '<span class="spin"></span>' : ""}</span>${s}</li>`).join("")}</ol>`;
  if (f.kind === "pending" && here) out += `<p class="subtle" style="font-size:12px;margin-top:10px">Submitted ${txLink(f.hash)}. You'll be notified when it confirms.</p>`;
  let btns;
  const approving = f.step === "approve";
  if (f.kind === "review" && here) btns = `<button class="btn btn-ghost btn-lg" data-act="cancelflow">Cancel</button><button class="btn btn-primary btn-lg" style="flex:1" data-act="confirm" ${f.ok ? "" : "disabled"}>${f.needsApproval ? "Approve and acquire" : "Confirm " + (f.inToken ? fmtToken(f.max, S.snap.symbol) : fmtEth(f.max) + " ETH")}</button>`;
  else if (busy && here) btns = `<button class="btn btn-primary btn-lg" style="flex:1" disabled><span class="spin"></span>${f.kind === "sign" ? (approving ? "Approve in wallet" : "Confirm in wallet") : f.kind === "pending" ? (approving ? "Approving on-chain" : "Confirming on-chain") : f.stage === "network" ? "Checking network" : f.stage === "price" ? "Fetching price" : "Simulating"}</button>`;
  else if (done) btns = `<button class="btn btn-primary btn-lg" style="flex:1" disabled>Acquired</button>`;
  else btns = `<button class="btn btn-primary btn-lg" style="flex:1" data-act="acquire" data-id="${t.id}">${f.kind === "failed" && here ? "Try again" : "Acquire territory"}</button>`;
  return out + `<div style="display:flex;gap:8px;margin-top:16px">${btns}</div>`;
}
