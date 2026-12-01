/* The machines inside a territory, drawn from a design. Each stands with its feet at 0,0 and faces
   right. A `kit` is { d: design, c: light colour, plate, dark, edge }. */
import { FINISHES, lightOf } from "../data/botDesign.js";

export function kitOf(design, accent) {
  const [plate, dark, edge] = FINISHES[design.finish];
  return { d: design, c: lightOf(design, accent), plate, dark, edge };
}
const shadow = w => `<ellipse class="in-shadow" cx="0" cy="2" rx="${w}" ry="5"/>`;

/* ── Drive units: what the torso stands on ── */
const DRIVES = [
  k => [-1, 1].map(s => `<g transform="scale(${s} 1)"><path d="M5 -16L11 -9 7 -2" fill="none" stroke="${k.dark}" stroke-width="5" stroke-linejoin="round"/><path d="M5 -16L11 -9 7 -2" fill="none" stroke="${k.edge}" stroke-width="1" stroke-linejoin="round"/><circle cx="11" cy="-9" r="2.8" fill="${k.plate}" stroke="${k.dark}"/><path d="M2 -3h10l3 5H1z" fill="${k.plate}" stroke="${k.dark}"/></g>`).join(""),
  k => `<path d="M-17 -12h34l5 6-5 8h-34l-5-8z" fill="${k.dark}" stroke="${k.edge}" stroke-width="1"/><path class="in-tread" d="M-17 -1h34" stroke="${k.plate}" stroke-width="2.5" stroke-dasharray="4 3"/>${[-12, -4, 4, 12].map(x => `<circle cx="${x}" cy="-6" r="3.2" fill="${k.plate}" stroke="${k.dark}" stroke-width="1.5"/>`).join("")}<path d="M-6 -15h12v4h-12z" fill="${k.plate}"/>`,
  k => `<path d="M-11 -16h22l-5 6h-12z" fill="${k.plate}" stroke="${k.dark}"/><ellipse class="in-thrusters" cy="-6" rx="15" ry="3.5" fill="none" stroke="${k.c}" stroke-width="2"/><ellipse class="in-thrusters t2" cy="-1" rx="9" ry="2.2" fill="none" stroke="${k.c}" stroke-width="1.5"/><path class="in-beam" d="M-9 -9l-5 11h28l-5-11z" fill="${k.c}"/>`,
  k => [-1, 1].map(s => `<g transform="scale(${s} 1)" fill="none" stroke-linecap="round" stroke-linejoin="round"><path d="M5 -14L17 -19 23 1M3 -12L11 -10 13 2" stroke="${k.dark}" stroke-width="3.6"/><path d="M5 -14L17 -19 23 1M3 -12L11 -10 13 2" stroke="${k.edge}" stroke-width=".9"/><circle cx="17" cy="-19" r="2.2" fill="${k.c}" stroke="none"/></g>`).join("") + `<path d="M-8 -16h16l-3 6h-10z" fill="${k.plate}" stroke="${k.dark}"/>`
];

/* ── Torsos: shoulders at about -34, hips at -14 ── */
const FRAMES = [
  k => `<path d="M-14 -35h28l-4 15-5 5h-10l-5-5z" fill="${k.plate}" stroke="${k.dark}" stroke-width="1.2"/><path d="M-14 -35h28l-2 6h-24z" fill="${k.edge}" opacity=".35"/><path d="M-6 -28h12l-3 8h-6z" fill="${k.dark}"/><path class="in-core-light" d="M-3.500 -26h7l-2 4h-3z" fill="${k.c}"/><path d="M-11 -22l4 4M11 -22l-4 4" stroke="${k.c}" stroke-width="1" opacity=".8"/>`,
  k => `<path d="M-15 -35h30v18l-4 3h-22l-4-3z" fill="${k.plate}" stroke="${k.dark}" stroke-width="1.2"/>${[-1, 1].map(s => `<g transform="scale(${s} 1)"><path d="M11 -40h10l3 7-2 9h-9z" fill="${k.plate}" stroke="${k.dark}"/><path d="M13 -37h7" stroke="${k.edge}"/><circle cx="18" cy="-30" r="1.6" fill="${k.c}"/></g>`).join("")}<rect x="-9" y="-31" width="18" height="11" fill="${k.dark}"/>${[-28, -25, -22].map(y => `<path d="M-6 ${y}h12" stroke="${k.c}" stroke-width="1.2"/>`).join("")}`,
  k => `<path d="M-9 -36h18l-5 11 3 11h-14l3-11z" fill="${k.plate}" stroke="${k.dark}" stroke-width="1.2"/><path d="M0 -34v18" stroke="${k.dark}" stroke-width="3"/>${[-31, -26, -21, -17].map(y => `<path d="M-2.500 ${y}h5" stroke="${k.c}" stroke-width="1.3"/>`).join("")}<path d="M-9 -36h18l-2 4h-14z" fill="${k.edge}" opacity=".4"/>`,
  k => `<path d="M0 -38l14 8v12l-14 8-14-8v-12z" fill="${k.plate}" stroke="${k.dark}" stroke-width="1.2"/><path d="M0 -38l14 8-14 6-14-6z" fill="${k.edge}" opacity=".3"/><path d="M0 -31l7 4v8l-7 4-7-4v-8z" fill="${k.dark}"/><circle class="in-core-light" cy="-23" r="3.6" fill="${k.c}"/><circle cy="-23" r="6" fill="none" stroke="${k.c}" stroke-width=".8" opacity=".7"/>`
];

/* ── Sensor heads ── */
const shell = (k, d) => `<path d="${d}" fill="${k.plate}" stroke="${k.dark}" stroke-width="1.2"/>`;
const HEADS = [
  k => shell(k, "M-10 -51h20l3 6-3 7h-20l-3-7z") + `<path d="M-10 -51h20l1 3h-22z" fill="${k.edge}" opacity=".4"/><rect x="-9" y="-47" width="18" height="5" fill="#05090D"/><rect class="in-visor" x="-8" y="-46" width="6" height="3" fill="${k.c}"/>`,
  k => shell(k, "M-9 -52h18l4 5v7l-4 3h-18l-4-3v-7z") + `<circle cy="-44.500" r="6" fill="#05090D" stroke="${k.edge}" stroke-width=".8"/><circle class="in-eyes" cy="-44.500" r="3" fill="${k.c}"/><circle cx="1.200" cy="-45.700" r=".9" fill="#fff"/><path d="M9 -50h3" stroke="${k.c}" stroke-width="1.5"/>`,
  k => shell(k, "M-12 -49l5-3h14l5 3v10l-4 2h-16l-4-2z") + `<path d="M-9 -49h18v10h-18z" fill="#05090D"/><g class="in-eyes" fill="${k.c}"><circle cx="-4" cy="-45.500" r="2.2"/><circle cx="4" cy="-45.500" r="2.2"/><circle cy="-41.500" r="1.6"/></g>`,
  k => shell(k, "M-13 -48h26l-3 10h-20z") + `<path d="M-13 -48l4-3h18l4 3z" fill="${k.dark}"/><rect x="-11" y="-45.500" width="22" height="3.5" fill="#05090D"/><path class="in-sensor" d="M-10 -43.700h20" stroke="${k.c}" stroke-width="2" stroke-dasharray="3 2"/>`
];

/* ── Add-on modules: the first part goes behind the torso, the second on the head ── */
const GEAR = [
  () => ["", ""],
  k => ["", `<path d="M-7 -51v-12M-7 -63l-5-4M-7 -59h6" stroke="${k.edge}" stroke-width="1.4" fill="none"/><circle class="in-blink" cx="-7" cy="-64" r="2" fill="${k.c}"/>`],
  k => [[-1, 1].map(s => `<g transform="scale(${s} 1)"><path d="M12 -37h8v18l-2 3h-4l-2-3z" fill="${k.dark}" stroke="${k.edge}" stroke-width=".9"/><path class="in-thrust" d="M16 -15v9" stroke="${k.c}" stroke-width="3" stroke-linecap="round"/></g>`).join(""), ""],
  k => ["", [-1, 1].map(s => `<g transform="scale(${s} 1)"><path d="M12 -46h6l3 3-3 4h-6z" fill="${k.dark}" stroke="${k.edge}" stroke-width=".9"/><circle class="in-blink" cx="17" cy="-42.500" r="1.5" fill="${k.c}"/></g>`).join("")]
];

/** A whole unit. `tool` is whatever it holds, and moves with the torso. */
export function robot(k, tool = "") {
  const [back, top] = GEAR[k.d.gear](k), hover = k.d.drive === 2;
  const upper = `${back}${FRAMES[k.d.frame](k)}<rect x="-3" y="-40" width="6" height="5" fill="${k.dark}"/><g class="in-head">${HEADS[k.d.optic](k)}${top}</g>${tool}`;
  return hover ? `${shadow(15)}<g class="in-bob">${DRIVES[2](k)}${upper}</g>` : `${shadow(k.d.drive === 3 ? 26 : 21)}${DRIVES[k.d.drive](k)}<g class="in-bob">${upper}</g>`;
}
/** A jointed arm from the shoulder, ending at 24,-21 where tools are attached. */
export const limb = (k, cls, tool) => `<g class="${cls}"><path d="M11 -27L19 -29 24 -21" fill="none" stroke="${k.dark}" stroke-width="4.5" stroke-linejoin="round" stroke-linecap="round"/><path d="M11 -27L19 -29 24 -21" fill="none" stroke="${k.edge}" stroke-width="1.2" stroke-linejoin="round"/><circle cx="19" cy="-29" r="2.4" fill="${k.plate}" stroke="${k.dark}"/>${tool}</g>`;

export const flyer = k => `<g class="in-fly"><path class="in-beam" d="M-6 6l-26 74h64L6 6z" fill="${k.c}"/>
  <path d="M-20 -3L-34 -10M20 -3L34 -10" stroke="${k.dark}" stroke-width="3.5"/><path d="M-18 -4l8-8h20l8 8-8 11h-20z" fill="${k.plate}" stroke="${k.dark}" stroke-width="1.2"/><path d="M-10 -12h20l5 5h-30z" fill="${k.edge}" opacity=".35"/>
  <path d="M-11 -3h22l-3 6h-16z" fill="#05090D"/><rect class="in-visor" x="-8" y="-1.500" width="6" height="3" fill="${k.c}"/>
  ${[-34, 34].map(x => `<rect x="${x - 3}" y="-13" width="6" height="5" fill="${k.dark}"/><g class="in-rotor" stroke="${k.edge}" stroke-width="2" stroke-linecap="round"><path d="M${x - 13} -14h26"/></g><circle class="in-blink" cx="${x}" cy="-6" r="1.8" fill="${k.c}"/>`).join("")}</g>`;

/* ── Companions ── */
const leg = (d, k) => `<path d="${d}" fill="none" stroke="${k.dark}" stroke-width="3.8" stroke-linecap="round" stroke-linejoin="round"/><path d="${d}" fill="none" stroke="${k.edge}" stroke-width="1" stroke-linejoin="round"/>`;
const PETS = [
  k => `${leg("M-12 -17l-5 8 4 9M-4 -17l-5 8 4 9M7 -17l5 8-3 9M13 -17l6 8-3 9", k)}<path d="M-17 -23h30l4 5-4 6h-28l-4-6z" fill="${k.plate}" stroke="${k.dark}" stroke-width="1.2"/><path d="M-14 -23h26l2 3h-30z" fill="${k.edge}" opacity=".35"/><path d="M-9 -18h15" stroke="${k.c}" stroke-width="1.6"/>
    <path d="M10 -23l4-9h10l6 5-3 6h-12z" fill="${k.plate}" stroke="${k.dark}" stroke-width="1.2"/><path d="M17 -29h11l-2 4h-9z" fill="#05090D"/><rect class="in-visor" x="18" y="-28" width="4" height="2.4" fill="${k.c}"/><path class="in-tail" d="M-17 -21l-10-7" stroke="${k.edge}" stroke-width="2.2" stroke-linecap="round"/>`,
  k => `<path d="M-18 -17h34l5 7h-43z" fill="${k.plate}" stroke="${k.dark}" stroke-width="1.2"/><path d="M-10 -26h18l5 9h-27z" fill="${k.dark}" stroke="${k.edge}" stroke-width=".9"/><rect class="in-visor" x="-5" y="-23" width="6" height="3" fill="${k.c}"/><path class="in-tail" d="M-14 -17l-5-13" stroke="${k.edge}" stroke-width="1.6"/>${[-12, 0, 12].map(x => `<circle cx="${x}" cy="-5" r="5.500" fill="${k.dark}" stroke="${k.edge}" stroke-width="1.4"/><circle cx="${x}" cy="-5" r="1.6" fill="${k.c}"/>`).join("")}`,
  k => `<path class="in-beam" d="M-7 -16l-8 18h30l-8-18z" fill="${k.c}"/><circle cy="-27" r="13" fill="${k.plate}" stroke="${k.dark}" stroke-width="1.4"/><path d="M-13 -27h26" stroke="${k.dark}" stroke-width="2"/><circle cx="4" cy="-31" r="5" fill="#05090D"/><circle class="in-eyes" cx="4" cy="-31" r="2.4" fill="${k.c}"/><ellipse class="in-thrusters" cy="-27" rx="20" ry="5" fill="none" stroke="${k.c}" stroke-width="1.3"/>`
];
export const petName = ["K9 walker", "rover", "orb drone"];
export const companion = k => `${shadow(19)}<g class="in-bob" style="--d:0s">${PETS[k.d.pet](k)}</g>`;

/** A unit parked in a charging bay, powered down. */
export const docked = k => `<path d="M-12 -32h24l-4 20h-16z" fill="${k.dark}" stroke="${k.plate}"/><g transform="translate(0 12)">${HEADS[0]({ ...k, c: "#31475A" })}</g><circle class="in-standby" cy="-22" r="2.2" fill="#FF4D5E"/>`;
/** Spare parts on the assembly line: a sensor head, a torso and an actuator. */
export const spares = k => [`<g transform="translate(0 38) scale(.95)">${HEADS[k.d.optic](k)}</g>`, `<g transform="translate(0 14) scale(.82)">${FRAMES[k.d.frame](k)}</g>`,
  `<path d="M-11 -3l9-12 12 7" fill="none" stroke="${k.plate}" stroke-width="5" stroke-linecap="round" stroke-linejoin="round"/><circle cx="-2" cy="-15" r="3" fill="${k.dark}" stroke="${k.c}"/>`];
