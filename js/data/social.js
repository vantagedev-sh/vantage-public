/* Billboards, connected land, badges and the sector competition. Everything is derived from chain data. */
import { CONFIG } from "../config.js";
import { PAIR_WEIGHT, tierOf } from "./tiers.js";

/* ── Billboards ──
   Outpost text is public input stored on-chain: anyone can write anything. The site hides the common
   scam shapes, plus any territory ids listed in CONFIG.hiddenOutposts. A filter can be evaded. */
const BLOCKED = [
  /(https?|ftp)\s*:|www\s*\./i,
  /[a-z0-9-]\s*(\.|\(dot\)|\[dot\])\s*(com|net|org|io|xyz|app|gg|me|co|fi|finance|link|site|top|info|live|pro|vip|ly|to|dev|fun|family|money|claims?)(?![a-z0-9])/i,
  /0x[0-9a-f]{8,}/i,
  /(seed|recovery|secret)\s*phrase|private\s*key|air\s*drop|free\s*(mint|claim|tokens?|eth)|(connect|verify|validate|sync)\s*(your\s*)?wallet|double\s*your/i,
  /t\.me\/|discord\.gg|telegram|whatsapp|(^|\s)@[a-z0-9_]{3,}/i
];
/* Strip control and invisible direction characters that can disguise text. */
export const clean = s => String(s).normalize("NFKC").replace(/[\u0000-\u001f\u007f-\u009f\u200b-\u200f\u2028-\u202e\u2060-\u2069\ufeff]/g, "").trim();

/** The text the site may show for a territory: {style, name, message, hidden} or null. */
export function billboard(t) {
  const o = t?.outpost; if (!o) return null;
  const name = clean(o.name), message = clean(o.message);
  const hidden = (CONFIG.hiddenOutposts || []).includes(t.id) || BLOCKED.some(re => re.test(name) || re.test(message) || re.test(name + " " + message));
  return hidden ? { style: o.style, name: "", message: "", hidden: true } : { style: o.style, name, message, hidden: false };
}
export const billboards = territories => territories.map(t => ({ t, b: billboard(t) })).filter(x => x.b && (x.b.name || x.b.message));

/* ── Connected land: the same hex neighbours as the contract's neighborsOf ── */
export function neighborsOf(id) {
  const first = Math.floor(id / 64) * 64, r = Math.floor((id - first) / 8), c = (id - first) % 8, out = [];
  if (c > 0) out.push(id - 1);
  if (c < 7) out.push(id + 1);
  const odd = r % 2 === 1, side = odd ? c < 7 : c > 0;
  if (r > 0) { out.push(id - 8); if (side) out.push(odd ? id - 7 : id - 9); }
  if (r < 7) { out.push(id + 8); if (side) out.push(odd ? id + 9 : id + 7); }
  return out;
}

/** Per wallet: tiles, touching pairs, reward weight, largest connected group, sectors held. */
export function holders(territories) {
  const map = new Map();
  for (const t of territories) {
    if (!t.owned || !t.owner) continue;
    const k = t.owner.toLowerCase();
    if (!map.has(k)) map.set(k, { account: k, ids: [], pairs: 0, largest: 0, sectors: new Set() });
    const h = map.get(k); h.ids.push(t.id); h.sectors.add(t.sectorId);
  }
  for (const h of map.values()) {
    const mine = new Set(h.ids), seen = new Set();
    for (const id of h.ids) h.pairs += neighborsOf(id).filter(n => n > id && mine.has(n)).length;
    for (const start of h.ids) {
      if (seen.has(start)) continue;
      let size = 0; const todo = [start]; seen.add(start);
      while (todo.length) { const id = todo.pop(); size++; for (const n of neighborsOf(id)) if (mine.has(n) && !seen.has(n)) { seen.add(n); todo.push(n); } }
      h.largest = Math.max(h.largest, size);
    }
    h.weight = h.ids.reduce((n, id) => n + tierOf(id).weight, 0) + h.pairs * PAIR_WEIGHT;
  }
  return map;
}

/* ── Sector competition ── */
const WEEK = 7 * 86400;
/** Weeks start Monday 00:00 UTC. (1 January 1970 was a Thursday.) */
export const weekStart = now => Math.floor((now - 4 * 86400) / WEEK) * WEEK + 4 * 86400;

/** Sectors ranked by this week's moves, then by control. A "move" counts each wallet once per
 *  territory per week, so passing one tile back and forth doesn't keep adding points.
 *  Control is the combined reward weight of everything held in the sector. */
export function standings(snap, events, now) {
  const since = weekStart(now), own = holders(snap.territories);
  return snap.sectors.map(s => {
    const tiles = snap.territories.filter(t => t.sectorId === s.id), inSector = holders(tiles);
    const moves = new Set(events.filter(e => e.sectorId === s.id && e.ts !== null && e.ts >= since).map(e => e.buyer.toLowerCase() + ":" + e.territoryId));
    const players = [...inSector.values()].sort((a, b) => b.weight - a.weight || b.ids.length - a.ids.length || a.account.localeCompare(b.account));
    return { s, moves: moves.size, control: players.reduce((n, p) => n + p.weight, 0), claimed: tiles.filter(t => t.owned).length, players, allHolders: own.size };
  }).sort((a, b) => b.moves - a.moves || b.control - a.control || a.s.id - b.s.id);
}
/** Position per sector; sectors level on both numbers share it. */
export const ranks = list => list.map(x => 1 + list.filter(y => y.moves > x.moves || (y.moves === x.moves && y.control > x.control)).length);

/* ── Badges ── */
export const BADGES = [
  ["founder", "Founder", "Claimed a territory during the presale. Stays even if the land is later taken over.", "★"],
  ["billboard", "Broadcaster", "Has a billboard showing on a territory.", "◉"],
  ["neighbor", "Neighbor", "Holds two or more touching territories.", "⬡"],
  ["cluster", "Cluster Builder", "Holds a connected group of five or more.", "⬢"],
  ["explorer", "Four Corners", "Holds land in all four sectors.", "✦"],
  ["challenger", "Challenger", "Has taken over someone else's territory.", "⚑"]
];
export function badgesFor(account, snap, events, isFounder) {
  const k = account.toLowerCase(), h = holders(snap.territories).get(k), has = new Set();
  if (isFounder) has.add("founder");
  if (h) {
    if (h.pairs > 0) has.add("neighbor");
    if (h.largest >= 5) has.add("cluster");
    if (h.sectors.size === 4) has.add("explorer");
    if (billboards(h.ids.map(id => snap.territories[id])).length) has.add("billboard");
  }
  if (events.some(e => e.previousOwner && e.buyer.toLowerCase() === k)) has.add("challenger");
  return BADGES.filter(b => has.has(b[0]));
}
