/* Jump to a territory by its code, or pick a random open one. */
import { label } from "../lib/format.js";
import { S } from "../state.js";

export const finder = where => `<form class="finder" data-finder="${where}" role="search">
  <input name="code" autocomplete="off" spellcheck="false" placeholder="Find e.g. SEM-12" aria-label="Territory code">
  <button class="btn btn-secondary btn-sm">Go</button>
  <button class="btn btn-ghost btn-sm" type="button" data-act="random" data-where="${where}">Random open</button></form>`;

/** "sem-12", "SEM 12" or "sem12" -> territory id, or null. */
export function findTerritory(text) {
  const m = /^\s*([a-z]{3})\s*-?\s*(\d{1,2})\s*$/i.exec(text), sn = S.snap;
  if (!m || !sn) return null;
  const s = sn.sectors.find(x => x.code === m[1].toUpperCase()), n = Number(m[2]);
  return s && n >= 1 && n <= s.count ? s.first + n - 1 : null;
}
/** A random unclaimed territory, avoiding the one already selected. */
export function randomOpen(current) {
  const open = S.snap?.territories.filter(t => !t.owned && t.id !== current) || [];
  return open.length ? open[Math.floor(Math.random() * open.length)].id : null;
}
export const codeOf = id => { const t = S.snap.territories[id]; return label(S.snap.sectors[t.sectorId].code, t.index); };
