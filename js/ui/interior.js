/* Inside a territory: an animated base with a robot crew the owner can redesign. It is decoration
   drawn from chain data (sector, tier, owner, billboard, history, neighbours); the robots don't produce anything.
   Like the confirm dialog it lives outside #root, so page redraws don't restart the scene. */
import { eq, esc, fmtEth, fmtUsd, label, short } from "../lib/format.js";
import { S } from "../state.js";
import { accentOf } from "../data/accents.js";
import { tierOf } from "../data/tiers.js";
import { billboard, neighborsOf } from "../data/social.js";
import { controlRoom, workshop } from "./interiorRooms.js";
import { PARTS, designOf, packStyle, sameDesign, swatchOf, unitName } from "../data/botDesign.js";
import { companion, flyer, kitOf, limb, petName, robot } from "./robots.js";
import { saveOutpost } from "../wallet/transactions.js";

/* One theme per sector, in the contract's order. */
const THEMES = [
  { glow: "#6EE7FF", sky: "#0B1B2A", place: "Compute core", lines: ["Rack temperatures nominal.", "Rerouting fibre trunk.", "Packet loss at zero.", "Indexing shard."] },
  { glow: "#B79CFF", sky: "#171029", place: "Chip foundry", lines: ["Wafer alignment locked.", "Clean room pressure stable.", "Etching next layer.", "Arm calibration within tolerance."] },
  { glow: "#FFC24B", sky: "#231608", place: "Power station", lines: ["Torquing coolant couplings.", "Core output steady.", "Arc flash shielding on.", "Grid sync confirmed."] },
  { glow: "#5AD19A", sky: "#08201A", place: "Bio lab", lines: ["Sample integrity verified.", "Adjusting nutrient flow.", "Sterile cycle engaged.", "Sequencing in progress."] }
];
const SLEEPY = ["Standby. Awaiting an owner.", "Survey only. Nothing is built.", "Blueprints loaded."];

const ROOMS = [["surface", "Surface"], ["control", "Control room"], ["workshop", "Workshop"], ["bay", "Robot bay"]];
const ACTIONS = [["cheer", "Ping crew"], ["drop", "Supply drop"], ["party", "Light show"], ["sunrise", "Sunrise"]];

const sameOwner = (a, b) => a.owned && b.owned && !!a.owner && eq(a.owner, b.owner);
/** How many robots work here: more on better tiers, plus up to two for connected land. */
export function crewSize(snap, t) {
  if (!t.owned) return 0;
  const linked = neighborsOf(t.id).filter(n => sameOwner(t, snap.territories[n])).length;
  return { standard: 3, prime: 4, core: 5 }[tierOf(t.id).key] + Math.min(2, linked);
}

/* ── Drawing ── */
const at = (x, y, inner, s = 1) => `<g transform="translate(${x} ${y}) scale(${s})">${inner}</g>`;
const spark = (x, y) => `<g class="in-sparks">${[[0, -16], [13, -9], [-13, -8], [9, 5], [-8, 7]].map(([dx, dy], i) => `<path style="animation-delay:-${i * .13}s" d="M${x} ${y}l${dx} ${dy}" />`).join("")}</g>`;

/* Each job is a unit plus whatever it works on. */
const rod = (k, d, w = 3) => `<path d="${d}" fill="none" stroke="${k.edge}" stroke-width="${w}" stroke-linecap="round" stroke-linejoin="round"/>`;
const JOBS = {
  welder: k => robot(k, limb(k, "in-weld", rod(k, "M22 -22l7 4") + `<path d="M28 -19l7 5" stroke="#FFB020" stroke-width="2.5"/>`)) + spark(36, -13),
  hammer: k => robot(k, limb(k, "in-hammer", rod(k, "M24 -21v-11") + `<path d="M17 -41h15v9h-15z" fill="${k.dark}" stroke="${k.edge}"/><path d="M20 -36.500h9" stroke="${k.c}" stroke-width="1.6"/>`)) + `<path d="M24 -12h24l3 12h-30z" fill="#223543" stroke="#6B879B"/><path d="M28 -7h17" stroke="${k.c}" stroke-opacity=".7" stroke-dasharray="5 3"/>`,
  carrier: k => `<g class="in-walk"><g class="in-face">${robot(k, rod(k, "M-12 -30l-7-12 5-15M12 -30l7-12-5-15", 3.5) + `<g class="in-crate"><path d="M-17 -75h34v18h-34z" fill="#182733" stroke="${k.edge}"/><path d="M-17 -66h34" stroke="${k.c}" stroke-width="1.5"/><path d="M-11 -75v18M11 -75v18" stroke="${k.edge}" stroke-opacity=".5"/></g>`)}</g></g>`,
  typist: k => robot(k, limb(k, "in-type", "")) + `<path d="M22 0l5-22h24l-3 22" fill="none" stroke="#50687A" stroke-width="2.5"/><path d="M21 -48h30l-2 22h-26z" fill="${k.c}" fill-opacity=".1" stroke="${k.c}"/><g class="in-code" stroke="${k.c}" stroke-width="1.8"><path d="M26 -42h14"/><path d="M26 -37h19"/><path d="M26 -32h10"/></g>`,
  sweeper: k => `<g class="in-sweep">${robot(k, limb(k, "in-brush", rod(k, "M23 -22l8 18") + `<path d="M23 -5h18l-3 7h-14z" fill="${k.dark}" stroke="${k.c}"/>`))}</g>`,
  drone: k => flyer(k),
  sleeper: k => `<g class="in-sleep">${robot({ ...k, c: "#3E5564" })}</g><g class="in-zzz"><circle class="in-standby" cx="19" cy="-56" r="2.6" fill="#FF4D5E"/><text x="26" y="-52">STANDBY</text></g>`,
  surveyor: k => robot(k, limb(k, "in-point", `<path d="M21 -34h23v16h-23z" fill="#0C2740" stroke="${k.c}"/><path d="M25 -29h15M25 -24h9" stroke="${k.c}"/>`))
};
const JOB_NAMES = { welder: "welder", hammer: "fabricator", carrier: "porter", typist: "operator", sweeper: "maintenance", drone: "drone", sleeper: "standby", surveyor: "surveyor" };
/* Where robots stand, in order of arrival. */
const SPOTS = [["welder", 285, 352], ["typist", 548, 336], ["carrier", 330, 428], ["drone", 590, 196], ["hammer", 176, 372], ["sweeper", 545, 418], ["drone", 205, 190]];

/* The sector's machine in the middle. */
function machine(sector, c) {
  const dots = (xs, ys) => ys.flatMap((y, r) => xs.map((x, i) => `<circle class="in-blink" style="animation-delay:-${((r * 3 + i) % 7) * .3}s" cx="${x}" cy="${y}" r="3" fill="${c}"/>`)).join("");
  if (sector === 0) return `<path d="M-72 0v-170l36 -20 36 20V0z" fill="#13222F" stroke="${c}"/><path d="M0 0v-170l36 -20 36 20V0z" fill="#0F1C27" stroke="${c}"/>
    ${[-150, -124, -98, -72, -46].map(y => `<path d="M-62 ${y}h52M10 ${y}h52" stroke="#2F4C60" stroke-width="9"/>`).join("")}${dots([-54, -40, 18, 32], [-150, -124, -98, -72, -46])}
    <path class="in-flow" d="M-72 -20C-150 -10 -150 40 -205 34M72 -20C150 -10 140 44 200 30" fill="none" stroke="${c}" stroke-width="3"/>`;
  if (sector === 1) return `<path d="M-92 0v-34h184V0" fill="#161228" stroke="${c}"/><g transform="translate(0 -52)"><ellipse rx="80" ry="24" fill="#231B3D" stroke="${c}"/><g class="in-wafer"><ellipse rx="60" ry="17" fill="none" stroke="${c}" stroke-dasharray="12 8" stroke-width="3"/></g><rect x="-22" y="-9" width="44" height="18" rx="3" fill="${c}" opacity=".75"/></g>
    <g transform="translate(66 -150)"><circle r="9" fill="#8FA6B5"/><g class="in-arm"><path d="M0 0L-50 -28L-66 34" fill="none" stroke="#C7D4DD" stroke-width="9" stroke-linejoin="round" stroke-linecap="round"/><path class="in-beam" d="M-66 38l-5 42h10z" fill="${c}"/></g></g><path d="M66 -150V-34" stroke="#50687A" stroke-width="8"/>`;
  if (sector === 2) return `<path d="M-76 0l18 -48h116L76 0z" fill="#261A0C" stroke="${c}"/><rect x="-46" y="-168" width="92" height="122" rx="40" fill="#1A1208" stroke="${c}" stroke-width="2"/>
    <circle class="in-core" cy="-108" r="27" fill="${c}"/><circle class="in-core" style="animation-delay:-.9s" cy="-108" r="40" fill="none" stroke="${c}" stroke-width="2"/>
    <path d="M118 0v-120" stroke="#9FB4C2" stroke-width="6"/><g transform="translate(118 -122)"><g class="in-turbine" fill="#E6EEF3"><path d="M-3 0L0 -50 3 0z"/><path d="M-3 0L0 -50 3 0z" transform="rotate(120)"/><path d="M-3 0L0 -50 3 0z" transform="rotate(240)"/><circle r="6"/></g></g>
    <path class="in-flow" d="M-76 -14C-150 -6 -150 42 -205 34" fill="none" stroke="${c}" stroke-width="3"/>`;
  return `<path d="M-90 0a90 98 0 0 1 180 0z" fill="rgba(90,209,154,.09)" stroke="${c}" stroke-width="2"/><path d="M-90 0h180M-45 -2a45 96 0 0 1 90 0" fill="none" stroke="${c}" opacity=".45"/>
    <g class="in-helix">${Array.from({ length: 9 }, (_, i) => `<g transform="translate(0 ${-14 - i * 17})"><g class="in-rung" style="animation-delay:-${i * .22}s"><path d="M-26 0h52" stroke="${c}" stroke-width="2" opacity=".6"/><circle cx="-26" r="5" fill="${c}"/><circle cx="26" r="5" fill="#E6EEF3"/></g></g>`).join("")}</g>`;
}

function scene(snap, t, design) {
  const theme = THEMES[t.sectorId % 4], tier = tierOf(t.id).key, c = theme.glow, b = billboard(t);
  const shown = b && !b.hidden ? b : null, accent = shown ? accentOf(shown.style)[1] : c;
  const stars = Array.from({ length: 36 }, (_, i) => `<circle class="in-star" style="animation-delay:-${(i % 9) * .4}s" cx="${(i * 197 + t.id * 53) % 780 + 10}" cy="${(i * 89 + t.id * 31) % 210 + 14}" r="${i % 5 ? 1.1 : 1.9}"/>`).join("");
  const hex = "M400 236L650 306V404L400 474L150 404V306Z";
  const floor = `<path d="M150 306L400 376L650 306V404L400 474L150 404Z" fill="#0A1118" stroke="${c}" stroke-opacity=".35"/><path d="M400 376v98" stroke="${c}" stroke-opacity=".25"/>
    <path d="M400 236L650 306L400 376L150 306Z" fill="#101C26" stroke="${c}" stroke-width="2"/>
    <g stroke="${c}" stroke-opacity=".16">${[1, 2, 3, 4].map(i => `<path d="M${150 + i * 50} ${306 - i * 14}L${400 + i * 50} ${376 - i * 14}M${150 + i * 50} ${306 + i * 14}L${400 + i * 50} ${236 + i * 14}"/>`).join("")}</g>`;
  // A wider deck gives the robots room to stand in front of the machine.
  const deck = `<ellipse cx="400" cy="372" rx="318" ry="92" fill="#0D1822" stroke="${c}" stroke-opacity=".45"/><ellipse class="in-ring" cx="400" cy="372" rx="266" ry="72" fill="none" stroke="${c}" stroke-opacity=".4" stroke-dasharray="3 12"/>`;
  const prestige = tier === "core"
    ? `<path class="in-beam" d="M372 330L330 0h140l-42 330z" fill="#FFC24B"/><ellipse class="in-ring" cx="400" cy="190" rx="178" ry="40" fill="none" stroke="#FFC24B" stroke-width="2" stroke-dasharray="40 14"/><ellipse class="in-ring r2" cx="400" cy="150" rx="132" ry="28" fill="none" stroke="#FFD97A" stroke-dasharray="6 10"/>`
    : tier === "prime" ? [[190, 320], [610, 320]].map(([x, y]) => `<path d="M${x} ${y}v-84" stroke="#9FB4C2" stroke-width="4"/><circle class="in-blink" cx="${x}" cy="${y - 88}" r="6" fill="#B79CFF"/><circle class="in-ping" cx="${x}" cy="${y - 88}" r="14" fill="none" stroke="#B79CFF"/>`).join("") : "";
  // One crate for each time the territory has changed hands, up to six.
  const crates = Array.from({ length: Math.min(6, t.count) }, (_, i) => { const x = 636 - (i % 3) * 30 + Math.floor(i / 3) * 15, y = 388 - Math.floor(i / 3) * 21; return `<g transform="translate(${x} ${y})"><rect width="27" height="20" rx="3" fill="#243746" stroke="${c}" stroke-opacity=".7"/><path d="M0 10h27" stroke="${c}" stroke-opacity=".5"/></g>`; }).join("");
  const sign = t.owned && shown && (shown.name || shown.message)
    ? `<g><rect x="262" y="22" width="276" height="${shown.message ? 62 : 40}" rx="8" fill="#060C11" fill-opacity=".92" stroke="${accent}"/><text x="400" y="48" text-anchor="middle" class="in-sign" fill="${accent}">${esc(clip(shown.name || shown.message, 26))}</text>${shown.name && shown.message ? `<text x="400" y="70" text-anchor="middle" class="in-sub">${esc(clip(shown.message, 40))}</text>` : ""}</g>`
    : !t.owned ? `<g><rect x="272" y="26" width="256" height="40" rx="8" fill="#060C11" fill-opacity=".9" stroke="#8FB7C7" stroke-dasharray="6 5"/><text x="400" y="51" text-anchor="middle" class="in-sub">AWAITING AN OWNER</text></g>` : "";
  const flag = t.owned ? `<g transform="translate(150 330)"><path d="M0 0v-78" stroke="#C7D4DD" stroke-width="4"/><path class="in-flag" d="M2 -78h52l-12 15 12 15H2z" fill="${accent}"/></g>` : "";
  const cones = t.owned ? "" : [[228, 392], [300, 436], [496, 438], [574, 392]].map(([x, y]) => at(x, y, `<path d="M-11 0L-3 -26h6L11 0z" fill="#F5B544"/><path d="M-7 -10h14" stroke="#FFF3D6" stroke-width="4"/><path d="M-14 1h28" stroke="#F5B544" stroke-width="4"/>`)).join("");
  const crew = t.owned ? SPOTS.slice(0, crewSize(snap, t)) : [["sleeper", 292, 392], ["surveyor", 505, 372]];
  const bot = botMaker(t, accent, design);
  const bots = crew.map(([job, x, y], i) => bot(job, i, x, y, job === "drone" ? 1 : 1.12)).join("");
  const pet = petAt(kitOf(design, accent), 468, 436);
  return `<svg class="in-svg" viewBox="0 0 800 500" role="group" aria-label="Inside the ${theme.place}">
    <defs><linearGradient id="in-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04070B"/><stop offset="1" stop-color="${theme.sky}"/></linearGradient><linearGradient id="in-dawn-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#16305E"/><stop offset=".42" stop-color="#8A4F86"/><stop offset=".68" stop-color="#F29B66"/><stop offset="1" stop-color="#2B1B22"/></linearGradient><radialGradient id="in-halo"><stop offset="0" stop-color="${c}" stop-opacity=".38"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs>
    <rect width="800" height="500" fill="url(#in-sky)"/><rect class="in-dawn" width="800" height="500" fill="url(#in-dawn-sky)"/><g class="in-stars" fill="#CFEFFF">${stars}</g>${faraway(t, c)}<ellipse cx="400" cy="330" rx="390" ry="170" fill="url(#in-halo)"/>
    <g opacity=".5">${floor}</g><path d="${hex}" fill="none" stroke="${c}" stroke-opacity=".1"/>${deck}${prestige}
    <g class="${t.owned ? "in-machine" : "in-holo"}" transform="translate(400 350)">${machine(t.sectorId % 4, c)}</g>
    ${lamps(c)}${flag}${t.owned ? crates : ""}${cones}${sign}${bots}${pet}${nearby(t, c)}
    <g class="in-confetti" aria-hidden="true">${confetti()}</g><g data-fx pointer-events="none"></g>
    <g class="in-say" data-say hidden><rect rx="9" height="32"/><text y="21" text-anchor="middle"></text></g>
  </svg>`;
}
/* Everything far away: ribbons of light, a planet, a city with lit windows, shooting stars and traffic. */
function faraway(t, c) {
  const pick = (i, n) => (t.id * 31 + i * 97 + i * i * 13) % n;
  // Each ribbon is several faint strokes of different widths, which reads as a soft glow without a blur filter.
  const ribbons = [["M-90 120C140 40 250 190 420 110S700 40 890 130", c, ""], ["M-90 180C170 120 300 240 480 160S720 130 890 200", "#7A5CFF", " a2"]]
    .map(([d, tone, extra]) => `<g class="in-aurora${extra}">${[78, 54, 34, 18, 6].map(width => `<path d="${d}" stroke="${tone}" stroke-width="${width}" stroke-opacity=".028"/>`).join("")}</g>`).join("");
  const planet = `<g transform="translate(676 84)"><g class="in-planet"><circle r="38" fill="${c}" opacity=".22"/><circle r="38" fill="none" stroke="${c}" opacity=".65"/><path d="M-34 -14q34 14 68 0M-37 8q37 16 74 0" fill="none" stroke="${c}" opacity=".4"/><ellipse rx="66" ry="15" fill="none" stroke="#E6F7FF" stroke-opacity=".5" transform="rotate(-14)"/></g></g>
    <circle class="in-planet" cx="104" cy="76" r="13" fill="#CFE6F2" opacity=".4"/>`;
  let city = "";
  for (let x = -6, i = 0; x < 806; i++) {
    const width = 24 + pick(i, 27), height = 34 + pick(i + 5, 84), top = 318 - height;
    city += `<rect x="${x}" y="${top}" width="${width}" height="${height}" fill="#0A141D" stroke="${c}" stroke-opacity=".28"/>`;
    for (let row = 0; row < 3 && row * 17 + 14 < height; row++)
      city += `<rect class="in-window" style="animation-delay:-${pick(i + row, 37) / 6}s" x="${x + 5 + pick(i + row, width - 14)}" y="${top + 9 + row * 17}" width="5" height="5" fill="${row % 2 ? "#FFE3A1" : c}"/>`;
    if (i % 4 === 1) city += `<path d="M${x + width / 2} ${top}v-16" stroke="${c}" stroke-opacity=".6"/><circle class="in-blink" cx="${x + width / 2}" cy="${top - 18}" r="2.4" fill="#FF7A70"/>`;
    x += width + 5;
  }
  const falling = [[120, 20, 0], [520, 6, 2.6], [330, 48, 4.9]].map(([x, y, d]) => `<path class="in-shoot" style="animation-delay:-${d}s" d="M${x} ${y}l-46 -17"/>`).join("");
  const ship = (y, scale, speed, delay, back) => `<g transform="translate(0 ${y}) scale(${scale})"><g class="in-ship${back ? " back" : ""}" style="animation-duration:${speed}s;animation-delay:-${delay}s"><path d="M-34 0l18 -9h30l20 9 -20 7h-34z" fill="#1B2A37" stroke="${c}"/><path d="M-4 -9l10 -7h10l-4 7z" fill="#C7D4DD"/><circle class="in-blink" cx="22" cy="0" r="2.6" fill="#C6F432"/><path class="in-thrust" d="M-34 0h-30" stroke="${c}" stroke-width="4" stroke-linecap="round"/></g></g>`;
  return `<g fill="none" stroke-linecap="round">${ribbons}</g>${planet}<g stroke="#E6F7FF" stroke-width="1.6" stroke-linecap="round">${falling}</g><g opacity=".75">${city}</g>${ship(132, 1, 17, 3 + t.id % 9, false)}${ship(206, .6, 25, 12, true)}`;
}
/* Close to the viewer: spotlights sweeping the deck and specks of light drifting up. */
function nearby(t, c) {
  const motes = Array.from({ length: 22 }, (_, i) => `<circle class="in-mote" style="animation-delay:-${(i * .73) % 7}s;animation-duration:${5 + i % 4}s" cx="${(i * 149 + t.id * 17) % 770 + 15}" cy="${330 + (i * 71) % 165}" r="${i % 4 ? 1.5 : 2.6}"/>`).join("");
  return `<g fill="${c}" pointer-events="none">${motes}</g>`;
}
const lamps = c => [[64, 1], [736, -1]].map(([x, side]) => `<g transform="translate(${x} 452) scale(${side} 1)"><g class="in-lamp"><path d="M0 0L150 -330L250 -290Z" fill="${c}" opacity=".07"/></g><rect x="-9" y="-6" width="18" height="14" rx="4" fill="#31475A" stroke="${c}"/></g>`).join("");

function botMaker(t, accent, design) {
  const kit = kitOf(design, accent);
  const make = (job, i, x, y, size = 1.1) => at(x, y, `<g class="in-bot" tabindex="0" role="button" data-bot="${i}" data-x="${x}" data-y="${y}" aria-label="Query unit ${unitName(design, t.id, i)}, ${JOB_NAMES[job]}" style="--d:-${(i * .47).toFixed(2)}s"><rect x="-30" y="-66" width="62" height="70" fill="transparent"/><g class="in-hop">${JOBS[job](kit)}</g></g>`, size);
  return Object.assign(make, { kit });
}
/* The companion rolls to wherever the deck is tapped. */
const petAt = (kit, x, y) => `<g class="in-pet" data-pet-body style="transform:translate(${x}px,${y}px)"><g class="in-petface"><g class="in-bot" tabindex="0" role="button" data-pet aria-label="Query the ${petName[kit.d.pet]}"><rect x="-28" y="-46" width="60" height="50" fill="transparent"/><g class="in-hop">${companion(kit)}</g></g></g></g>`;
const confetti = () => Array.from({ length: 46 }, (_, i) => `<rect class="in-bit" style="animation-delay:-${(i * .37) % 3.4}s;animation-duration:${1.4 + (i % 5) * .3}s" x="${(i * 173) % 790 + 5}" y="-40" width="2" height="${14 + (i % 4) * 9}" fill="${["#C6F432", "#6EE7FF", "#B79CFF", "#FFC24B", "#FF7A70"][i % 5]}"/>`).join("");

/* The robot bay: the design on show, large, on turntables. */
function bay(t, c, bot) {
  const pads = [[200, 352, 82], [420, 366, 96], [626, 352, 82]].map(([x, y, r]) => `<ellipse cx="${x}" cy="${y}" rx="${r}" ry="${r / 4}" fill="#0E1C27" stroke="${c}" stroke-opacity=".7"/><ellipse class="in-ring" cx="${x}" cy="${y}" rx="${r - 14}" ry="${r / 4 - 5}" fill="none" stroke="${c}" stroke-dasharray="4 10"/><path class="in-beam" d="M${x - r + 20} ${y}L${x - 30} 90h60L${x + r - 20} ${y}z" fill="${c}"/>`).join("");
  const grid = [0, 1, 2, 3, 4, 5, 6, 7, 8].map(i => `<path d="M400 300L${i * 100} 460"/>`).join("") + [334, 362, 398, 440].map(y => `<path d="M0 ${y}h800"/>`).join("");
  return `<svg class="in-svg" viewBox="0 60 800 400" role="group" aria-label="Robot bay">
    <rect y="60" width="800" height="400" fill="#05090E"/><g stroke="${c}" stroke-opacity=".16" fill="none">${grid}<path d="M0 318h800"/></g>${pads}
    ${bot("hammer", 0, 188, 352, 2)}${bot("surveyor", 1, 406, 366, 2.5)}${bot("drone", 2, 626, 230, 1.5)}${petAt(bot.kit, 600, 414)}
  </svg>`;
}

/* The room on show. Each has its own speech readout. */
function stage(snap, id, roomKey, design) {
  const t = snap.territories[id], c = THEMES[t.sectorId % 4].glow;
  const b = billboard(t), accent = b && !b.hidden ? accentOf(b.style)[1] : c, bot = botMaker(t, accent, design);
  const svg = roomKey === "surface" ? scene(snap, t, design) : roomKey === "bay" ? bay(t, c, bot)
    : roomKey === "control" ? controlRoom(snap, t, c, bot) : workshop(snap, t, c, bot, t.owned ? Math.max(1, 8 - crewSize(snap, t)) : 0);
  const extra = roomKey === "surface" ? "" : `<g class="in-confetti" aria-hidden="true">${confetti()}</g><g data-fx pointer-events="none"></g><g class="in-say" data-say hidden><rect rx="3" height="30"/><text y="20" text-anchor="middle"></text></g>`;
  return svg.replace(/<\/svg>$/, extra + "</svg>");
}

/* Design controls. Anyone can try designs; only the owner can save one, and saving is a transaction. */
function builder(snap, t, design, note) {
  const saved = designOf(t.outpost?.style), changed = !sameDesign(design, saved);
  const live = snap.source === "live", mine = t.owned && eq(t.owner, S.account), b = billboard(t);
  const accent = b && !b.hidden ? accentOf(b.style)[1] : THEMES[t.sectorId % 4].glow;
  const rows = PARTS.map(([key, name, options]) => `<div class="in-part-row" role="group" aria-label="${name}"><span class="label">${name}</span><div>${options.map((option, i) => {
    const swatch = swatchOf(key, i, accent);
    return `<button data-part="${key}" data-value="${i}" aria-pressed="${design[key] === i}">${swatch ? `<i style="background:${swatch}"></i>` : ""}${option}</button>`;
  }).join("")}</div></div>`).join("");
  const why = !live ? "Sample data: you can try designs, but there's nothing to save to."
    : !t.owned ? "Claim this territory to save a design for its crew."
    : !mine ? "Preview only. Only the owner can save this crew's design."
    : changed ? "Saving is a wallet transaction: you pay network gas only. Everyone will see the new design."
    : "This is the saved design. It resets if someone takes over the territory.";
  return `<div class="in-bay">${rows}<div class="in-save"><p role="status">${esc(note || why)}</p>
    <button class="btn btn-secondary btn-sm" data-in="undo" ${changed ? "" : "disabled"}>Undo changes</button>
    ${live && mine ? `<button class="btn btn-primary btn-sm" data-in="save" ${changed && S.wd.kind === "idle" ? "" : "disabled"}>Save design</button>` : ""}</div></div>`;
}

const clip = (s, n) => { const a = Array.from(s); return a.length > n ? a.slice(0, n - 1).join("") + "…" : s; };

/* ── The window ── */
let open = null;
export const interiorOpen = () => !!open;
export const interiorPath = () => open?.dataset.path ?? null;
export const closeInterior = () => open?.close();

function content(snap, id, roomKey, modes, design, note) {
  const t = snap.territories[id], s = snap.sectors[t.sectorId], tier = tierOf(id), theme = THEMES[t.sectorId % 4];
  const mine = t.owned && eq(t.owner, S.account), crew = crewSize(snap, t);
  const status = !t.owned ? "Unclaimed. The base is only a hologram until someone claims it." : `${crew} robots at work · ${mine ? "your territory" : "owned by " + (t.owner ? esc(short(t.owner)) : "a sample owner")}`;
  const doors = neighborsOf(id).sort((a, b) => a - b).map(n => {
    const x = snap.territories[n], linked = sameOwner(t, x), kind = linked ? "linked" : !x.owned ? "free" : "taken";
    return `<button class="in-door ${kind} ${tierOf(n).key}" data-walk="${n}" aria-label="Walk to ${label(s.code, x.index)}, ${tierOf(n).name}, ${linked ? "same owner" : x.owned ? "owned" : "unclaimed"}">${label(s.code, x.index)}<small>${linked ? "linked" : x.owned ? "owned" : "open"}</small></button>`;
  }).join("");
  const cta = mine ? "Manage this territory" : !t.owned ? "Claim · " + fmtUsd(t.priceUsd) : snap.state && snap.state.now < snap.state.activationTime ? "See details" : "Take over · " + fmtUsd(t.priceUsd);
  const unsaved = !sameDesign(design, designOf(t.outpost?.style));
  return `<header class="in-h"><div><p class="label">${esc(s.name)} · ${theme.place}</p><h2 id="in-title" class="mono">${label(s.code, t.index)} <span class="tier-tag ${tier.key}">${tier.name} ${tier.weight / 100}×</span></h2><p class="in-status">${status}${unsaved ? ' · <b class="in-unsaved">previewing an unsaved design</b>' : ""}</p></div><button class="in-x" data-in="close" aria-label="Leave the territory" autofocus>&times;</button></header>
  <div class="in-bar"><div class="in-rooms" role="group" aria-label="Rooms">${ROOMS.map(([k, name]) => `<button data-room="${k}" aria-pressed="${k === roomKey}">${name}</button>`).join("")}</div>
    <div class="in-acts" role="group" aria-label="Things to do">${ACTIONS.map(([k, name]) => `<button data-do="${k}" ${k === "party" || k === "sunrise" ? `aria-pressed="${modes.has(k)}"` : ""} ${k === "sunrise" && roomKey !== "surface" ? "disabled" : ""}>${name}</button>`).join("")}</div></div>
  <div class="in-stage" style="--in:${theme.glow}">${stage(snap, id, roomKey, design)}<p class="in-tip">${roomKey === "bay" ? "Build your crew below" : roomKey !== "surface" ? "Tap a unit" : "Tap a unit, or tap the floor to move the " + petName[design.pet]}</p></div>
  ${roomKey === "bay" ? builder(snap, t, design, note) : ""}
  <div class="in-foot"><div class="in-doors"><span class="label">Walk next door</span><div>${doors}</div></div>
    <div class="in-buy">${t.price !== undefined ? `<span class="subtle mono">≈ ${fmtEth(t.price, 6)} ETH</span>` : ""}<button class="btn btn-primary" data-in="act">${cta}</button></div></div>
  <p class="in-note">The robots are just for show. They don't mine or earn anything.</p>`;
}

const ROOM_LINES = {
  control: ["All screens are reading straight from the records.", "I file every change of owner.", "Zoom, enhance… yep, that's a hexagon.", "Quiet please, I'm monitoring."],
  workshop: ["One more head on the belt.", "Who ordered all these gears?", "Charging pods are comfy. Don't ask how I know.", "Assembly in progress. Mind your fingers."]
};
const PET_LINES = ["Perimeter sweep clear.", "Tracking your signal.", "Battery nominal. Ready."];

function say(svg, x, y, words) {
  const bubble = svg.querySelector("[data-say]"), text = bubble.querySelector("text"), rect = bubble.querySelector("rect");
  text.textContent = words;
  bubble.removeAttribute("hidden");
  const w = text.getComputedTextLength() + 26;
  rect.setAttribute("width", w); rect.setAttribute("x", -w / 2);
  bubble.setAttribute("transform", `translate(${Math.max(w / 2 + 8, Math.min(792 - w / 2, x))} ${Math.max(96, y)})`);
  clearTimeout(open.hush);
  open.hush = setTimeout(() => bubble.setAttribute("hidden", ""), 3600);
}
const hop = bot => { bot.classList.remove("hello"); void bot.getBoundingClientRect(); bot.classList.add("hello"); };

function speak(bot) {
  const t = S.snap.territories[Number(open.dataset.id)], turn = Number(open.dataset.turn || 0);
  open.dataset.turn = turn + 1;
  if (bot.hasAttribute("data-pet")) {
    const at = open.pet || { x: 468, y: 436 };
    say(bot.closest("svg"), at.x, at.y - 86, PET_LINES[turn % PET_LINES.length]);
  } else {
    const lines = !t.owned ? SLEEPY : ROOM_LINES[open.dataset.room] || THEMES[t.sectorId % 4].lines, i = Number(bot.dataset.bot);
    say(bot.closest("svg"), Number(bot.dataset.x), Number(bot.dataset.y) - 118, `${unitName(open.design, t.id, i)} // ${lines[(i + turn) % lines.length]}`);
  }
  hop(bot);
}

/* Taps on the deck call the dog over. */
function callPet(svg, e) {
  const body = svg.querySelector("[data-pet-body]"); if (!body || open.dataset.room === "bay") return;
  const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(svg.getScreenCTM().inverse());
  if (p.y < 316) return;
  const x = Math.round(Math.max(160, Math.min(640, p.x))), y = Math.round(Math.max(352, Math.min(468, p.y))), from = open.pet?.x ?? 468;
  open.pet = { x, y };
  if (x !== from) body.querySelector(".in-petface").style.transform = `scaleX(${x < from ? -1 : 1})`;
  body.style.transform = `translate(${x}px,${y}px)`;
  svg.insertAdjacentHTML("beforeend", `<circle class="in-tap" cx="${x}" cy="${y}" r="16" fill="none" stroke="#C6F432" stroke-width="2.5" pointer-events="none"/>`);
  setTimeout(() => svg.querySelector(".in-tap")?.remove(), 700);
}

/* Buttons above the scene. All of it is play: nothing here touches the wallet or the chain. */
function perform(kind, button) {
  const svg = open.querySelector(".in-svg"), fx = svg.querySelector("[data-fx]");
  if (kind === "party" || kind === "sunrise") {
    const on = open.classList.toggle(kind);
    button.setAttribute("aria-pressed", on);
    return;
  }
  if (kind === "cheer") {
    const crew = [...svg.querySelectorAll(".in-bot")];
    crew.forEach((bot, i) => setTimeout(() => hop(bot), i * 90));
    fx.innerHTML = Array.from({ length: 26 }, (_, i) => `<path class="in-pop" style="animation-delay:${(i % 9) * .08}s" transform="translate(${130 + (i * 151) % 545} ${250 + (i * 67) % 130})" d="M0 -9l8 4.500v9L0 9l-8-4.500v-9z" fill="none" stroke-width="2" stroke="${["#4DE8FF", "#C6F432", "#A78BFF"][i % 3]}"/>`).join("");
    const first = crew.find(b => b.hasAttribute("data-bot"));
    if (first) say(svg, Number(first.dataset.x), Number(first.dataset.y) - 118, S.snap.territories[Number(open.dataset.id)].owned ? "All units responding." : "Standby units. No response.");
    return;
  }
  if (kind === "drop") {
    if (fx.querySelector(".in-drop")) return; // one delivery at a time
    open.drops = (open.drops || 0) + 1;
    const x = 220 + (open.drops * 137) % 360;
    fx.innerHTML = `<g transform="translate(${x} 0)"><g class="in-drop"><ellipse cy="0" rx="46" ry="14" fill="#C7D4DD"/><ellipse cy="-8" rx="20" ry="11" fill="#0A1117" stroke="#6EE7FF"/><path class="in-beam" d="M-18 10l-22 230h80L18 10z" fill="#6EE7FF"/><circle class="in-blink" cx="-30" cy="2" r="3" fill="#C6F432"/><circle class="in-blink" cx="30" cy="2" r="3" fill="#FF7A70"/></g>
      <g class="in-parcel"><rect x="-19" y="-30" width="38" height="30" rx="4" fill="#6B4E2E" stroke="#FFC24B" stroke-width="2"/><path d="M-19 -15h38M0 -30v30" stroke="#FFC24B" stroke-width="2"/></g></g>`;
    setTimeout(() => { fx.querySelector(".in-drop")?.remove(); }, 3300);
  }
}

/** `path` is the page the view belongs to. `onWalk(id)` keeps the page behind in step;
 *  `onAct(id)` runs after the view closes. */
export function openInterior(id, { path, onWalk, onAct }) {
  const snap = S.snap;
  if (!snap?.territories[id]) return;
  open?.close();
  const el = document.createElement("dialog");
  el.className = "inside"; el.dataset.id = id; el.dataset.path = path;
  el.dataset.room = "surface";
  el.setAttribute("aria-labelledby", "in-title");
  const modes = () => ({ has: k => el.classList.contains(k) });
  const savedDesign = tile => designOf(S.snap.territories[tile].outpost?.style);
  el.design = savedDesign(id);
  const redraw = (next, focus, note) => {
    el.pet = null; clearTimeout(el.hush);
    const top = el.scrollTop;
    el.innerHTML = content(S.snap, next, el.dataset.room, modes(), el.design, note);
    el.scrollTop = top;
    el.querySelector(focus)?.focus({ preventScroll: true });
  };
  async function save() {
    const tile = Number(el.dataset.id), t = S.snap.territories[tile], o = t.outpost || { style: 0, name: "", message: "" }, design = { ...el.design };
    if (S.wd.kind !== "idle") return;
    el.querySelector('[data-in="save"]').disabled = true;
    el.querySelector(".in-save p").textContent = "Confirm in your wallet, then wait for the network…";
    // The billboard's text and accent are sent back unchanged: they share one on-chain record.
    const ok = await saveOutpost(tile, packStyle(o.style, design), o.name, o.message);
    if (ok) delete S.drafts[tile];
    if (open !== el || Number(el.dataset.id) !== tile) return;
    if (ok) el.design = savedDesign(tile);
    redraw(tile, '[data-room="bay"]', ok ? "Design saved on-chain." : "Not saved. Close this window to see why, then try again.");
  }
  el.innerHTML = content(snap, id, "surface", modes(), el.design);
  document.body.appendChild(el);
  el.addEventListener("click", e => {
    if (e.target === el || e.target.closest('[data-in="close"]')) { el.close(); return; }
    const bot = e.target.closest(".in-bot"); if (bot) { speak(bot); return; }
    const part = e.target.closest("button[data-part]");
    if (part) { el.design = { ...el.design, [part.dataset.part]: Number(part.dataset.value) }; redraw(Number(el.dataset.id), `[data-part="${part.dataset.part}"][data-value="${part.dataset.value}"]`); return; }
    if (e.target.closest('[data-in="undo"]')) { el.design = savedDesign(Number(el.dataset.id)); redraw(Number(el.dataset.id), '[data-room="bay"]'); return; }
    if (e.target.closest('[data-in="save"]')) { save(); return; }
    const room = e.target.closest("button[data-room]");
    if (room) { el.dataset.room = room.dataset.room; redraw(Number(el.dataset.id), `[data-room="${room.dataset.room}"]`); return; }
    const act = e.target.closest("[data-do]"); if (act) { perform(act.dataset.do, act); return; }
    const door = e.target.closest("[data-walk]");
    if (door) {
      const next = Number(door.dataset.walk);
      el.dataset.id = next;
      el.design = savedDesign(next);
      onWalk?.(next);
      redraw(next, "[data-walk]");
      return;
    }
    const svg = e.target.closest(".in-svg"); if (svg) { callPet(svg, e); return; }
    if (e.target.closest('[data-in="act"]')) { const now = Number(el.dataset.id); el.close(); onAct?.(now); }
  });
  el.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches(".in-bot")) { e.preventDefault(); speak(e.target); } });
  el.addEventListener("close", () => { clearTimeout(el.hush); el.remove(); if (open === el) open = null; }, { once: true });
  open = el;
  document.querySelector(".tip")?.remove();
  el.showModal();
}
