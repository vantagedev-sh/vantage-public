/* The territory cube: four sector faces of 8x8 tiles, built with CSS 3D transforms.
   Rotation lives here, outside the DOM, so it survives the app re-rendering its HTML. */
import { eq, esc, fmtEth, fmtUsd, label } from "../lib/format.js";
import { S } from "../state.js";
import { shade, tint } from "./grid.js";
import { billboard, billboards } from "../data/social.js";
import { tierOf } from "../data/tiers.js";
import { liveAd } from "../data/sponsors.js";

const PERSPECTIVE = 1400, TILT = -16, TURN = -20, SPIN = 12; // degrees, degrees, degrees per second
const cubes = new Map();
const calm = matchMedia("(prefers-reduced-motion: reduce)");

function stateOf(id) {
  if (!cubes.has(id)) cubes.set(id, { yaw: TURN - 12, pitch: -20, goal: null, spin: true, pinned: false, asked: false, selected: null, face: null, hold: 0 });
  return cubes.get(id);
}
const nearest = (angle, from) => angle + Math.round((from - angle) / 360) * 360;
/** Turn a sector's face toward the viewer. */
export function showFace(id, face) {
  const c = stateOf(id);
  c.goal = { yaw: nearest(-face * 90 + TURN, c.yaw), pitch: TILT };
  c.hold = performance.now() + 6000;
}
/* What the button shows. A selection pins the cube in place until it's cleared or Spin is pressed.
   With reduced motion on, it only spins once someone asks for it. */
const spinning = c => c.spin && !c.pinned && (!calm.matches || c.asked);
const spinLabel = on => on ? "Stop spin" : "Spin";
export function toggleSpin(id) {
  const c = stateOf(id), on = !spinning(c);
  c.spin = on; c.goal = null; c.hold = 0;
  if (on) { c.pinned = false; c.asked = true; }
  return on;
}

function tile(s, t, selected, highlight) {
  const b = billboard(t), initial = b?.name ? Array.from(b.name)[0] : "";
  const cls = "tile " + shade(t) + (t.owned ? " own" : "") + (t.id === selected ? " sel" : "") + (b && (b.name || b.message) ? " bb" : "") + (highlight && eq(t.owner, highlight) ? " hl" : "") + " tier-" + tierOf(t.id).key;
  const status = !t.owned ? "available" : eq(t.owner, S.account) ? "owned by you" : "owned";
  const price = t.priceUsd !== undefined ? fmtUsd(t.priceUsd) : fmtEth(t.price) + " ETH";
  const tabbable = selected !== null && Math.floor(selected / s.count) === s.id ? t.id === selected : t.index === 0;
  return `<span class="cell"><button class="hit" data-tile="${t.id}" data-idx="${t.index}" data-cols="8" tabindex="${tabbable ? 0 : -1}" aria-label="${label(s.code, t.index)}, ${tierOf(t.id).name}, ${status}, ${price}" aria-pressed="${t.id === selected}"></button><i class="${cls}" ${tint(t)}>${esc(initial)}</i></span>`;
}

/* Satellites and rising sparks around the cube. Delays follow the clock, so a redraw doesn't restart them. */
function ambient() {
  const now = Date.now() / 1000, delay = (t, shift) => `-${((now + shift) % (t * 2)).toFixed(2)}s`;
  const sats = [["110,231,255", 6, .3, 0], ["198,244,50", 8.5, -.34, 5], ["183,156,255", 11, .46, 9]]
    .map(([c, t, dip, shift]) => `<span class="sat" style="--c:${c};--t:${t}s;--dip:${dip};animation-delay:${delay(t, shift)}"><i></i></span>`).join("");
  const motes = Array.from({ length: 14 }, (_, i) => { const t = 5 + i % 5; return `<span class="mote" style="left:${8 + (i * 37) % 86}%;--t:${t}s;animation-delay:${delay(t / 2, i * 1.7)}"></span>`; }).join("");
  return `<span class="halo"></span><span class="sweep" style="animation-delay:${delay(3.5, 0)}"></span>${sats}${motes}`;
}

const ROTATE = 4000;
/* Each billboard on a face takes the strip in turn, so all get the same time. */
function board(snap, s) {
  const ad = liveAd(snap, s.id);
  if (ad) return `<div class="cf-board ad"><span class="on"><b>AD</b> ${esc(ad.name)}${ad.message ? ` <em>${esc(ad.message)}</em>` : ""}</span></div>`;
  const list = billboards(snap.territories.filter(t => t.sectorId === s.id));
  if (!list.length) return `<div class="cf-board vacant">Your billboard here · claim a ${s.code} tile</div>`;
  const on = Math.floor(Date.now() / ROTATE) % list.length;
  return `<div class="cf-board" data-boards>${list.map((x, i) => `<span class="${i === on ? "on" : ""}" data-board="${x.t.id}"><b>${label(s.code, x.t.index)}</b> ${esc(x.b.name || x.b.message)}${x.b.name && x.b.message ? ` <em>${esc(x.b.message)}</em>` : ""}</span>`).join("")}</div>`;
}
setInterval(() => {
  const turn = Math.floor(Date.now() / ROTATE);
  document.querySelectorAll("[data-boards]").forEach(el => {
    if (el.matches(":hover")) return; // don't swap it while someone is reading or clicking
    [...el.children].forEach((c, i) => c.classList.toggle("on", i === turn % el.children.length));
  });
}, 1000);

/** `face` (a sector id or null) and `selected` (a territory id or null) turn the cube when they change. */
export function cube(snap, { id, selected = null, face = null, filter = "all", highlight = null } = {}) {
  const c = stateOf(id);
  const picked = selected !== null ? snap.territories[selected] : null;
  const moved = selected !== c.selected || face !== c.face;
  if (selected !== c.selected) { c.selected = selected; if (picked) showFace(id, picked.sectorId); }
  if (face !== c.face) { c.face = face; if (face !== null) showFace(id, face); }
  if (moved) c.pinned = selected !== null || face !== null;
  const owned = snap.territories.filter(t => t.owned).length;
  const sides = snap.sectors.slice(0, 4).map(s => {
    const tiles = snap.territories.filter(t => t.sectorId === s.id), n = tiles.filter(t => t.owned).length;
    return `<div class="cube-face side" data-side="${s.id}"><div class="cf-h"><span><b>${s.code}</b> ${esc(s.name)}</span><span>${n}/${s.count}</span></div><div class="cf-grid" role="group" aria-label="${esc(s.name)} territories">${tiles.map(t => tile(s, t, selected, highlight)).join("")}</div>${board(snap, s)}</div>`;
  }).join("");
  const cap = (side, title, value, note) => `<div class="cube-face cap" data-side="${side}" aria-hidden="true"><div class="cap-in"><span>${title}</span><b>${value}</b><span>${note}</span></div></div>`;
  return `<div class="cube-stage show-${highlight ? "highlight" : filter}" data-cube-stage="${id}">
    <div class="holo" aria-hidden="true">${ambient()}<span class="ring r1"></span><span class="ring r2"></span><span class="floor"></span></div>
    <div class="cube-scene"><div class="cube" data-cube="${id}">${sides}${cap("top", "VANTAGE", owned + "/" + snap.territories.length, "territories owned")}${cap("bottom", "OPEN", snap.territories.length - owned, "still available")}</div></div>
    <div class="cube-hint" aria-hidden="true">Drag to rotate · select a tile</div></div>`;
}

export function cubeControls(snap, id) {
  const c = stateOf(id);
  return `<div class="cube-ctl" role="toolbar" aria-label="Cube controls">${snap.sectors.slice(0, 4).map(s => `<button data-act="cubeface" data-cube-id="${id}" data-face="${s.id}" title="Show ${esc(s.name)}">${s.code}</button>`).join("")}<button data-act="cubespin" data-cube-id="${id}" aria-pressed="${spinning(c)}">${spinLabel(spinning(c))}</button></div>`;
}

export const cubeLegend = (mine) => `<ul class="legend cube-legend"><li><i class="k-av"></i>Available</li><li><i class="k-own"></i>Owned</li><li><i class="k-hot"></i>Contested</li>${mine ? '<li><i class="k-me"></i>Yours</li>' : ""}<li><i class="k-prime"></i>Prime 2×</li><li><i class="k-core"></i>Core 3×</li></ul>`;

/* ── Animation and pointer control ── */
function paint(el, c) {
  el.style.transform = `translateZ(calc(var(--s) / -2)) rotateX(${c.pitch}deg) rotateY(${c.yaw}deg)`;
  el.style.setProperty("--yaw", c.yaw + "deg"); // keeps the top and bottom labels upright
  const rad = d => d * Math.PI / 180, edge = el.offsetWidth / 2 / PERSPECTIVE;
  // Faces turned away are hidden here: backface-visibility can't be used once tiles rise in 3D.
  for (const f of el.children) {
    const side = f.dataset.side;
    const facing = side === "top" ? -Math.sin(rad(c.pitch)) : side === "bottom" ? Math.sin(rad(c.pitch)) : Math.cos(rad(c.pitch)) * Math.cos(rad(c.yaw + side * 90));
    const away = facing <= edge;
    if (f.classList.contains("away") !== away) f.classList.toggle("away", away);
  }
}
let frame = null, last = 0, drag = null, swallowClick = false;
function tick(now) {
  const dt = Math.min(64, now - last) / 1000; last = now;
  const els = document.querySelectorAll("[data-cube]");
  for (const el of els) {
    const id = el.dataset.cube, c = stateOf(id), stage = el.closest("[data-cube-stage]");
    if (c.goal) {
      const k = calm.matches ? 1 : 1 - Math.pow(0.002, dt);
      c.yaw += (c.goal.yaw - c.yaw) * k; c.pitch += (c.goal.pitch - c.pitch) * k;
      if (Math.abs(c.goal.yaw - c.yaw) < 0.15 && Math.abs(c.goal.pitch - c.pitch) < 0.15) { c.yaw = c.goal.yaw; c.pitch = c.goal.pitch; c.goal = null; }
    } else if (spinning(c) && now > c.hold && drag?.id !== id && !stage.matches(":hover") && !stage.querySelector(":focus-visible")) {
      c.yaw += SPIN * dt; c.pitch += (-20 - c.pitch) * dt;
    }
    paint(el, c);
  }
  frame = els.length ? requestAnimationFrame(tick) : null;
}
/** Call after rendering: positions any cubes immediately and starts the animation. */
export function mountCubes() {
  document.querySelectorAll("[data-cube]").forEach(el => paint(el, stateOf(el.dataset.cube)));
  if (frame === null && document.querySelector("[data-cube]")) { last = performance.now(); frame = requestAnimationFrame(tick); }
}

document.addEventListener("pointerdown", e => {
  const stage = e.target.closest?.("[data-cube-stage]");
  if (stage && e.button === 0) drag = { id: stage.dataset.cubeStage, x: e.clientX, y: e.clientY, moved: false };
});
window.addEventListener("pointermove", e => {
  if (!drag) return;
  const dx = e.clientX - drag.x, dy = e.clientY - drag.y;
  if (!drag.moved && Math.hypot(dx, dy) < 6) return;
  drag.moved = true; drag.x = e.clientX; drag.y = e.clientY;
  const c = stateOf(drag.id);
  c.goal = null; c.yaw += dx * 0.45; c.pitch = Math.max(-55, Math.min(55, c.pitch - dy * 0.3));
});
function endDrag() {
  if (!drag) return;
  if (drag.moved) { stateOf(drag.id).hold = performance.now() + 4000; swallowClick = true; setTimeout(() => swallowClick = false, 0); }
  drag = null;
}
window.addEventListener("pointerup", endDrag);
window.addEventListener("pointercancel", endDrag);
// A drag that ends over a tile must not select it.
window.addEventListener("click", e => { if (swallowClick && e.target.closest?.("[data-cube-stage]")) { e.stopPropagation(); e.preventDefault(); } }, true);
// Keyboard users: bring the focused tile's face forward.
document.addEventListener("focusin", e => {
  const t = e.target.closest?.(".cube [data-tile]");
  if (t?.matches(":focus-visible")) showFace(t.closest("[data-cube]").dataset.cube, Number(t.closest("[data-side]").dataset.side));
});
