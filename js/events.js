/* Global delegated event handlers (click, keys, hover, resize, routing). */
import { esc, fmtEth, fmtUsd, label, percentText, short } from "./lib/format.js";
import { S } from "./state.js";
import { refresh, refreshAccount } from "./data/sync.js";
import { connect, disconnect, ensureChain } from "./wallet/wallet.js";
import { txError } from "./wallet/errors.js";
import { cancelFlow, confirmAcquire, depositRewards, prepareAcquire, saveOutpost, setPaused, startPresale, startSale, endSale, withdrawLegacy, transferOwnership, withdraw, adData, requestAd, decideAd, sponsorWithdraw, setAdTerms } from "./wallet/transactions.js";
import { toast } from "./ui/toast.js";
import { go, route } from "./router.js";
import { render } from "./render.js";
import { showFace, toggleSpin } from "./ui/cube.js";
import { closeInterior, crewSize, interiorOpen, interiorPath, openInterior } from "./ui/interior.js";
import { closeDialog, confirmDialog, dialogOpen } from "./ui/dialog.js";
import { codeOf, findTerritory, randomOpen } from "./ui/finder.js";
import { billboard } from "./data/social.js";
import { designOf, packStyle } from "./data/botDesign.js";
import { onCalcInput } from "./pages/app/calculator.js";
import { adTotal } from "./pages/app/sponsors.js";
import { tierOf } from "./data/tiers.js";
import { activityCsv } from "./data/admin.js";
import { CONTRACT } from "./config.js";
import { rpc } from "./chain/rpc.js";
import { onScrollNav } from "./ui/effects.js";

function scrollToId(id) {
  const el = document.getElementById(id);
  if (el) { el.scrollIntoView({ behavior: "smooth", block: "start" }); S.navOpen = false; document.querySelector(".mobile-menu")?.classList.remove("open"); }
}
async function askDisconnect() {
  const account = S.account;
  const ok = await confirmDialog({ title: "Disconnect wallet?", confirmText: "Disconnect", danger: true,
    body: `<p class="modal-addr">${esc(short(account, 6))}</p><p>This site will stop using this wallet. Your territories and balances stay on-chain.</p>` });
  // The wallet may have switched accounts while the dialog was open.
  if (ok && S.account === account) disconnect();
}
async function askPause(on) {
  const ok = await confirmDialog(on
    ? { title: "Pause acquisitions?", body: "<p>Nobody will be able to claim or take over territories until you resume. Withdrawals and reward claims keep working.</p>", confirmText: "Pause", danger: true }
    : { title: "Resume acquisitions?", body: "<p>Claims and takeovers will open again.</p>", confirmText: "Resume" });
  if (ok) setPaused(on);
}
function showTerritory(where, id) {
  if (where === "home") { selectOnHome(id, false); return; }
  const { q } = route(); q.set("t", id); q.delete("sector"); go("/app/map?" + q.toString());
}
function downloadActivity() {
  const url = URL.createObjectURL(new Blob([activityCsv(S.events, S.snap.sectors)], { type: "text/csv" }));
  const a = Object.assign(document.createElement("a"), { href: url, download: "vantage-activity.csv" });
  document.body.appendChild(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
async function askTransfer(text) {
  const to = String(text || "").trim(), bad = m => (toast("error", "Check the address", m), false);
  if (!/^0x[0-9a-fA-F]{40}$/.test(to)) return bad("Enter a full wallet address: 0x followed by 40 characters.");
  if (/^0x0{40}$/.test(to)) return bad("The zero address can't own the contract.");
  const low = to.toLowerCase();
  if (low === S.account) return bad("That wallet already owns the contract.");
  if (low === CONTRACT) return bad("That is the game contract itself. Ownership would be lost for good.");
  let isContract = false;
  try { isContract = (await rpc("eth_getCode", [to, "latest"])) !== "0x"; } catch { return bad("Couldn't check that address. Try again."); }
  const account = S.account;
  const ok = await confirmDialog({ title: "Transfer ownership?", danger: true, confirmText: "Transfer", requireText: to.slice(-6),
    body: `<p class="modal-addr">${esc(to)}</p><p>This wallet gets every owner control and you lose them immediately. If the address is wrong, this can't be undone.</p>${isContract ? '<p class="down">This address has contract code. If it can\'t send owner transactions, control is lost.</p>' : ""}` });
  return ok && S.account === account ? transferOwnership(to) : false;
}
/* Booking a banner costs real ETH, so the terms are spelled out before the wallet opens. */
async function askAd(d) {
  const sp = S.snap.sponsors, account = S.account, data = adData(d.adSector, String(d.adDays).trim(), String(d.adName).trim(), String(d.adMsg).trim());
  if (!data) return false;
  const cost = sp.pricePerDay * BigInt(d.adDays.trim());
  const ok = await confirmDialog({ title: "Send this ad for review?", confirmText: "Pay " + fmtEth(cost, 6) + " ETH",
    body: `<p class="modal-addr">${fmtEth(cost, 6)} ETH + network gas</p><p><b>${esc(d.adName.trim())}</b> on ${esc(S.snap.sectors[Number(d.adSector)].name)} for ${esc(d.adDays.trim())} day(s).</p><p>The ETH is held until the team reviews it. Rejected or withdrawn requests are refunded in full. If approved, ${percentText(sp.ownersBps)} goes to territory owners and the rest to the team. An approved ad can be taken down for breaking the rules, with no refund. No visitors, clicks or results are promised.</p>` });
  return ok && S.account === account ? requestAd(data, cost) : false;
}
async function askAdDecision(kind, id) {
  const text = {
    adApprove: ["Approve this ad?", "Approve and split payment", "It starts now, or after the ads already booked for that sector. The payment is split immediately and can't be refunded afterwards. Check it isn't a scam or impersonation.", false],
    adReject: ["Reject this ad?", "Reject and refund", "The sponsor gets all of their payment back as a withdrawable balance.", true],
    adTakeDown: ["Take this ad down?", "Take down", "It stops showing at once. There is no refund: the payment was already split.", true],
    adCancel: ["Withdraw your request?", "Withdraw request", "You'll get the full payment back as a balance to withdraw.", false]
  }[kind];
  if (!text) return false;
  const account = S.account;
  const ok = await confirmDialog({ title: text[0], confirmText: text[1], body: `<p>${text[2]}</p>`, danger: text[3] });
  return ok && S.account === account ? decideAd(kind, id) : false;
}
async function askDeposit(text) {
  const account = S.account;
  const ok = await confirmDialog({ title: "Add ETH to the next drop?", confirmText: "Add " + (String(text || "").trim() || "0") + " ETH",
    body: "<p>This ETH is split between territory owners at the next 02:00 UTC drop, by weight and time held. None of it comes back to you, and it can't be undone. Check that your wallet shows the same amount.</p>" });
  return ok && S.account === account ? depositRewards(String(text || "").trim()) : false;
}
async function askStartSale(hoursText) {
  const account = S.account, h = String(hoursText || "").trim();
  if (!/^\d+(\.\d+)?$/.test(h) || Number(h) < 1 / 60 || Number(h) > 720) return toast("error", "Check the length", "Enter a number of hours between 0.02 and 720."), false;
  const ok = await confirmDialog({ title: "Start a sale?", confirmText: "Start " + h + "-hour sale",
    body: `<p>For ${esc(h)} hours unclaimed territories cost the presale price: Standard $2, Prime $3, Core $4. Takeover prices don't change. You can end the sale early from this page.</p>` });
  return ok && S.account === account ? startSale(h) : false;
}
async function askEndSale() {
  const ok = await confirmDialog({ title: "End the sale now?", confirmText: "End sale", danger: true, body: "<p>Unclaimed territories go back to their everyday price straight away.</p>" });
  if (ok) endSale();
}
/* Starting the presale is permanent and can't be repeated, so it is confirmed first. */
async function askStartPresale() {
  const account = S.account;
  const ok = await confirmDialog({ title: "Start the presale now?", confirmText: "Start presale", danger: true,
    body: "<p>Territories open for claiming at once, up to 5 per wallet. Takeovers open when the presale ends. You can only do this once and it can't be undone.</p>" });
  if (ok && S.account === account) startPresale();
}
/* Going inside a territory. The page behind stays on the same territory, ready for buying. */
function enterOnHome(id) {
  openInterior(id, { path: "/", onWalk: next => selectOnHome(next, false), onAct: next => { selectOnHome(next, false); scrollToId("inspect"); } });
}
function enterOnMap(id) {
  const show = next => { const { q } = route(); q.set("t", next); q.delete("sector"); go("/app/map?" + q.toString()); };
  openInterior(id, { path: "/app/map", onWalk: show, onAct: () => setTimeout(() => document.querySelector('.detail [data-act="acquire"], .sheet [data-act="acquire"]')?.focus(), 60) });
}
/* Selecting on the landing page opens the buying console without leaving the page. */
function selectOnHome(id, fromHero) {
  if (id !== S.homeSel && !["sign", "pending"].includes(S.flow.kind)) { cancelFlow(); S.flow = { kind: "idle" }; }
  S.homeSel = id; render();
  if (fromHero) scrollToId("markets");
  else if (matchMedia("(max-width: 1023px)").matches) scrollToId("inspect");
}
document.addEventListener("click", e => {
  const el = e.target.closest("[data-act],[data-tile],[data-scroll],[data-href],[data-metric],[data-filter],[data-board]");
  if (!el) return;
  if (el.dataset.board) {
    const id = Number(el.dataset.board), home = el.closest("[data-home]");
    if (home) selectOnHome(id, home.dataset.home === "hero"); else go("/app/map?t=" + id);
    return;
  }
  if (el.dataset.scroll) {
    const id = el.dataset.scroll, { path } = route();
    const target = ["product", "markets", "how"].includes(id) ? "/" : "/docs";
    // Documentation sections are opened by address (see render); landing sections by scrolling.
    if (path !== target) { e.preventDefault(); if (target === "/docs") go("/docs?s=" + id); else { go(target); setTimeout(() => scrollToId(id), 60); } } else { e.preventDefault(); scrollToId(id); }
    return;
  }
  if (el.dataset.href) { go(el.dataset.href); return; }
  if (el.dataset.metric) { S.metric = el.dataset.metric; render(); return; }
  if (el.dataset.filter) { S.actFilter = el.dataset.filter; S.actShown = 50; render(); return; }
  if (el.dataset.tile !== undefined) {
    const id = Number(el.dataset.tile);
    const home = el.closest("[data-home]");
    if (home) { selectOnHome(id, home.dataset.home === "hero"); enterOnHome(id); return; }
    const sm = el.closest("[data-sectormap]");
    if (sm) { go("/app/map?sector=" + sm.dataset.sectormap + "&t=" + id); enterOnMap(id); return; }
    const { q } = route(); q.set("t", id); go("/app/map?" + q.toString()); enterOnMap(id); return;
  }
  const a = el.dataset.act;
  if (a === "connect") connect();
  else if (a === "disconnect") askDisconnect();
  else if (a === "switch") ensureChain().then(() => { refreshAccount().then(render); }).catch(err => { const i = txError(err); if (i.kind !== "rejected") toast("error", i.title, i.detail); });
  else if (a === "menu") { S.navOpen = !S.navOpen; document.querySelector(".mobile-menu")?.classList.toggle("open", S.navOpen); }
  else if (a === "opennav") { S.navOpen = true; render(); }
  else if (a === "closenav") { S.navOpen = false; render(); }
  else if (a === "clearsel") { const { q } = route(); q.delete("t"); const s = q.toString(); go("/app/map" + (s ? "?" + s : "")); }
  else if (a === "acquire") prepareAcquire(Number(el.dataset.id));
  else if (a === "confirm") confirmAcquire();
  else if (a === "cancelflow") { cancelFlow(); S.flow = { kind: "idle" }; render(); }
  else if (a === "withdraw") withdraw(el.dataset.kind);
  else if (a === "inside") { const id = Number(el.dataset.id); if (el.dataset.where === "home") enterOnHome(id); else enterOnMap(id); }
  else if (a === "cubeface") {
    const id = el.dataset.cubeId, face = Number(el.dataset.face);
    if (id === "map") { const { q } = route(); q.set("sector", S.snap.sectors[face].slug); go("/app/map?" + q.toString()); }
    showFace(id, face);
  }
  else if (a === "cubespin") { const on = toggleSpin(el.dataset.cubeId); el.textContent = on ? "Stop spin" : "Spin"; el.setAttribute("aria-pressed", on); }
  else if (a === "cubefilter") { S.cubeFilter = el.dataset.value; render(); }
  else if (a === "clearhome") { if (!["sign", "pending"].includes(S.flow.kind)) { cancelFlow(); S.flow = { kind: "idle" }; } S.homeSel = null; render(); }
  else if (a === "mapview") { S.mapView = el.dataset.value; render(); }
  else if (a === "startpresale") askStartPresale();
  else if (a === "legacy") withdrawLegacy(el.dataset.kind);
  else if (a === "endsale") askEndSale();
  else if (a === "pause") askPause(el.dataset.value === "1");
  else if (a === "admintab") { S.adminTab = el.dataset.value; render(); }
  else if (a === "export") downloadActivity();
  else if (a === "ad") askAdDecision(el.dataset.kind, Number(el.dataset.id));
  else if (a === "adwithdraw") sponsorWithdraw();
  else if (a === "copylink") navigator.clipboard?.writeText(location.href).then(() => toast("success", "Profile link copied", "", 2500), () => toast("error", "Couldn't copy", "Copy the address from your browser's address bar."));
  else if (a === "copy") navigator.clipboard?.writeText(el.dataset.text).then(() => toast("success", "Address copied", "", 2500), () => toast("error", "Couldn't copy", "Select the address and copy it yourself."));
  else if (a === "randomtier") {
    const open = S.snap.territories.filter(t => !t.owned && tierOf(t.id).key === el.dataset.tier && t.id !== S.homeSel);
    if (open.length) { selectOnHome(open[Math.floor(Math.random() * open.length)].id, true); }
  }
  else if (a === "random") {
    const where = el.dataset.where, id = randomOpen(where === "home" ? S.homeSel : S.selected);
    if (id === null) toast("info", "Nothing open", "Every territory has an owner.");
    else showTerritory(where, id);
  }
  else if (a === "retry") { S.snapErr = null; S.loading = true; render(); refresh(); }
  else if (a === "more") { S.actShown += 50; render(); }
});
document.addEventListener("submit", async e => {
  const form = e.target.closest("[data-outpost]"); if (!form) return;
  e.preventDefault();
  const d = new FormData(form), id = form.dataset.outpost;
  // The accent shares its on-chain number with the robot design, which this form must not change.
  const style = packStyle(d.get("style"), designOf(S.snap.territories[Number(id)].outpost?.style));
  if (await saveOutpost(Number(id), style, String(d.get("name")).trim(), String(d.get("message")).trim())) { delete S.drafts[id]; render(); }
});
const ADMIN = {
  direct: d => askDeposit(d.calcEth),
  transfer: d => askTransfer(d.newOwner),
  sale: d => askStartSale(d.saleHours),
  sponsor: d => askAd(d),
  adTerms: d => setAdTerms(d.adPrice, d.adShare)
};
document.addEventListener("submit", e => {
  const form = e.target.closest("[data-finder]"); if (!form) return;
  e.preventDefault();
  const id = findTerritory(String(new FormData(form).get("code")));
  if (id === null) toast("info", "Territory not found", "Use a sector code (AIC, SEM, NRG or HLT) and a number from 1 to 64.");
  else showTerritory(form.dataset.finder, id);
});
document.addEventListener("submit", async e => {
  const form = e.target.closest("[data-admin]"); if (!form) return;
  e.preventDefault();
  const d = Object.fromEntries(new FormData(form));
  if (await ADMIN[form.dataset.admin]?.(d)) { for (const k in d) delete S.drafts[k]; render(); }
});
document.addEventListener("input", e => {
  if (e.target.dataset?.calc) onCalcInput(e.target);
  else if (e.target.closest?.("[data-admin]")) S.drafts[e.target.name] = e.target.value;
  if (e.target.name === "adDays") { const out = e.target.form.querySelector("[data-ad-total]"); if (out) out.textContent = adTotal(S.snap.sponsors, e.target.value.trim()); }
});
// Keep unsaved outpost text across the periodic re-render.
document.addEventListener("input", e => {
  const form = e.target.closest?.("[data-outpost]"); if (form) S.drafts[form.dataset.outpost] = Object.fromEntries(new FormData(form));
});
document.addEventListener("change", e => { if (e.target.matches("[data-sectorsel]")) { S.actSector = e.target.value; S.actShown = 50; render(); } });
document.addEventListener("keydown", e => {
  if (dialogOpen() || interiorOpen()) return; // these handle their own keys, including Escape
  if (e.key === "Escape") {
    if (S.navOpen) { S.navOpen = false; render(); return; }
    const { path, q } = route();
    if (path === "/app/map" && q.has("t")) { q.delete("t"); const s = q.toString(); go("/app/map" + (s ? "?" + s : "")); }
    return;
  }
  const t = e.target.closest?.("[data-tile]"); if (!t) return;
  const mv = { ArrowRight: 1, ArrowLeft: -1, ArrowDown: +t.dataset.cols, ArrowUp: -t.dataset.cols }[e.key];
  if (mv === undefined) return;
  e.preventDefault();
  const tiles = [...t.closest(".tiles, .cf-grid").querySelectorAll("[data-tile]")], i = +t.dataset.idx;
  tiles[Math.min(tiles.length - 1, Math.max(0, i + mv))]?.focus();
});
document.addEventListener("mouseover", e => {
  const t = e.target.closest?.("[data-tiphost] [data-tile]"), c = t?.closest("[data-tiphost]");
  document.querySelector(".tip")?.remove();
  if (!t || !c || !S.snap) return;
  const tr = S.snap.territories[+t.dataset.tile], s = S.snap.sectors[tr.sectorId], cr = c.getBoundingClientRect(), r = t.getBoundingClientRect();
  const tip = document.createElement("div"); tip.className = "tip";
  tip.style.left = (r.left - cr.left + r.width / 2) + "px"; tip.style.top = (r.top - cr.top) + "px";
  tip.innerHTML = `<div><span>${label(s.code, tr.index)}</span><span class="faint"> / </span><span class="${tr.owned ? "muted" : "lime"}">${tr.owned ? "Owned" : "Available"}</span><div class="subtle">${tierOf(tr.id).name} · ${tierOf(tr.id).weight / 100}× weight</div><div class="subtle">${tr.priceUsd !== undefined ? fmtUsd(tr.priceUsd) + " · " : ""}${fmtEth(tr.price)} ETH</div>${tipBoard(tr)}<div class="tip-in">${tr.owned ? crewSize(S.snap, tr) + " robots at work" : "Robots asleep"} · click to go inside</div></div>`;
  c.appendChild(tip);
});

function tipBoard(t) {
  const b = billboard(t);
  return b && (b.name || b.message) ? `<div class="tip-bb">${b.name ? `<b>${esc(b.name)}</b>` : ""}${b.message ? `<span>${esc(b.message)}</span>` : ""}</div>` : "";
}
window.addEventListener("scroll", onScrollNav, { passive: true });
let rz; window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (route().path.startsWith("/app")) render(); }, 150); });
window.addEventListener("hashchange", () => {
  closeDialog();
  // Selecting a tile changes the address too; only leaving the page ends the inside view.
  if (interiorOpen() && route().path !== interiorPath()) closeInterior();
  render();
});
