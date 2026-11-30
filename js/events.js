/* Global delegated event handlers (click, keys, hover, resize, routing). */
import { esc, fmtEth, fmtUsd, label, short } from "./lib/format.js";
import { S } from "./state.js";
import { refresh, refreshAccount } from "./data/sync.js";
import { connect, disconnect, ensureChain } from "./wallet/wallet.js";
import { txError } from "./wallet/errors.js";
import { cancelFlow, checkpoint, confirmAcquire, depositRewards, faucet, prepareAcquire, saveOutpost, setPaused, setTestPrices, withdraw, withdrawBuyback } from "./wallet/transactions.js";
import { toast } from "./ui/toast.js";
import { go, route } from "./router.js";
import { render } from "./render.js";
import { showFace, toggleSpin } from "./ui/cube.js";
import { closeDialog, confirmDialog, dialogOpen } from "./ui/dialog.js";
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
/* Selecting on the landing page opens the buying console without leaving the page. */
function selectOnHome(id, fromHero) {
  if (id !== S.homeSel && !["sign", "pending"].includes(S.flow.kind)) { cancelFlow(); S.flow = { kind: "idle" }; }
  S.homeSel = id; render();
  if (fromHero) scrollToId("markets");
  else if (matchMedia("(max-width: 1023px)").matches) scrollToId("inspect");
}
document.addEventListener("click", e => {
  const el = e.target.closest("[data-act],[data-tile],[data-scroll],[data-href],[data-metric],[data-filter]");
  if (!el) return;
  if (el.dataset.scroll) {
    const id = el.dataset.scroll, { path } = route();
    const target = ["product", "markets", "how"].includes(id) ? "/" : "/docs";
    if (path !== target) { e.preventDefault(); go(target); setTimeout(() => scrollToId(id), 60); } else { e.preventDefault(); scrollToId(id); }
    return;
  }
  if (el.dataset.href) { go(el.dataset.href); return; }
  if (el.dataset.metric) { S.metric = el.dataset.metric; render(); return; }
  if (el.dataset.filter) { S.actFilter = el.dataset.filter; S.actShown = 50; render(); return; }
  if (el.dataset.tile !== undefined) {
    const id = Number(el.dataset.tile);
    const home = el.closest("[data-home]");
    if (home) { selectOnHome(id, home.dataset.home === "hero"); return; }
    const sm = el.closest("[data-sectormap]");
    if (sm) { go("/app/map?sector=" + sm.dataset.sectormap + "&t=" + id); return; }
    const { q } = route(); q.set("t", id); go("/app/map?" + q.toString()); return;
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
  else if (a === "faucet") faucet();
  else if (a === "cubeface") {
    const id = el.dataset.cubeId, face = Number(el.dataset.face);
    if (id === "map") { const { q } = route(); q.set("sector", S.snap.sectors[face].slug); go("/app/map?" + q.toString()); }
    showFace(id, face);
  }
  else if (a === "cubespin") { const on = toggleSpin(el.dataset.cubeId); el.textContent = on ? "Stop spin" : "Spin"; el.setAttribute("aria-pressed", on); }
  else if (a === "cubefilter") { S.cubeFilter = el.dataset.value; render(); }
  else if (a === "clearhome") { if (!["sign", "pending"].includes(S.flow.kind)) { cancelFlow(); S.flow = { kind: "idle" }; } S.homeSel = null; render(); }
  else if (a === "mapview") { S.mapView = el.dataset.value; render(); }
  else if (a === "checkpoint") checkpoint();
  else if (a === "pause") askPause(el.dataset.value === "1");
  else if (a === "currency") { cancelFlow(); S.currency = el.dataset.value; S.flow = { kind: "idle" }; render(); }
  else if (a === "retry") { S.snapErr = null; S.loading = true; render(); refresh(); }
  else if (a === "more") { S.actShown += 50; render(); }
});
document.addEventListener("submit", async e => {
  const form = e.target.closest("[data-outpost]"); if (!form) return;
  e.preventDefault();
  const d = new FormData(form), id = form.dataset.outpost;
  if (await saveOutpost(Number(id), Number(d.get("style")), String(d.get("name")).trim(), String(d.get("message")).trim())) { delete S.drafts[id]; render(); }
});
const ADMIN = {
  deposit: d => depositRewards(d.deposit),
  buyback: d => withdrawBuyback(d.buyback),
  prices: d => setTestPrices(d.ethUsd, d.tokenUsd)
};
document.addEventListener("submit", async e => {
  const form = e.target.closest("[data-admin]"); if (!form) return;
  e.preventDefault();
  const d = Object.fromEntries(new FormData(form));
  if (await ADMIN[form.dataset.admin]?.(d)) { for (const k in d) delete S.drafts[k]; render(); }
});
document.addEventListener("input", e => { if (e.target.closest?.("[data-admin]")) S.drafts[e.target.name] = e.target.value; });
// Keep unsaved outpost text across the periodic re-render.
document.addEventListener("input", e => {
  const form = e.target.closest?.("[data-outpost]"); if (form) S.drafts[form.dataset.outpost] = Object.fromEntries(new FormData(form));
});
document.addEventListener("change", e => { if (e.target.matches("[data-sectorsel]")) { S.actSector = e.target.value; S.actShown = 50; render(); } });
document.addEventListener("keydown", e => {
  if (dialogOpen()) return; // the dialog handles its own keys, including Escape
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
  tip.innerHTML = `<div><span>${label(s.code, tr.index)}</span><span class="faint"> / </span><span class="${tr.owned ? "muted" : "lime"}">${tr.owned ? "Owned" : "Available"}</span><div class="subtle">${tr.priceUsd !== undefined ? fmtUsd(tr.priceUsd) + " · " : ""}${fmtEth(tr.price)} ETH</div></div>`;
  c.appendChild(tip);
});

window.addEventListener("scroll", onScrollNav, { passive: true });
let rz; window.addEventListener("resize", () => { clearTimeout(rz); rz = setTimeout(() => { if (route().path.startsWith("/app")) render(); }, 150); });
window.addEventListener("hashchange", () => { closeDialog(); render(); });
