/* Robot designs. They're cosmetic and share the outpost's on-chain `style` number with the billboard
   accent: style = accent + 5 × design, so numbers saved before designs existed keep their accent and
   get the standard robot. Each part takes three bits of `design`; 0 is always the standard choice. */
import { ACCENTS } from "./accents.js";

/* [key, label, option names]. Order is part of the stored format: add new options and parts at the end. */
export const PARTS = [
  ["frame", "Frame", ["Sentinel", "Heavy", "Scout", "Hex core"]],
  ["finish", "Armour", ["Titanium", "Carbon", "Arctic", "Desert", "Midnight"]],
  ["light", "Lights", ["Match accent", "Cyan", "Lime", "Amber", "Red", "Violet", "White"]],
  ["optic", "Sensor", ["Visor", "Mono lens", "Tri-lens", "Scanner bar"]],
  ["drive", "Drive", ["Biped", "Treads", "Hover", "Crawler"]],
  ["gear", "Module", ["None", "Antenna mast", "Thruster pack", "Sensor pods"]],
  ["pet", "Companion", ["K9 walker", "Rover", "Orb drone"]]
];

/* Plate, shadow and edge colour for each armour finish. */
export const FINISHES = [["#8D9DAA", "#33424E", "#D5E1E9"], ["#38444F", "#151C23", "#738A9B"], ["#D3DEE5", "#6F828F", "#FFFFFF"], ["#9C8663", "#463A29", "#DCC79C"], ["#3A557F", "#18263F", "#88A8DC"]];
const LIGHTS = [null, "#4DE8FF", "#C6F432", "#FFB020", "#FF4D5E", "#A78BFF", "#EAF6FF"];
const FRAME_CODES = ["SN", "HV", "SC", "HX"];

export function designOf(style = 0) {
  let bits = Math.floor(Number(style) / ACCENTS.length);
  const design = {};
  for (const [key, , options] of PARTS) {
    const value = bits % 8;
    design[key] = value < options.length ? value : 0;
    bits = Math.floor(bits / 8);
  }
  return design;
}
export const packStyle = (accent, design) => (Number(accent) % ACCENTS.length) + ACCENTS.length * PARTS.reduce((n, [key], i) => n + (design[key] || 0) * 8 ** i, 0);
export const sameDesign = (a, b) => PARTS.every(([key]) => a[key] === b[key]);
export const lightOf = (design, accent) => LIGHTS[design.light] || accent;
export const swatchOf = (part, i, accent) => part === "finish" ? FINISHES[i][0] : part === "light" ? LIGHTS[i] || accent : null;
/* Each territory's units keep the same designations every visit. */
export const unitName = (design, id, i) => `${FRAME_CODES[design.frame]}-${String((id * 7 + i * 13) % 90 + 10)}`;
