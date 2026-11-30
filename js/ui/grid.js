/* Territory grid renderer. */
import { eq, esc, fmtEth, label } from "../lib/format.js";
import { S } from "../state.js";
import { accentOf } from "../data/accents.js";
import { tierOf } from "../data/tiers.js";

/* Your own tiles take their outpost accent. */
export const tint = t => t.outpost && eq(t.owner, S.account) ? `style="background:${accentOf(t.outpost.style)[1]}"` : "";

export function shade(t) { if (eq(t.owner, S.account)) return "me"; if (!t.owned) return "av"; return t.count >= 5 ? "o5" : t.count >= 3 ? "o3" : t.count >= 2 ? "o2" : "o1"; }
export function grid(snap, { sectorIds = null, interactive = true, variant = "full", selected = null } = {}) {
  const secs = sectorIds ? snap.sectors.filter(s => sectorIds.includes(s.id)) : snap.sectors;
  const cls = variant === "hero" ? "sectors mini" : secs.length === 1 ? "sectors one" : "sectors";
  return `<div class="${cls}">${secs.map(s => {
    const tiles = snap.territories.filter(t => t.sectorId === s.id), cols = Math.max(1, Math.ceil(Math.sqrt(s.count))), owned = tiles.filter(t => t.owned).length;
    const head = variant === "hero"
      ? `<div class="sb-h" style="margin-bottom:6px"><span class="mono subtle" style="font-size:10.5px">${s.code}</span><span class="mono faint" style="font-size:10.5px">${owned}/${s.count}</span></div>`
      : `<div class="sb-h"><div style="min-width:0"><span class="c">${s.code}</span><span class="n">${esc(s.name)}</span></div><span class="o tab">${owned}<span class="faint">/${s.count}</span></span></div>`;
    const body = tiles.map(t => {
      const c = "tile " + shade(t) + (t.owned ? " own" : "") + (t.id === selected ? " sel" : "") + " tier-" + tierOf(t.id).key;
      if (!interactive) return `<div class="${c}" data-tid="${t.id}" ${tint(t)}></div>`;
      const st = !t.owned ? "available" : eq(t.owner, S.account) ? "owned by you" : "owned";
      return `<button class="${c}" ${tint(t)} data-tile="${t.id}" data-idx="${t.index}" data-cols="${cols}" tabindex="${(selected !== null ? t.id === selected : t.index === 0) ? 0 : -1}" aria-label="${label(s.code, t.index)}, ${tierOf(t.id).name}, ${st}, ${fmtEth(t.price)} ETH" aria-pressed="${t.id === selected}"></button>`;
    }).join("");
    return `<div style="min-width:0">${head}<div class="tiles ${variant !== "full" ? "sm" : ""}" style="grid-template-columns:repeat(${cols},minmax(0,1fr))" ${interactive ? `role="group" aria-label="${esc(s.name)} territories"` : ""}>${body}</div></div>`;
  }).join("")}</div>`;
}
