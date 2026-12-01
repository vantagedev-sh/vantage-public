/* The world around a territory's base, one per sector in the contract's order. Each draws in the
   800 × 500 scene: `far` sits behind the deck (the horizon is at about y 318), `air` drifts in front.
   Layouts vary a little with the territory id. Decoration only. */

const seeded = t => (i, n) => (t.id * 31 + i * 97 + i * i * 13) % n;
const many = (n, draw) => Array.from({ length: n }, (_, i) => draw(i)).join("");

/* Specks that drift upward. `shape` draws one at x,y. */
const drift = (t, count, fill, shape) => `<g fill="${fill}" pointer-events="none">${many(count, i => shape(i, (i * 149 + t.id * 17) % 770 + 15, 330 + (i * 71) % 165,
  `class="in-mote" style="animation-delay:-${(i * .73) % 7}s;animation-duration:${5 + i % 4}s"`))}</g>`;
const ground = (id, top, bottom) => `<defs><linearGradient id="${id}" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="${top}"/><stop offset="1" stop-color="${bottom}"/></linearGradient></defs><rect y="318" width="800" height="182" fill="url(#${id})"/>`;

/* ── AI & Computing: a neon data city under falling streams of data ── */
function dataCity(t, c) {
  const pick = seeded(t);
  // Each ribbon is several faint strokes of different widths, which reads as a soft glow without a blur filter.
  const ribbons = [["M-90 120C140 40 250 190 420 110S700 40 890 130", c, ""], ["M-90 180C170 120 300 240 480 160S720 130 890 200", "#7A5CFF", " a2"]]
    .map(([d, tone, extra]) => `<g class="in-aurora${extra}">${[78, 54, 34, 18, 6].map(width => `<path d="${d}" stroke="${tone}" stroke-width="${width}" stroke-opacity=".028"/>`).join("")}</g>`).join("");
  const rain = many(18, i => `<path class="env-rain" style="animation-delay:-${pick(i, 40) / 9}s;animation-duration:${2.2 + pick(i + 3, 5) * .35}s" d="M${14 + i * 45 + pick(i, 19)} -90v${34 + pick(i + 1, 44)}"/>`);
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
  const grid = many(17, i => `<path d="M400 296L${i * 100 - 400} 500"/>`) + [326, 340, 360, 388, 426, 478].map(y => `<path d="M0 ${y}h800"/>`).join("");
  return {
    far: `<g fill="none" stroke-linecap="round">${ribbons}</g><g stroke="${c}" stroke-width="1.6" stroke-dasharray="3 5" opacity=".5">${rain}</g>${planet}<g stroke="#E6F7FF" stroke-width="1.6" stroke-linecap="round">${falling}</g><g opacity=".75">${city}</g>
      ${ground("env-g0", "#08131D", "#03080D")}<g stroke="${c}" stroke-opacity=".22" fill="none">${grid}<path d="M0 318h800" stroke-opacity=".8"/></g>${ship(132, 1, 17, 3 + t.id % 9, false)}${ship(206, .6, 25, 12, true)}`,
    air: drift(t, 22, c, (i, x, y, a) => `<circle ${a} cx="${x}" cy="${y}" r="${i % 4 ? 1.5 : 2.6}"/>`)
  };
}

/* ── Semiconductors: a clean-room hall with a giant wafer, fab towers and an overhead transport rail ── */
function cleanRoom(t, c) {
  const pick = seeded(t);
  const panels = many(9, i => `<rect x="${i * 90 - 5}" y="44" width="82" height="232" fill="${c}" fill-opacity="${.028 + (i % 2) * .022}" stroke="${c}" stroke-opacity=".2"/>`);
  const strips = [90, 290, 490, 690].map((x, i) => `<path d="M${x - 62} 12h124l-14 12h-96z" fill="#EDE6FF" class="env-strip" style="animation-delay:-${i * .9}s"/><path d="M${x - 48} 24L${x - 100} 190h200L${x + 48} 24z" fill="#D9CCFF" opacity=".035"/>`).join("");
  // The wafer on the back wall: a disc of dies, some of them lit as they're tested.
  let dies = "";
  for (let row = -5; row <= 5; row++) for (let col = -5; col <= 5; col++) if (row * row + col * col <= 27)
    dies += `<rect x="${col * 13 - 5.500}" y="${row * 13 - 5.500}" width="11" height="11" fill="${c}" fill-opacity=".14" stroke="${c}" stroke-opacity=".45"/>${pick(row * 7 + col + 60, 6) === 0 ? `<rect class="in-window" style="animation-delay:-${pick(row + col + 20, 30) / 5}s" x="${col * 13 - 4}" y="${row * 13 - 4}" width="8" height="8" fill="#EDE6FF"/>` : ""}`;
  const wafer = `<g transform="translate(652 150)"><circle r="84" fill="#120F22" stroke="${c}" stroke-width="2"/>${dies}<circle class="in-ring" r="94" fill="none" stroke="${c}" stroke-opacity=".6" stroke-dasharray="26 10"/><path class="env-probe" d="M-84 0h168" stroke="#fff" stroke-width="2" opacity=".5"/></g>`;
  const chip = (x, w, h) => `<g><rect x="${x}" y="${318 - h}" width="${w}" height="${h}" fill="#151128" stroke="${c}" stroke-opacity=".6"/>${many(Math.floor((h - 8) / 12), i => `<path d="M${x - 8} ${318 - h + 9 + i * 12}h8M${x + w} ${318 - h + 9 + i * 12}h8" stroke="#BFB2E8" stroke-width="3"/>`)}<rect x="${x + 7}" y="${326 - h}" width="${w - 14}" height="${w - 14}" fill="none" stroke="${c}" stroke-opacity=".8"/><circle class="in-blink" cx="${x + w / 2}" cy="${319 - h + w / 2}" r="3.4" fill="#EDE6FF"/></g>`;
  const towers = [[22, 56, 92], [96, 40, 62], [160, 66, 118], [248, 44, 74], [520, 48, 66], [736, 46, 104]].map(([x, w, h], i) => chip(x, w, h + pick(i, 22))).join("");
  const carrier = (speed, delay, back) => `<g transform="translate(0 92)"><g class="in-ship${back ? " back" : ""}" style="animation-duration:${speed}s;animation-delay:-${delay}s"><path d="M-16 -13h32v9h-32z" fill="#3B3358" stroke="${c}"/><path d="M-6 -4v13M6 -4v13" stroke="#BFB2E8" stroke-width="2"/><path d="M-19 9h38v24h-38z" fill="#1C1733" stroke="${c}"/><path d="M-13 16h26M-13 22h26" stroke="#EDE6FF" stroke-opacity=".8"/><circle class="in-blink" cx="12" cy="-9" r="2" fill="#C6F432"/></g></g>`;
  const traces = [["M0 340H120L158 362H250", 0], ["M0 398H86L140 452H300", .4], ["M800 336H690L644 366H560", .8], ["M800 412H712L650 466H500", 1.2], ["M60 500L130 430", .2], ["M742 500L676 436", .9], ["M300 500L352 470H452L508 500", .6]];
  return {
    far: `${panels}${strips}${wafer}<path d="M0 82h800M0 90h800" stroke="#6C5FA0" stroke-width="3"/>${towers}${ground("env-g1", "#151030", "#07050F")}<path d="M0 318h800" stroke="${c}"/>
      <g fill="none">${traces.map(([d]) => `<path d="${d}" stroke="${c}" stroke-opacity=".28" stroke-width="5"/>`).join("")}${traces.map(([d, delay]) => `<path class="in-flow" style="animation-delay:-${delay}s" d="${d}" stroke="#EDE6FF" stroke-width="1.8"/>`).join("")}</g>
      ${[[120, 340], [250, 362], [300, 452], [560, 366], [500, 466], [86, 398], [712, 412]].map(([x, y], i) => `<circle cx="${x}" cy="${y}" r="6" fill="#151030" stroke="${c}" stroke-width="2"/><circle class="in-blink" style="animation-delay:-${i * .21}s" cx="${x}" cy="${y}" r="2.4" fill="#EDE6FF"/>`).join("")}
      ${carrier(14, 2 + t.id % 7, false)}${carrier(21, 11, true)}`,
    // Clean-room air carries tiny square specks of light.
    air: drift(t, 22, "#E4DBFF", (i, x, y, a) => `<rect ${a} x="${x}" y="${y}" width="${i % 4 ? 2.4 : 3.8}" height="${i % 4 ? 2.4 : 3.8}"/>`)
  };
}

/* ── Energy: a desert power field at dusk with turbines, solar rows, power lines and arcing coils ── */
function powerField(t, c) {
  const pick = seeded(t);
  const sky = `<defs><linearGradient id="env-dusk" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#FF8A3D" stop-opacity="0"/><stop offset=".62" stop-color="#E0662B" stop-opacity=".28"/><stop offset="1" stop-color="#FFB45C" stop-opacity=".55"/></linearGradient></defs><rect y="70" width="800" height="248" fill="url(#env-dusk)"/>`;
  const sun = `<g transform="translate(${604 + pick(1, 60)} 236)"><circle class="env-sun" r="88" fill="#FFB13D" opacity=".16"/><circle r="62" fill="#FFC45A"/>${[6, 19, 31, 42, 52].map((y, i) => `<rect x="-66" y="${y}" width="132" height="${2.5 + i}" fill="#B4532A"/>`).join("")}</g>`;
  const mountains = `<path d="M0 318V262l66 -44 52 40 74 -66 88 76 70 -38 92 54 84 -62 78 52 96 -48 100 60v32z" fill="#4A2414"/><path d="M0 318v-30l108 -30 96 34 132 -42 118 46 150 -34 104 30 92 -16v42z" fill="#2B150C"/>`;
  const turbine = (x, y, s, speed) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-3 0L-1.500 -112h3L3 0z" fill="#E9D8C4"/><g transform="translate(0 -112)"><g class="in-turbine" style="animation-duration:${speed}s" fill="#FFF1DC">${[0, 120, 240].map(a => `<path d="M-2.500 -4L0 -58 3.500 -4z" transform="rotate(${a})"/>`).join("")}<circle r="4.500" fill="#FFC24B"/></g></g></g>`;
  const pylon = x => `<g transform="translate(${x} 318)" stroke="#C58A55" stroke-width="1.6" fill="none"><path d="M-17 0L-5 -104h10L17 0M-14 -26L12 -52M14 -26L-12 -52M-11 -52L9 -78M11 -52L-9 -78M-27 -90h54M-21 -104h42"/></g>`;
  const wire = y => `M-20 ${y + 16}Q40 ${y + 40} 96 ${y}Q180 ${y + 44} 268 ${y}Q330 ${y + 34} 400 ${y + 14}`;
  const lines = [216, 230].map((y, i) => `<path d="${wire(y)}" fill="none" stroke="#C58A55" stroke-opacity=".75"/><path class="env-pulse" style="animation-delay:-${i * 1.3}s" d="${wire(y)}" fill="none" stroke="#FFF1B8" stroke-width="3" stroke-linecap="round"/>`).join("");
  const panel = (x, y, s) => `<g transform="translate(${x} ${y}) scale(${s})"><path d="M-28 0h50l12 -22h-50z" fill="#12263C" stroke="#8FD0FF"/><path d="M-22 -11h50M-12 0l12 -22M6 0l12 -22" stroke="#8FD0FF" stroke-opacity=".55"/><path class="env-glint" d="M-24 -2l12 -20" stroke="#fff" stroke-width="3"/><path d="M-4 0v10" stroke="#7A5233" stroke-width="3"/></g>`;
  const panels = [[44, 346, .9], [108, 348, .9], [172, 350, .9], [628, 350, .9], [692, 348, .9], [756, 346, .9], [26, 396, 1.15], [772, 398, 1.15]].map(a => panel(...a)).join("");
  const coil = (x, flip) => `<g transform="translate(${x} 318) scale(${flip} 1)"><path d="M-9 0v-54h18V0" fill="#2A1A0E" stroke="${c}"/>${[-10, -20, -30, -40].map(y => `<ellipse cy="${y}" rx="13" ry="3.5" fill="none" stroke="${c}"/>`).join("")}<circle cy="-62" r="8" fill="#FFE3A1"/></g>`;
  const arc = `<g fill="none" stroke="#FFF6D0" stroke-width="2.2" stroke-linejoin="round"><path class="env-arc" d="M520 256l16 -14 8 12 18 -20 9 15 17 -9"/><path class="env-arc b" d="M520 256l14 9 14 -17 12 13 15 -24 13 12"/></g>`;
  const dunes = `<g fill="none" stroke="#E09A55" stroke-opacity=".2" stroke-width="2"><path d="M0 346q120 -18 250 4t260 -4 290 6"/><path d="M0 396q150 -24 300 2t270 -6 230 8"/><path d="M0 458q170 -22 330 6t290 -10 180 12"/></g>`;
  return {
    far: `${sky}${sun}${mountains}${turbine(52 + pick(2, 20), 300, 1, 3.4)}${turbine(214 + pick(3, 24), 306, .72, 2.7)}${turbine(748, 308, .82, 3.9)}${lines}${pylon(96)}${pylon(268)}
      ${ground("env-g2", "#3A1E0E", "#120904")}<path d="M0 318h800" stroke="#FFB45C" stroke-opacity=".8"/>${dunes}${coil(512, 1)}${coil(578, -1)}${arc}${panels}`,
    // Embers rising off the hot ground.
    air: drift(t, 22, "#FFB45C", (i, x, y, a) => `<ellipse ${a} cx="${x}" cy="${y}" rx="${i % 4 ? 1.3 : 2}" ry="${i % 4 ? 3 : 4.5}"/>`)
  };
}

/* ── Healthcare: a bio-dome with glowing giant flora, a pool and drifting spores ── */
function bioDome(t, c) {
  const pick = seeded(t);
  const ribs = [380, 290, 200, 105].map(r => `<path d="M${400 - r} 318C${400 - r} -22 ${400 + r} -22 ${400 + r} 318"/>`).join("") + [100, 176, 250].map(y => `<path d="M0 ${y + 40}Q400 ${y - 44} 800 ${y + 40}"/>`).join("");
  const moons = `<g class="in-planet"><circle cx="668" cy="78" r="30" fill="#BFF7DF" opacity=".75"/><circle cx="678" cy="70" r="27" fill="#0A2A20" opacity=".72"/></g><circle class="in-planet" cx="118" cy="96" r="12" fill="#9AF0CC" opacity=".4"/>`;
  const hills = `<path d="M0 318v-52q70 -46 150 -12t170 -4 180 10 160 -22 140 24v56z" fill="#0C3326"/><path d="M0 318v-26q90 -30 190 -4t200 -6 210 12 200 -14v38z" fill="#08241B"/>`;
  const mushroom = (x, h, r, tone, d) => `<g transform="translate(${x} 322)"><g class="env-sway" style="animation-delay:-${d}s"><path d="M-6 0Q4 ${-h / 2} -3 ${-h}h7Q13 ${-h / 2} 8 0z" fill="#123E30" stroke="${tone}" stroke-opacity=".6"/><path d="M${-r} ${-h}q${r} ${-r * 1.15} ${r * 2} 0q${-r} ${r * .34} ${-r * 2} 0z" fill="${tone}" fill-opacity=".3" stroke="${tone}" stroke-width="1.6"/>${[-.5, 0, .45].map((k, i) => `<circle class="env-glow" style="animation-delay:-${d + i * .6}s" cx="${k * r}" cy="${-h - r * .28 + Math.abs(k) * 8}" r="${i === 1 ? 4.500 : 3}" fill="${tone}"/>`).join("")}</g></g>`;
  const flora = [[46, 130, 42, c, .2], [122, 74, 26, "#6EF0E0", 1.1], [196, 100, 30, "#C9A5FF", 2], [604, 88, 28, "#6EF0E0", .7], [686, 148, 46, "#C9A5FF", 1.6], [762, 96, 30, c, 2.4]]
    .map(([x, h, r, tone, d], i) => mushroom(x, h + pick(i, 16), r, tone, d)).join("");
  const frond = (x, side, d) => `<g transform="translate(${x} 500) scale(${side} 1)"><g class="env-sway" style="animation-delay:-${d}s" fill="none" stroke="#1F7A58" stroke-linecap="round"><path d="M0 0Q8 -80 66 -118" stroke-width="5"/>${[[8, -34], [16, -58], [28, -80], [44, -100]].map(([px, py]) => `<path d="M${px} ${py}q26 2 40 18M${px} ${py}q-4 -26 12 -42" stroke-width="3"/>`).join("")}</g></g>`;
  const pool = `<g fill="none" stroke="${c}">${many(3, i => `<ellipse class="env-ripple" style="animation-delay:-${i * 1.4}s" cx="${96 + i * 4}" cy="440" rx="62" ry="14"/>`)}${many(3, i => `<ellipse class="env-ripple" style="animation-delay:-${.7 + i * 1.4}s" cx="716" cy="452" rx="52" ry="12"/>`)}</g><ellipse cx="100" cy="440" rx="70" ry="16" fill="${c}" opacity=".12"/><ellipse cx="716" cy="452" rx="60" ry="14" fill="${c}" opacity=".12"/>`;
  const helix = x => `<g transform="translate(${x} 150)" opacity=".5">${many(11, i => `<g transform="translate(0 ${i * 13})"><g class="in-rung" style="animation-delay:-${i * .2}s"><path d="M-17 0h34" stroke="${c}" stroke-opacity=".6"/><circle cx="-17" r="2.8" fill="${c}"/><circle cx="17" r="2.8" fill="#E6FFF4"/></g></g>`)}</g>`;
  return {
    far: `<g fill="none" stroke="${c}" stroke-opacity=".17" stroke-width="2">${ribs}</g>${moons}${helix(262)}${helix(548)}${hills}${flora}
      ${ground("env-g3", "#0B3226", "#03110C")}<path d="M0 318h800" stroke="${c}" stroke-opacity=".7"/>${pool}${frond(4, 1, .5)}${frond(796, -1, 1.7)}`,
    // Glowing spores.
    air: drift(t, 22, "#B8FFDD", (i, x, y, a) => `<g ${a}><circle cx="${x}" cy="${y}" r="${i % 4 ? 2 : 3.2}"/><circle cx="${x}" cy="${y}" r="${i % 4 ? 5 : 8}" opacity=".18"/></g>`)
  };
}

/* name, sky bottom colour, deck fill, whether stars show, drawing */
export const ENVIRONMENTS = [
  { key: "city", deck: "#0D1822", stars: true, draw: dataCity },
  { key: "cleanroom", deck: "#171231", stars: false, draw: cleanRoom },
  { key: "powerfield", deck: "#24150B", stars: true, draw: powerField },
  { key: "biodome", deck: "#0A241B", stars: true, draw: bioDome }
];
