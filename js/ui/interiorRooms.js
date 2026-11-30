/* The two rooms below a territory's surface. The control room's screens show real figures from the
   chain; the workshop is decoration. `bot(job, index, x, y, scale)` comes from the main view. */
import { ago, eq, esc, fmtUsd, label, short } from "../lib/format.js";
import { S } from "../state.js";
import { tierOf } from "../data/tiers.js";
import { neighborsOf } from "../data/social.js";

const text = (x, y, value, cls = "in-term", anchor = "start") => `<text x="${x}" y="${y}" text-anchor="${anchor}" class="${cls}">${esc(value)}</text>`;
/* A holographic screen with a title bar and a scan line. */
const screen = (x, y, w, h, title, inner, c) => `<g class="in-screen"><rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#06151E" fill-opacity=".92" stroke="${c}" stroke-width="1.5"/>
  <path d="M${x} ${y + 30}h${w}" stroke="${c}" stroke-opacity=".5"/>${text(x + w / 2, y + 20, title, "in-term in-term-h", "middle")}
  <rect class="in-scanline" x="${x + 2}" y="${y + 32}" width="${w - 4}" height="3" fill="${c}" style="--run:${h - 38}px"/>${inner}</g>`;

function room(c, floorColor) {
  const lines = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<path d="M400 330L${i * 100} 500"/>`).join("") + [372, 396, 428, 470].map(y => `<path d="M0 ${y}h800"/>`).join("");
  return `<rect width="800" height="500" fill="#05090E"/><rect y="352" width="800" height="148" fill="${floorColor}"/>
    <g stroke="${c}" stroke-opacity=".18" fill="none">${lines}<path d="M0 352h800"/></g>`;
}

export function controlRoom(snap, t, c, bot) {
  const s = snap.sectors[t.sectorId], tier = tierOf(t.id);
  const next = t.priceUsd * BigInt(10000 + snap.stepBps) / 10000n;
  const linked = t.owned && t.owner ? neighborsOf(t.id).filter(n => snap.territories[n].owned && eq(snap.territories[n].owner, t.owner)).length : 0;
  const facts = [["Status", t.owned ? "Claimed" : "Unclaimed"], [t.owned ? "Takeover price" : "Claim price", fmtUsd(t.priceUsd)], ["Price after that", fmtUsd(next)],
    ["Times acquired", String(t.count)], ["Held since", t.owned && t.last ? ago(t.last) : "—"], ["Reward weight", String(tier.weight)], ["Linked tiles", String(linked)]];
  const main = facts.map(([k, v], i) => text(262, 128 + i * 27, k, "in-term in-term-k") + text(538, 128 + i * 27, v, "in-term", "end")).join("");

  // This territory and the ones touching it, placed as they sit on the board.
  const col = t.index % 8, row = Math.floor(t.index / 8), shift = r => r % 2 ? .5 : 0;
  const cell = (id, self) => {
    const x = snap.territories[id], dx = (x.index % 8 + shift(Math.floor(x.index / 8))) - (col + shift(row)), dy = Math.floor(x.index / 8) - row;
    const kind = self ? "self" : t.owned && x.owned && t.owner && eq(x.owner, t.owner) ? "linked" : x.owned ? "taken" : "free";
    const cx = 146 + dx * 42, cy = 178 + dy * 38;
    return `<g class="in-hexcell ${kind}"><path d="M${cx} ${cy - 21}l18 10.500v21l-18 10.500-18-10.500v-21z"/>${text(cx, cy + 4, String(x.index + 1).padStart(2, "0"), "in-term in-term-n", "middle")}</g>`;
  };
  const map = neighborsOf(t.id).map(id => cell(id, false)).join("") + cell(t.id, true)
    + [["self", "this one"], ["linked", "same owner"], ["taken", "owned"], ["free", "open"]].map(([k, name], i) => `<g class="in-hexcell ${k}"><circle cx="104" cy="${247 + i * 13}" r="4"/>${text(115, 251 + i * 13, name, "in-term in-term-s")}</g>`).join("");

  const events = S.events.filter(e => e.territoryId === t.id).slice(0, 5);
  const log = events.length
    ? events.map((e, i) => text(590, 126 + i * 31, short(e.buyer)) + text(590, 140 + i * 31, `${e.previousOwner ? "took over" : "claimed"} · ${e.ts ? ago(e.ts) : "block " + e.block}`, "in-term in-term-s")).join("")
    : text(642, 160, snap.source === "preview" ? "No history in" : "No owners yet", "in-term in-term-k", "middle") + (snap.source === "preview" ? text(642, 180, "sample data", "in-term in-term-k", "middle") : "");

  const desk = (x, w) => `<path d="M${x} 416h${w}l14 22h-${w + 28}z" fill="#12202C" stroke="${c}" stroke-opacity=".6"/><path d="M${x + 12} 438v30M${x + w - 12} 438v30" stroke="#31475A" stroke-width="5"/>
    ${Array.from({ length: Math.floor(w / 18) }, (_, i) => `<circle class="in-blink" style="animation-delay:-${(i % 7) * .27}s" cx="${x + 10 + i * 18}" cy="427" r="2.6" fill="${["#6EE7FF", "#C6F432", "#FFC24B"][i % 3]}"/>`).join("")}`;
  return `<svg class="in-svg" viewBox="0 0 800 500" role="group" aria-label="Control room of ${label(s.code, t.index)}">${room(c, "#08121A")}
    <path d="M400 330L232 74M400 330L568 74" stroke="${c}" stroke-opacity=".16" stroke-width="2"/><ellipse class="in-ring" cx="400" cy="372" rx="170" ry="30" fill="none" stroke="${c}" stroke-dasharray="10 12"/>
    ${screen(232, 74, 336, 244, "TERRITORY " + label(s.code, t.index), main, c)}
    ${screen(66, 84, 150, 214, "NEIGHBOURS", map, c)}
    ${screen(580, 84, 140, 214, "OWNER LOG", log, c)}
    ${desk(250, 300)}
    ${bot(t.owned ? "typist" : "sleeper", 0, 268, 466, 1.05)}${bot(t.owned ? "surveyor" : "surveyor", 1, 604, 446, 1.05)}
  </svg>`;
}

export function workshop(snap, t, c, bot, resting) {
  const s = snap.sectors[t.sectorId], live = t.owned;
  const gear = (x, y, r, speed, back) => `<g transform="translate(${x} ${y})"><g class="in-gear" style="animation-duration:${speed}s${back ? ";animation-direction:reverse" : ""}"><circle r="${r}" fill="none" stroke="#2C4254" stroke-width="9" stroke-dasharray="${(r * .39).toFixed(1)} ${(r * .24).toFixed(1)}"/><circle r="${r - 8}" fill="#0E1A25" stroke="${c}" stroke-opacity=".5"/><path d="M-${r - 8} 0h${(r - 8) * 2}M0 -${r - 8}v${(r - 8) * 2}" stroke="${c}" stroke-opacity=".35" stroke-width="3"/></g></g>`;
  // Charging pods along the back wall. A robot rests in each one that isn't out working.
  const pods = Array.from({ length: 5 }, (_, i) => {
    const x = 196 + i * 102, full = i < resting;
    return `<g transform="translate(${x} 244)"><rect x="-30" y="-92" width="60" height="100" rx="28" fill="${c}" fill-opacity="${full ? .13 : .04}" stroke="${c}" stroke-opacity=".75"/><rect x="-38" y="6" width="76" height="14" rx="4" fill="#1D2E3C" stroke="${c}" stroke-opacity=".6"/>
      ${full ? `<g class="in-sleep" style="animation-delay:-${i * .6}s"><rect x="-13" y="-34" width="26" height="30" rx="6" fill="#56707F"/><rect x="-12" y="-54" width="24" height="18" rx="7" fill="#8FA6B5"/><rect x="-9" y="-50" width="18" height="9" rx="4" fill="#0A1117"/></g><rect class="in-charge" style="animation-delay:-${i * .45}s" x="-24" y="11" width="48" height="4" rx="2" fill="#C6F432"/>` : text(0, -34, "empty", "in-term in-term-s", "middle")}</g>`;
  }).join("");
  // Robot parts ride the belt toward the packing crate.
  const part = [`<rect x="-12" y="-18" width="24" height="17" rx="7" fill="#E6EEF3"/><rect x="-9" y="-14" width="18" height="8" rx="4" fill="#0A1117"/>`,
    `<rect x="-13" y="-23" width="26" height="22" rx="6" fill="#C7D4DD"/><rect x="-7" y="-16" width="14" height="8" rx="2" fill="${c}"/>`,
    `<circle cy="-11" r="10" fill="none" stroke="#FFC24B" stroke-width="5" stroke-dasharray="5 3"/>`];
  const belt = `<path d="M120 392h560" stroke="#24384A" stroke-width="22" stroke-linecap="round"/><path class="in-belt" d="M126 392h548" stroke="#4C6A80" stroke-width="3" stroke-dasharray="12 10"/>
    ${Array.from({ length: 6 }, (_, i) => `<g transform="translate(150 382)"><g class="in-part" style="animation-delay:-${i * 1.5}s">${part[i % 3]}</g></g>`).join("")}
    ${[160, 320, 480, 640].map(x => `<path d="M${x} 403v34" stroke="#31475A" stroke-width="7"/>`).join("")}
    <rect x="662" y="352" width="52" height="46" rx="5" fill="#6B4E2E" stroke="#C99A5B"/><path d="M662 375h52M688 352v46" stroke="#C99A5B"/>`;
  const arm = `<path d="M400 262v34" stroke="#50687A" stroke-width="10"/><g transform="translate(400 296)"><g class="in-arm"><path d="M0 0L-34 40L4 66" fill="none" stroke="#C7D4DD" stroke-width="9" stroke-linecap="round" stroke-linejoin="round"/><circle r="8" fill="#8FA6B5"/><g class="in-sparks">${[[0, -13], [11, -7], [-11, -6], [8, 6]].map(([dx, dy], i) => `<path style="animation-delay:-${i * .13}s" d="M4 72l${dx} ${dy}"/>`).join("")}</g></g></g>`;
  const pipes = `<path d="M0 62h150q18 0 18 18v40M800 62H650q-18 0-18 18v40M0 96h96q16 0 16 16v190" fill="none" stroke="#1D3040" stroke-width="12"/><path class="in-flow" d="M0 62h150q18 0 18 18v40M800 62H650q-18 0-18 18v40" fill="none" stroke="${c}" stroke-width="3"/>`;
  return `<svg class="in-svg" viewBox="0 0 800 500" role="group" aria-label="Workshop under ${label(s.code, t.index)}">${room(c, "#0B141C")}
    <g class="${live ? "" : "in-off"}">${pipes}${gear(120, 322, 42, 9, false)}${gear(180, 290, 27, 6, true)}${gear(690, 296, 36, 8, false)}${pods}${arm}${belt}</g>
    ${text(400, 58, live ? "ROBOT WORKSHOP" : "WORKSHOP POWERED DOWN", "in-sign in-sign-room", "middle")}
    ${live ? bot("hammer", 0, 232, 462, 1.08) + bot("welder", 1, 492, 462, 1.08) + bot("drone", 2, 590, 322, .9) : bot("sleeper", 0, 300, 462, 1.1)}
  </svg>`;
}
