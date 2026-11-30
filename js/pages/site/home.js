/* Marketing home page: the live territory cube, ticker and buying console. */
import { LIVE, NET } from "../../config.js";
import { SECTOR_META } from "../../data/sectors.js";
import { ago, esc, fmtEth, fmtUsd, label, pct } from "../../lib/format.js";
import { S } from "../../state.js";
import { srcTag } from "../../ui/components.js";
import { player } from "../../ui/badges.js";
import { cube, cubeControls, cubeLegend } from "../../ui/cube.js";
import { finder } from "../../ui/finder.js";
import { outpostCard } from "../app/outpost.js";
import { billboard, billboards } from "../../data/social.js";
import { competition } from "../app/competition.js";
import { dropSection } from "./drop.js";
import { tierOf } from "../../data/tiers.js";
import { purchasePanel } from "../app/map.js";
import { inPresale, saleBanner } from "../app/sale.js";

/* The cube, or why it can't be shown yet. Live deployments only ever show chain data here. */
function cubeOrWait(id, options) {
  if (S.snap) return cube(S.snap, { id, ...options });
  if (S.snapErr) return `<div class="cube-wait"><p>Couldn't read the territory contract.</p><button class="btn btn-secondary btn-sm" data-act="retry">Retry</button></div>`;
  return `<div class="cube-wait"><span class="spin"></span><p>Reading ${NET.name}…</p></div>`;
}
const source = () => srcTag(S.snap ? S.snap.source : "live");

function hudStats() {
  const ts = S.snap?.territories, owned = ts?.filter(t => t.owned).length;
  const open = ts?.filter(t => !t.owned) || [], floor = open.length ? open.reduce((m, t) => t.priceUsd < m ? t.priceUsd : m, open[0].priceUsd) : null;
  const cell = (k, v) => `<div><dt class="label">${k}</dt><dd>${v}</dd></div>`;
  return `<dl class="hud-stats">${cell("Owned", ts ? owned : "—")}${cell("Available", ts ? ts.length - owned : "—")}${cell("Claim from", floor !== null ? fmtUsd(floor) : "—")}</dl>`;
}
function ticker() {
  const sn = S.snap; if (!sn) return "";
  const items = [];
  items.push(sn.source === "live" ? `Live on <b>${NET.name}</b>` : `<b>Sample data</b> · illustrative only`);
  if (sn.state) items.push(`Reward drop daily at <b>02:00 UTC</b> · after the presale`);
  if (sn.state) items.push(inPresale(sn) ? `Presale open · <b>${fmtUsd(sn.state.claimPriceUsd)}</b> per territory` : `Open market · level <b>${sn.state.level}</b>`);
  if (sn.source === "live") S.events.slice(0, 8).forEach(e => { const s = sn.sectors[e.sectorId]; items.push(`<b>${label(s.code, e.territoryId - s.first)}</b> ${e.previousOwner ? "taken over" : "claimed"} · ${fmtUsd(e.priceUsd)}${e.ts ? " · " + ago(e.ts) : ""}`); });
  sn.sectors.forEach(s => { const n = sn.territories.filter(t => t.sectorId === s.id && t.owned).length; items.push(`${esc(s.name)} <b>${n}/${s.count}</b> owned`); });
  if (sn.source === "live") billboards(sn.territories).slice(0, 6).forEach(x => items.splice(2, 0, `Billboard ${label(sn.sectors[x.t.sectorId].code, x.t.index)} <b>${esc(x.b.name || x.b.message)}</b>`));
  while (items.length < 10) items.push(...items.slice(0, 10 - items.length));
  const row = items.map(i => `<span>${i}</span>`).join("");
  // The negative delay keeps the strip moving smoothly when the page is redrawn.
  return `<div class="ticker" aria-hidden="true"><div class="track" style="animation-delay:-${(Date.now() % 40000) / 1000}s">${row}${row}</div></div>`;
}

function inspector() {
  const sn = S.snap; if (!sn) return `<p class="label">Inspect</p><p class="muted" style="margin-top:12px;font-size:13px">Waiting for chain data…</p>`;
  const t = S.homeSel !== null ? sn.territories[S.homeSel] : null;
  if (!t) {
    const rows = sn.sectors.map(s => { const n = sn.territories.filter(x => x.sectorId === s.id && x.owned).length; return `<li><button data-act="cubeface" data-cube-id="market" data-face="${s.id}"><span class="row"><span>${s.code} · ${esc(s.name)}</span><span>${n}/${s.count}</span></span><span class="meter"><i style="width:${n / s.count * 100}%"></i></span></button></li>`; }).join("");
    return `<p class="label">Select a territory</p><p class="muted" style="margin-top:10px;font-size:13px">Pick any tile on the cube to see who owns it, its price, and buy it here.</p><p class="label" style="margin-top:22px">Sector occupancy</p><ul class="occupancy">${rows}</ul>`;
  }
  const s = sn.sectors[t.sectorId], next = t.priceUsd * BigInt(10000 + sn.stepBps) / 10000n;
  return `<div class="fade"><div style="display:flex;justify-content:space-between;gap:12px;align-items:flex-start"><div><div class="label">${esc(s.name)}</div><div class="mono" style="margin-top:4px;font-size:26px;letter-spacing:-.02em">${label(s.code, t.index)}</div></div><button class="btn btn-ghost btn-sm" style="padding:0 8px" data-act="clearhome" aria-label="Clear selection">&times;</button></div>
  <dl class="meta mono" style="margin-top:14px;font-size:12px"><div><dt>Status</dt><dd class="${t.owned ? "muted" : "lime"}">${t.owned ? "Owned" : "Available"}</dd></div><div><dt>Tier</dt><dd><span class="tier-tag ${tierOf(t.id).key}">${tierOf(t.id).name}</span> ${tierOf(t.id).weight / 100}×</dd></div><div><dt>Owner</dt><dd>${!t.owned ? "None" : t.owner ? player(t.owner) : "Sample owner"}</dd></div><div><dt>${t.owned ? "Takeover price" : "Price"}</dt><dd>${fmtUsd(t.priceUsd)}</dd></div><div><dt>In ETH</dt><dd class="muted">≈ ${fmtEth(t.price, 6)} ETH</dd></div><div><dt>Next price</dt><dd class="muted">${fmtUsd(next)}</dd></div><div><dt>Acquisitions</dt><dd class="muted">${t.count}</dd></div></dl>
  ${billboard(t) && !billboard(t).hidden ? `<div style="margin-top:14px">${outpostCard(billboard(t))}</div>` : ""}
  <button class="btn btn-secondary btn-sm w-full" style="margin-top:14px" data-act="inside" data-where="home" data-id="${t.id}">Go inside this territory</button>
  <div style="margin-top:18px">${purchasePanel(t)}</div>
  <a class="btn btn-ghost btn-sm w-full" style="margin-top:12px" href="#/app/map?t=${t.id}">Open in Market Map</a></div>`;
}

export function homePage() {
  const P = [["01", "Explore", "Discover markets and sectors through an interactive territory cube.", "a000a000a"], ["02", "Acquire", "Compete for available territories through on-chain transactions.", "0000b0000"], ["03", "Build", "Develop your portfolio and establish your position in the market.", "aa0ab0000"]];
  const glyph = g => `<span class="glyph">${[...g].map(c => `<i class="${c === "a" ? "a" : c === "b" ? "b" : ""}"></i>`).join("")}</span>`;
  const STEPS = [["Connect your wallet", "Use any EVM wallet on Robinhood Chain. VANTAGE never holds your keys."], ["Explore available territories", "Spin the cube: one face per sector. Lit tiles are owned, dark tiles are open."], ["Select a territory", "Inspect owner, price and the price after the next acquisition."], ["Confirm your transaction", "Review the exact amount and fees, then sign. A maximum price protects you if it moves."], ["Build your portfolio", "The longer you hold between drops, the bigger your share of the next 02:00 UTC reward drop, when there is one. If someone takes over your territory, your proceeds are credited for you to withdraw."]];
  const filter = (v, l) => `<button class="${S.cubeFilter === v ? "on" : ""}" data-act="cubefilter" data-value="${v}" aria-pressed="${S.cubeFilter === v}">${l}</button>`;
  return `<main class="tech">
  <section class="hero"><div class="hero-fx" aria-hidden="true"><span class="glow g1"></span><span class="glow g2"></span><span class="horizon"></span><span class="scan"></span></div><div class="wrap g">
    <div>
      <p class="label reveal" style="display:inline-flex;align-items:center;gap:8px"><span class="dot pulse" style="width:6px;height:6px;border-radius:50%;background:var(--lime)"></span>On-chain market strategy · Robinhood Chain</p>
      <h1 class="reveal">The market is<br>your <span class="lime">territory.</span></h1>
      <p class="lead reveal">A new kind of on-chain market strategy. Explore sectors, acquire territories, and build your position on Robinhood Chain.</p>
      <div class="cta reveal"><button class="btn btn-primary btn-lg" data-scroll="markets">Claim a territory</button><button class="btn btn-secondary btn-lg" data-scroll="product">Discover VANTAGE</button></div>
      <dl class="facts reveal"><div><dt class="label">Sectors</dt><dd>${SECTOR_META.length}</dd></div><div><dt class="label">Territories</dt><dd>256</dd></div><div><dt class="label">Network</dt><dd>L2 · ETH gas</dd></div></dl>
    </div>
    <div class="hud reveal" data-home="hero" data-tiphost><div class="hud-bar"><span>vantage://territory-cube</span>${source()}</div>${cubeOrWait("hero", {})}${S.snap ? cubeControls(S.snap, "hero") : ""}${hudStats()}</div>
  </div></section>
  ${ticker()}
  ${dropSection()}

  <section class="sec" id="markets"><div class="wrap in">
    <div class="reveal"><p class="label">Territory console</p><h2 class="h2" style="max-width:640px">Four sectors on one cube. See what's owned. Claim what isn't.</h2></div>
    ${S.snap?.state ? `<div style="margin-top:28px">${saleBanner(S.snap)}</div>` : ""}
    <div class="hud console">
      <div class="viewer" data-home="market" data-tiphost><div class="hud-bar"><span style="display:flex;gap:10px;align-items:center">${source()}${LIVE ? "<span>Ownership read from the contract</span>" : "<span>Illustrative states</span>"}</span><div class="seg" role="group" aria-label="Highlight territories">${filter("all", "All")}${filter("owned", "Owned")}${filter("available", "Available")}${LIVE && S.account ? filter("mine", "Mine") : ""}</div></div>
        <div class="console-find">${finder("home")}</div>
        ${cubeOrWait("market", { selected: S.homeSel, filter: S.cubeFilter === "mine" && !S.account ? "all" : S.cubeFilter })}
        <div class="console-tools">${S.snap ? cubeControls(S.snap, "market") : ""}${cubeLegend(LIVE && !!S.account)}</div></div>
      <aside class="inspect" id="inspect" aria-live="polite">${inspector()}</aside>
    </div>
  </div></section>

  <section class="sec" id="product"><div class="wrap in">
    <div class="reveal"><p class="label">Product</p><h2 class="h2" style="max-width:640px">Every sector is a board. Every tile is a position you can hold.</h2></div>
    <div class="pillars">${P.map(p => `<article class="reveal"><div style="display:flex;justify-content:space-between;align-items:center"><span class="mono subtle" style="font-size:11px">${p[0]}</span>${glyph(p[3])}</div><h3>${p[1]}</h3><p>${p[2]}</p></article>`).join("")}</div>
  </div></section>

  ${LIVE ? `<section class="sec" id="battle"><div class="wrap in">
    <div class="reveal" style="margin-bottom:28px"><p class="label">Sector competition</p><h2 class="h2" style="max-width:640px">Pick a side. Build it up. Take the week.</h2></div>
    ${competition()}
    <p style="margin-top:20px"><a class="btn btn-secondary" href="#/app/leaderboard">Full leaderboard</a></p>
  </div></section>` : ""}

  <section class="sec" id="how"><div class="wrap in howg">
    <div class="reveal"><p class="label">How it works</p><h2 class="h2">From wallet to position in five steps.</h2><p class="muted" style="margin-top:20px;max-width:380px">Each acquisition raises a territory's price by 20%. If someone takes yours over, you're credited 95% of what they pay. A takeover may never happen, so you may not get your money back.</p></div>
    <ol class="steps">${STEPS.map((s, i) => `<li class="reveal"><span class="n">${String(i + 1).padStart(2, "0")}</span><div><h3>${s[0]}</h3><p>${s[1]}</p></div></li>`).join("")}</ol>
  </div></section>

  <section class="sec final"><div class="grid-bg bg"></div><div class="wrap in reveal" style="position:relative;padding-top:112px;padding-bottom:112px">
    <h2>Your next position <span class="lime">starts here.</span></h2>
    <div style="margin-top:40px"><a class="btn btn-primary btn-lg" href="#/app">Enter VANTAGE</a></div>
  </div></section>
  </main>`;
}
/* A light "signal" on random owned tiles of the hero cube. It highlights real state and changes none. */
let pulseTimer = null;
export function stopHero() { clearInterval(pulseTimer); pulseTimer = null; }
export function startHero() {
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
  pulseTimer = setInterval(() => {
    const owned = document.querySelectorAll('[data-home="hero"] .cube-face:not(.away) .tile.own');
    if (owned.length) owned[Math.floor(Math.random() * owned.length)].classList.add("ping");
    document.querySelectorAll('[data-home="hero"] .tile.ping').forEach(el => el.addEventListener("animationend", () => el.classList.remove("ping"), { once: true }));
  }, 700);
}
