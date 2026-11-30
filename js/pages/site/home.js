/* Marketing home page and animated hero. */
import { SECTOR_META } from "../../data/sectors.js";
import { fmtUsd, label } from "../../lib/format.js";
import { buildPreview, withUsd } from "../../data/preview.js";
import { S } from "../../state.js";
import { legend, srcTag } from "../../ui/components.js";
import { grid } from "../../ui/grid.js";

export function homePage() {
  const P = [["01", "Explore", "Discover markets and sectors through an interactive territory system.", "a000a000a"], ["02", "Acquire", "Compete for available territories through on-chain transactions.", "0000b0000"], ["03", "Build", "Develop your portfolio and establish your position in the market.", "aa0ab0000"]];
  const glyph = g => `<span class="glyph">${[...g].map(c => `<i class="${c === "a" ? "a" : c === "b" ? "b" : ""}"></i>`).join("")}</span>`;
  const STEPS = [["Connect your wallet", "Use any EVM wallet on Robinhood Chain. VANTAGE never holds your keys."], ["Explore available territories", "Scan four sectors on the Market Map. Every tile shows its live state and price."], ["Select a territory", "Inspect owner, price, the price after the next acquisition, and full on-chain history."], ["Confirm your transaction", "Review the exact amount and fees, then sign. A maximum price protects you if it moves."], ["Build your portfolio", "Track holdings, cost basis and rewards. If someone takes over your territory, your proceeds are credited for you to withdraw."]];
  const ps = S.homePreview || (S.homePreview = buildPreview(7));
  return `<main>
  <section class="hero"><div class="wrap g">
    <div>
      <p class="label reveal" style="display:inline-flex;align-items:center;gap:8px"><span style="width:6px;height:6px;border-radius:50%;background:var(--lime)"></span>On-chain market strategy · Robinhood Chain</p>
      <h1 class="reveal">The market is<br>your <span class="lime">territory.</span></h1>
      <p class="lead reveal">A new kind of on-chain market strategy. Explore sectors, acquire territories, and build your position on Robinhood Chain.</p>
      <div class="cta reveal"><a class="btn btn-primary btn-lg" href="#/app/map">Explore Markets</a><button class="btn btn-secondary btn-lg" data-scroll="product">Discover VANTAGE</button></div>
      <dl class="facts reveal"><div><dt class="label">Sectors</dt><dd>${SECTOR_META.length}</dd></div><div><dt class="label">Settlement</dt><dd>On-chain</dd></div><div><dt class="label">Network</dt><dd>L2 · ETH gas</dd></div></dl>
    </div>
    <div class="reveal" style="position:relative"><div class="grid-bg" style="position:absolute;inset:-32px -40px;opacity:.7;-webkit-mask-image:linear-gradient(#000 70%,transparent);mask-image:linear-gradient(#000 70%,transparent)"></div><div id="hero-visual"></div></div>
  </div></section>

  <section class="sec" id="product"><div class="wrap in">
    <div class="reveal"><p class="label">Product</p><h2 class="h2" style="max-width:640px">Every sector is a board. Every tile is a position you can hold.</h2></div>
    <div class="pillars">${P.map(p => `<article class="reveal"><div style="display:flex;justify-content:space-between;align-items:center"><span class="mono subtle" style="font-size:11px">${p[0]}</span>${glyph(p[3])}</div><h3>${p[1]}</h3><p>${p[2]}</p></article>`).join("")}</div>
  </div></section>

  <section class="sec" id="markets"><div class="wrap in">
    <div style="display:flex;flex-wrap:wrap;align-items:flex-end;justify-content:space-between;gap:24px">
      <div class="reveal"><p class="label">Markets</p><h2 class="h2" style="max-width:560px">Four sectors. Two hundred fifty-six territories. One map.</h2></div>
      <ul class="chips reveal">${SECTOR_META.map(s => `<li><span class="mono subtle" style="font-size:10.5px;margin-right:6px">${s.code}</span>${s.name}</li>`).join("")}</ul>
    </div>
    <div class="panel reveal" style="margin-top:48px;border-radius:10px">
      <div class="panel-h" style="flex-wrap:wrap"><div class="l">${srcTag("preview")}<span class="subtle" style="font-size:12px">Illustrative states. Live data lives in the app.</span></div>${legend(false)}</div>
      <div style="display:grid;grid-template-columns:minmax(0,1fr) auto" id="mp" class="mp">
        <div style="position:relative;padding:28px"><div class="grid-bg" style="position:absolute;inset:0;opacity:.5;pointer-events:none"></div><div style="position:relative" data-preview>${grid(ps, { variant: "compact", selected: S.homeSel ?? null })}</div></div>
        <aside style="width:300px;border-left:1px solid var(--line);padding:20px" class="only-d" aria-live="polite">${previewInspect(ps)}</aside>
      </div>
      <div class="only-sm" style="border-top:1px solid var(--line);padding:20px">${previewInspect(ps)}</div>
    </div>
    <p class="faint" style="margin-top:16px;font-size:12px">Launch configuration: 64 territories per sector. Live counts come from the contract.</p>
  </div></section>

  <section class="sec" id="how"><div class="wrap in howg">
    <div class="reveal"><p class="label">How it works</p><h2 class="h2">From wallet to position in five steps.</h2><p class="muted" style="margin-top:20px;max-width:380px">Each acquisition steps the territory's price up. Holders are paid by the next buyer, minus a 5% fee that mostly funds holder rewards, so ground worth holding becomes ground worth contesting.</p></div>
    <ol class="steps">${STEPS.map((s, i) => `<li class="reveal"><span class="n">${String(i + 1).padStart(2, "0")}</span><div><h3>${s[0]}</h3><p>${s[1]}</p></div></li>`).join("")}</ol>
  </div></section>

  <section class="sec final"><div class="grid-bg bg"></div><div class="wrap in reveal" style="position:relative;padding-top:112px;padding-bottom:112px">
    <h2>Your next position <span class="lime">starts here.</span></h2>
    <div style="margin-top:40px"><a class="btn btn-primary btn-lg" href="#/app">Enter VANTAGE</a></div>
  </div></section>
  </main>`;
}
function previewInspect(ps) {
  const t = S.homeSel != null ? ps.territories[S.homeSel] : null;
  if (!t) return `<div class="label">Inspect</div><p class="muted" style="margin-top:12px;font-size:13px">Select any tile to read its state. Each tile is one territory inside a market sector, with its own price and ownership history.</p>`;
  const s = ps.sectors[t.sectorId];
  return `<div class="fade"><div class="label">${s.name}</div><div class="mono" style="margin-top:6px;font-size:24px;letter-spacing:-.02em">${label(s.code, t.index)}</div>
  <dl class="meta mono" style="margin-top:16px;font-size:12px"><div><dt>Status</dt><dd class="${t.owned ? "muted" : "lime"}">${t.owned ? "Owned" : "Available"}</dd></div><div><dt>Price</dt><dd>${fmtUsd(t.priceUsd)}</dd></div><div><dt>Next price</dt><dd class="muted">${fmtUsd(t.priceUsd * BigInt(10000 + ps.stepBps) / 10000n)}</dd></div><div><dt>Acquisitions</dt><dd class="muted">${t.count}</dd></div></dl>
  <a class="btn btn-primary w-full" style="margin-top:24px" href="#/app/map?t=${t.id}">Open in Market Map</a></div>`;
}
let heroTimer = null;
export function stopHero() { clearInterval(heroTimer); heroTimer = null; }
export function startHero() {
  const el = document.getElementById("hero-visual"); if (!el) return;
  let snap = buildPreview(11), last = null, seed = 3;
  const draw = () => {
    const owned = snap.territories.filter(t => t.owned).length, total = snap.territories.length;
    el.innerHTML = `<div class="window"><div class="bar-t"><span class="mono subtle" style="font-size:11px">vantage / market-map</span>${srcTag("preview")}</div>
    <div class="body"><div style="padding:20px">${grid(snap, { interactive: false, variant: "hero", selected: last?.id ?? null })}</div>
    <div class="side"><div><div class="label">Claimed</div><div class="mono tab" style="margin-top:6px;font-size:20px">${owned}<span class="subtle" style="font-size:12px">/${total}</span></div><div class="bar lime" style="margin-top:12px"><i style="width:${owned / total * 100}%"></i></div></div>
    <div style="flex:1"><div class="label">Latest claim</div>${last ? `<div class="fade" style="margin-top:8px"><div class="mono lime" style="font-size:14px">${last.label}</div><div class="mono subtle" style="font-size:11px">${fmtUsd(last.priceUsd)}</div></div>` : `<p class="mono faint" style="margin-top:8px;font-size:11px">Waiting…</p>`}
    <div style="margin-top:20px">${snap.sectors.map(s => { const ts = snap.territories.filter(t => t.sectorId === s.id), o = ts.filter(t => t.owned).length; return `<div style="margin-top:8px"><div class="mono subtle" style="display:flex;justify-content:space-between;font-size:10.5px"><span>${s.code}</span><span>${Math.round(o / ts.length * 100)}%</span></div><div class="bar" style="margin-top:4px;height:3px"><i style="width:${o / ts.length * 100}%"></i></div></div>`; }).join("")}</div></div></div></div></div>`;
    if (last) el.querySelector(`[data-tid="${last.id}"]`)?.classList.add("flash");
  };
  draw();
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  heroTimer = setInterval(() => {
    const av = snap.territories.filter(t => !t.owned);
    if (av.length < 40) { snap = buildPreview(11); last = null; return draw(); }
    seed = (seed * 9301 + 49297) % 233280;
    const p = av[seed % av.length], s = snap.sectors[p.sectorId];
    last = { id: p.id, label: label(s.code, p.index), priceUsd: p.priceUsd };
    snap.territories[p.id] = withUsd({ ...p, owned: true, count: p.count + 1 }, p.priceUsd * BigInt(10000 + snap.stepBps) / 10000n);
    draw();
  }, 1800);
}
