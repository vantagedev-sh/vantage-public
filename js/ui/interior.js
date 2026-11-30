/* Inside a territory: an animated base with a little robot crew. It is decoration drawn from chain
   data (sector, tier, owner, billboard, history, neighbours); the robots don't produce anything.
   Like the confirm dialog it lives outside #root, so page redraws don't restart the scene. */
import { eq, esc, fmtEth, fmtUsd, label, short } from "../lib/format.js";
import { S } from "../state.js";
import { accentOf } from "../data/accents.js";
import { tierOf } from "../data/tiers.js";
import { billboard, neighborsOf } from "../data/social.js";

/* One theme per sector, in the contract's order. */
const THEMES = [
  { glow: "#6EE7FF", sky: "#0B1B2A", place: "Compute core", lines: ["Plugging in one more cable.", "The racks are running cool.", "Have you tried turning it off and on?", "Sorting bits. The ones go left."] },
  { glow: "#B79CFF", sky: "#171029", place: "Chip foundry", lines: ["Hold still, little wafer.", "Nobody sneeze in the clean room.", "One more layer of circuits.", "My arm is calibrated. Mostly."] },
  { glow: "#FFC24B", sky: "#231608", place: "Power station", lines: ["Tightening the big bolts.", "Reactor looks cosy today.", "Mind the sparks!", "I run on enthusiasm."] },
  { glow: "#5AD19A", sky: "#08201A", place: "Bio lab", lines: ["The samples are doing well.", "Watering the experiment.", "Please wash your grippers.", "Spinning the helix. Wheee."] }
];
const SLEEPY = ["Zzz… wake me when someone claims this.", "Just surveying. Nothing is built yet.", "The blueprints are ready."];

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

function body(color, extra = "") {
  return `<ellipse class="in-shadow" cx="0" cy="2" rx="22" ry="6"/>
  <g class="in-bob"><rect x="-15" y="-9" width="30" height="9" rx="4.5" fill="#1D2833" stroke="#50687A"/><circle cx="-8" cy="-4.5" r="2.6" fill="#7E97A8"/><circle cx="8" cy="-4.5" r="2.6" fill="#7E97A8"/>
  <rect x="-13" y="-32" width="26" height="23" rx="6" fill="#C7D4DD"/><rect x="-7" y="-25" width="14" height="8" rx="2" fill="${color}" opacity=".9"/>
  <g class="in-head"><rect x="-12" y="-51" width="24" height="17" rx="7" fill="#E6EEF3"/><rect x="-9" y="-47" width="18" height="9" rx="4" fill="#0A1117"/><g class="in-eyes" fill="${color}"><circle cx="-4" cy="-42.5" r="2.3"/><circle cx="4" cy="-42.5" r="2.3"/></g><path d="M0 -51v-7" stroke="#9FB4C2" stroke-width="2"/><circle class="in-blink" cx="0" cy="-60" r="2.8" fill="${color}"/></g>${extra}</g>`;
}
const arm = (cls, tool) => `<g class="${cls}"><path d="M11 -27l13 6" stroke="#9FB4C2" stroke-width="4" stroke-linecap="round"/>${tool}</g>`;

/* Each job is a robot plus whatever it works on. */
const JOBS = {
  welder: c => body(c, arm("in-weld", `<path d="M22 -22l11 7" stroke="#F5B544" stroke-width="4"/>`)) + spark(36, -13),
  hammer: c => body(c, arm("in-hammer", `<path d="M24 -21v-13" stroke="#8A6B45" stroke-width="3"/><rect x="18" y="-40" width="14" height="8" rx="2" fill="#8FA6B5"/>`)) + `<rect x="24" y="-12" width="24" height="12" rx="2" fill="#31475A" stroke="#6B879B"/>`,
  carrier: c => `<g class="in-walk"><g class="in-face">${body(c, `<path d="M-12 -24l-9 -12M12 -24l9 -12" stroke="#9FB4C2" stroke-width="4" stroke-linecap="round"/><g class="in-crate"><rect x="-16" y="-82" width="32" height="20" rx="3" fill="#6B4E2E" stroke="#C99A5B"/><path d="M-16 -72h32M0 -82v20" stroke="#C99A5B"/></g>`)}</g></g>`,
  typist: c => body(c, arm("in-type", "")) + `<path d="M20 -2v-22h30v22" fill="none" stroke="#50687A" stroke-width="3"/><rect x="21" y="-47" width="28" height="22" rx="3" fill="#07131B" stroke="${c}"/><g class="in-code" stroke="${c}" stroke-width="2"><path d="M26 -41h14"/><path d="M26 -36h18"/><path d="M26 -31h10"/></g>`,
  sweeper: c => `<g class="in-sweep">${body(c, arm("in-brush", `<path d="M23 -22l8 20" stroke="#8A6B45" stroke-width="3"/><path d="M24 -3h16l-3 6h-14z" fill="#F5B544"/>`))}</g>`,
  drone: c => `<g class="in-fly"><path class="in-beam" d="M-6 6l-26 74h64L6 6z" fill="${c}"/><ellipse cx="0" cy="0" rx="20" ry="11" fill="#C7D4DD"/><rect x="-9" y="-5" width="18" height="8" rx="4" fill="#0A1117"/><circle class="in-blink" cx="0" cy="-1" r="2.6" fill="${c}"/><path d="M-20 -3h-8M20 -3h8" stroke="#9FB4C2" stroke-width="3"/><g class="in-rotor" stroke="#E6EEF3" stroke-width="2.5" stroke-linecap="round"><path d="M-40 -8h24"/></g><g class="in-rotor" stroke="#E6EEF3" stroke-width="2.5" stroke-linecap="round"><path d="M16 -8h24"/></g></g>`,
  sleeper: c => `<g class="in-sleep">${body("#46606F")}</g><g class="in-zzz" fill="#A9CBD8"><text x="16" y="-58">z</text><text x="28" y="-72">z</text><text x="38" y="-90">Z</text></g>`,
  surveyor: c => body(c, arm("in-point", `<rect x="21" y="-34" width="22" height="16" rx="2" fill="#123A57" stroke="#8BE9FF"/><path d="M25 -29h14M25 -24h9" stroke="#8BE9FF"/>`))
};
const JOB_NAMES = { welder: "welder", hammer: "builder", carrier: "porter", typist: "operator", sweeper: "cleaner", drone: "drone", sleeper: "sleeping scout", surveyor: "surveyor" };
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

function scene(snap, t) {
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
  const bots = crew.map(([job, x, y], i) => at(x, y, `<g class="in-bot" tabindex="0" role="button" data-bot="${i}" data-x="${x}" data-y="${y}" aria-label="Say hello to the ${JOB_NAMES[job]} robot" style="--d:-${(i * .47).toFixed(2)}s"><rect x="-30" y="-66" width="62" height="70" fill="transparent"/><g class="in-hop">${JOBS[job](job === "sleeper" ? "#46606F" : accent)}</g></g>`, job === "drone" ? 1 : 1.12)).join("");
  return `<svg class="in-svg" viewBox="0 0 800 500" role="group" aria-label="Inside the ${theme.place}">
    <defs><linearGradient id="in-sky" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#04070B"/><stop offset="1" stop-color="${theme.sky}"/></linearGradient><radialGradient id="in-halo"><stop offset="0" stop-color="${c}" stop-opacity=".38"/><stop offset="1" stop-color="${c}" stop-opacity="0"/></radialGradient></defs>
    <rect width="800" height="500" fill="url(#in-sky)"/><g class="in-stars" fill="#CFEFFF">${stars}</g><ellipse cx="400" cy="330" rx="390" ry="170" fill="url(#in-halo)"/>
    <g opacity=".5">${floor}</g><path d="${hex}" fill="none" stroke="${c}" stroke-opacity=".1"/>${deck}${prestige}
    <g class="${t.owned ? "in-machine" : "in-holo"}" transform="translate(400 350)">${machine(t.sectorId % 4, c)}</g>
    ${flag}${t.owned ? crates : ""}${cones}${sign}${bots}
    <g class="in-say" data-say hidden><rect rx="9" height="32"/><text y="21" text-anchor="middle"></text></g>
  </svg>`;
}
const clip = (s, n) => { const a = Array.from(s); return a.length > n ? a.slice(0, n - 1).join("") + "…" : s; };

/* ── The window ── */
let open = null;
export const interiorOpen = () => !!open;
export const interiorPath = () => open?.dataset.path ?? null;
export const closeInterior = () => open?.close();

function content(snap, id) {
  const t = snap.territories[id], s = snap.sectors[t.sectorId], tier = tierOf(id), theme = THEMES[t.sectorId % 4];
  const mine = t.owned && eq(t.owner, S.account), crew = crewSize(snap, t);
  const status = !t.owned ? "Unclaimed. The base is only a hologram until someone claims it." : `${crew} robots at work · ${mine ? "your territory" : "owned by " + (t.owner ? esc(short(t.owner)) : "a sample owner")}`;
  const doors = neighborsOf(id).sort((a, b) => a - b).map(n => {
    const x = snap.territories[n], linked = sameOwner(t, x), kind = linked ? "linked" : !x.owned ? "free" : "taken";
    return `<button class="in-door ${kind} ${tierOf(n).key}" data-walk="${n}" aria-label="Walk to ${label(s.code, x.index)}, ${tierOf(n).name}, ${linked ? "same owner" : x.owned ? "owned" : "unclaimed"}">${label(s.code, x.index)}<small>${linked ? "linked" : x.owned ? "owned" : "open"}</small></button>`;
  }).join("");
  const cta = mine ? "Manage this territory" : !t.owned ? "Claim · " + fmtUsd(t.priceUsd) : snap.state && snap.state.now < snap.state.activationTime ? "See details" : "Take over · " + fmtUsd(t.priceUsd);
  return `<header class="in-h"><div><p class="label">${esc(s.name)} · ${theme.place}</p><h2 id="in-title" class="mono">${label(s.code, t.index)} <span class="tier-tag ${tier.key}">${tier.name} ${tier.weight / 100}×</span></h2><p class="in-status">${status}</p></div><button class="in-x" data-in="close" aria-label="Leave the territory" autofocus>&times;</button></header>
  <div class="in-stage" style="--in:${theme.glow}">${scene(snap, t)}<p class="in-tip">${t.owned ? "Tap a robot to say hello" : "Tap the robots"}</p></div>
  <div class="in-foot"><div class="in-doors"><span class="label">Walk next door</span><div>${doors}</div></div>
    <div class="in-buy">${t.price !== undefined ? `<span class="subtle mono">≈ ${fmtEth(t.price, 6)} ETH</span>` : ""}<button class="btn btn-primary" data-in="act">${cta}</button></div></div>
  <p class="in-note">The robots are just for show. They don't mine or earn anything.</p>`;
}

function speak(bot) {
  const svg = bot.closest("svg"), bubble = svg.querySelector("[data-say]"), t = S.snap.territories[Number(open.dataset.id)];
  const lines = t.owned ? THEMES[t.sectorId % 4].lines : SLEEPY;
  const turn = Number(open.dataset.turn || 0);
  open.dataset.turn = turn + 1;
  const text = bubble.querySelector("text"), rect = bubble.querySelector("rect");
  text.textContent = lines[(Number(bot.dataset.bot) + turn) % lines.length];
  bubble.removeAttribute("hidden");
  const w = text.getComputedTextLength() + 26, x = Math.max(w / 2 + 8, Math.min(792 - w / 2, Number(bot.dataset.x)));
  rect.setAttribute("width", w); rect.setAttribute("x", -w / 2);
  bubble.setAttribute("transform", `translate(${x} ${Math.max(100, Number(bot.dataset.y) - 118)})`);
  bot.classList.remove("hello"); void bot.getBoundingClientRect(); bot.classList.add("hello");
  clearTimeout(open.hush);
  open.hush = setTimeout(() => bubble.setAttribute("hidden", ""), 3200);
}

/** `path` is the page the view belongs to. `onWalk(id)` keeps the page behind in step;
 *  `onAct(id)` runs after the view closes. */
export function openInterior(id, { path, onWalk, onAct }) {
  const snap = S.snap;
  if (!snap?.territories[id]) return;
  open?.close();
  const el = document.createElement("dialog");
  el.className = "inside"; el.dataset.id = id; el.dataset.path = path;
  el.setAttribute("aria-labelledby", "in-title");
  el.innerHTML = content(snap, id);
  document.body.appendChild(el);
  el.addEventListener("click", e => {
    if (e.target === el || e.target.closest('[data-in="close"]')) { el.close(); return; }
    const bot = e.target.closest("[data-bot]"); if (bot) { speak(bot); return; }
    const door = e.target.closest("[data-walk]");
    if (door) {
      const next = Number(door.dataset.walk);
      el.dataset.id = next;
      onWalk?.(next);
      el.innerHTML = content(S.snap, next);
      el.querySelector(`[data-walk]`)?.focus({ preventScroll: true });
      return;
    }
    if (e.target.closest('[data-in="act"]')) { const now = Number(el.dataset.id); el.close(); onAct?.(now); }
  });
  el.addEventListener("keydown", e => { if ((e.key === "Enter" || e.key === " ") && e.target.matches("[data-bot]")) { e.preventDefault(); speak(e.target); } });
  el.addEventListener("close", () => { clearTimeout(el.hush); el.remove(); if (open === el) open = null; }, { once: true });
  open = el;
  document.querySelector(".tip")?.remove();
  el.showModal();
}
