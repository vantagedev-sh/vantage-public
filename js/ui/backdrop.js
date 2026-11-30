/* The living background: a drifting network with light travelling along it, slow hexagons and the
   odd comet. One canvas behind the whole site, outside #root so redraws never restart it.
   It draws at most 30 times a second and rests when the tab is hidden or a window covers it. */
const COLORS = ["110,231,255", "198,244,50", "183,156,255", "255,194,75"];
const LINK = 150, FRAME = 1000 / 30;

export function startBackdrop() {
  const canvas = document.createElement("canvas"), ctx = canvas.getContext?.("2d");
  if (!ctx) return;
  canvas.className = "backdrop";
  canvas.setAttribute("aria-hidden", "true");
  document.body.prepend(canvas);
  const calm = matchMedia("(prefers-reduced-motion: reduce)");
  const pointer = { x: -999, y: -999 };
  let w = 0, h = 0, nodes = [], hexes = [], pulses = [], comet = null, last = 0, frame = null, nextComet = 2500;
  const rand = (a, b) => a + Math.random() * (b - a);
  // Mostly blue, with the other sector colours here and there.
  const color = () => COLORS[Math.random() < .65 ? 0 : 1 + Math.floor(Math.random() * 3)];

  function size() {
    const ratio = Math.min(1.5, devicePixelRatio || 1), nw = innerWidth, nh = innerHeight;
    const same = nw === w && Math.abs(nh - h) < 120; // phone toolbars change the height while scrolling
    w = nw; h = nh;
    canvas.width = w * ratio; canvas.height = h * ratio;
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    if (!same || !nodes.length) {
      nodes = Array.from({ length: Math.min(95, Math.round(w * h / 15000)) }, () => ({ x: rand(0, w), y: rand(0, h), vx: rand(-.22, .22), vy: rand(-.18, .18), r: rand(.9, 2.2), c: color(), t: rand(0, 6.3) }));
      hexes = Array.from({ length: w < 700 ? 4 : 9 }, () => ({ x: rand(0, w), y: rand(0, h), r: rand(22, 88), a: rand(0, 6.3), spin: rand(-.004, .004), vy: rand(-.14, -.03), c: color(), t: rand(0, 6.3) }));
      pulses = [];
    }
    draw(0);
  }

  function hexagon(x, y, r, a) {
    ctx.beginPath();
    for (let i = 0; i < 6; i++) ctx[i ? "lineTo" : "moveTo"](x + r * Math.cos(a + i * Math.PI / 3), y + r * Math.sin(a + i * Math.PI / 3));
    ctx.closePath();
  }

  function draw(step) {
    ctx.clearRect(0, 0, w, h);
    ctx.lineWidth = 1;
    for (const x of hexes) {
      x.a += x.spin * step; x.y += x.vy * step; x.t += .012 * step;
      if (x.y < -x.r) { x.y = h + x.r; x.x = rand(0, w); }
      hexagon(x.x, x.y, x.r, x.a);
      ctx.strokeStyle = `rgba(${x.c},${.07 + .06 * Math.sin(x.t)})`; ctx.stroke();
    }
    for (const n of nodes) {
      n.x = (n.x + n.vx * step + w) % w; n.y = (n.y + n.vy * step + h) % h; n.t += .03 * step;
    }
    const links = [];
    for (let i = 0; i < nodes.length; i++) {
      const a = nodes[i];
      for (let j = i + 1; j < nodes.length; j++) {
        const b = nodes[j], dx = a.x - b.x, dy = a.y - b.y, d = Math.hypot(dx, dy);
        if (d > LINK) continue;
        links.push([a, b]);
        const near = Math.hypot((a.x + b.x) / 2 - pointer.x, (a.y + b.y) / 2 - pointer.y) < 170;
        ctx.strokeStyle = near ? `rgba(198,244,50,${.5 * (1 - d / LINK)})` : `rgba(110,231,255,${.17 * (1 - d / LINK)})`;
        ctx.beginPath(); ctx.moveTo(a.x, a.y); ctx.lineTo(b.x, b.y); ctx.stroke();
      }
    }
    for (const n of nodes) {
      const near = Math.max(0, 1 - Math.hypot(n.x - pointer.x, n.y - pointer.y) / 170);
      ctx.fillStyle = `rgba(${n.c},${.38 + .22 * Math.sin(n.t) + .4 * near})`;
      ctx.beginPath(); ctx.arc(n.x, n.y, n.r + near * 1.8, 0, 6.3); ctx.fill();
    }
    // Light travelling from node to node.
    if (step && links.length && pulses.length < 9 && Math.random() < .09) { const [a, b] = links[Math.floor(Math.random() * links.length)]; pulses.push({ a, b, p: 0, c: color() }); }
    pulses = pulses.filter(q => (q.p += .022 * step) < 1 && Math.hypot(q.a.x - q.b.x, q.a.y - q.b.y) < LINK * 1.4);
    for (const q of pulses) {
      const x = q.a.x + (q.b.x - q.a.x) * q.p, y = q.a.y + (q.b.y - q.a.y) * q.p;
      ctx.fillStyle = `rgba(${q.c},.18)`; ctx.beginPath(); ctx.arc(x, y, 7, 0, 6.3); ctx.fill();
      ctx.fillStyle = `rgba(${q.c},.95)`; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 6.3); ctx.fill();
    }
    if (comet) {
      comet.x += 13 * step; comet.y += 4.5 * step;
      const tail = ctx.createLinearGradient(comet.x - 150, comet.y - 52, comet.x, comet.y);
      tail.addColorStop(0, "rgba(207,246,255,0)"); tail.addColorStop(1, "rgba(207,246,255,.7)");
      ctx.strokeStyle = tail; ctx.lineWidth = 1.6; ctx.beginPath(); ctx.moveTo(comet.x - 150, comet.y - 52); ctx.lineTo(comet.x, comet.y); ctx.stroke();
      if (comet.x - 150 > w || comet.y - 52 > h) comet = null;
    }
  }

  function tick(now) {
    frame = requestAnimationFrame(tick);
    if (now - last < FRAME - 2) return;
    const step = Math.min(3, (now - last) / 16.7); last = now;
    if (document.querySelector("dialog[open]")) return;
    if (!comet && now > nextComet) { comet = { x: rand(-100, w * .6), y: rand(0, h * .45) }; nextComet = now + rand(4000, 9000); }
    draw(step);
  }
  const run = () => {
    const on = !calm.matches && !document.hidden;
    if (on && frame === null) { last = performance.now(); frame = requestAnimationFrame(tick); }
    else if (!on && frame !== null) { cancelAnimationFrame(frame); frame = null; }
  };
  addEventListener("resize", size);
  addEventListener("pointermove", e => { pointer.x = e.clientX; pointer.y = e.clientY; }, { passive: true });
  document.documentElement.addEventListener("pointerleave", () => { pointer.x = pointer.y = -999; });
  document.addEventListener("visibilitychange", run);
  calm.addEventListener?.("change", run);
  size(); run();
}
