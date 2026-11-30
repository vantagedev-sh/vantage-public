/* A shareable public page for one wallet. */
import { LIVE, NET } from "../../config.js";
import { esc, eq, fmtUsd, label, pct, short } from "../../lib/format.js";
import { S } from "../../state.js";
import { BADGES, badgesFor, billboard, holders } from "../../data/social.js";
import { empty, notDeployed, skelRows, srcTag, stat } from "../../ui/components.js";
import { badgeChips, isFounder } from "../../ui/badges.js";
import { cube, cubeControls, cubeLegend } from "../../ui/cube.js";
import { activityList, snapOrLoading } from "./shared.js";
import { outpostCard } from "./outpost.js";

export function profilePage(account) {
  if (!LIVE) return `<div class="page"><div class="panel">${notDeployed("Player profiles")}</div></div>`;
  if (!/^0x[0-9a-f]{40}$/.test(account)) return `<div class="page"><div class="panel">${empty("That isn't a wallet address", "Open a profile from the leaderboard or a territory's owner.")}</div></div>`;
  const w = snapOrLoading(); if (w) return w;
  const sn = S.snap, mine = eq(account, S.account), h = holders(sn.territories).get(account);
  const owned = h ? h.ids.map(id => sn.territories[id]) : [];
  const badges = badgesFor(account, sn, S.events, isFounder(account));
  const history = S.events.filter(e => eq(e.buyer, account) || eq(e.previousOwner, account));
  const missing = BADGES.filter(b => !badges.includes(b));
  const link = NET.explorer ? `<a class="btn btn-ghost btn-sm" href="${NET.explorer}/address/${account}" target="_blank" rel="noopener">Explorer ↗</a>` : "";
  const boards = owned.map(t => ({ t, b: billboard(t) })).filter(x => x.b && (x.b.name || x.b.message));
  const code = t => label(sn.sectors[t.sectorId].code, t.index);
  return `<div class="page">
  <div class="intro"><div><span class="label">Player profile</span><h2 class="mono" style="margin-top:6px">${short(account, 6)}${mine ? ' <span class="badge b-lime">You</span>' : ""}</h2><p class="mono subtle" style="overflow-wrap:anywhere;font-size:11.5px">${account}</p></div>
    <div style="display:flex;gap:8px;flex-wrap:wrap;align-items:center">${srcTag("live")}<button class="btn btn-secondary btn-sm" data-act="copylink">Copy profile link</button>${link}</div></div>
  <div class="panel"><div class="stats g4">${stat("Territories", owned.length)}${stat("Largest connected group", h ? h.largest : 0)}${stat("Reward weight", h ? h.weight : 0, sn.state.totalWeight > 0n ? pct(h ? h.weight : 0, Number(sn.state.totalWeight)) + " of all weight" : "")}${stat("Sectors held", (h ? h.sectors.size : 0) + "/4")}</div></div>
  <div class="panel mt"><div class="panel-h"><h2>Badges</h2></div><div style="padding:20px">${badges.length ? badgeChips(badges) : `<p class="subtle" style="font-size:13px">No badges yet.</p>`}${mine && missing.length ? `<p class="faint" style="margin-top:14px;font-size:12px">Still to earn: ${missing.filter(b => b[0] !== "founder" || sn.state.now < sn.state.activationTime).map(b => `<span title="${b[2]}">${b[1]}</span>`).join(" · ") || "nothing right now"}</p>` : ""}</div></div>
  <div class="two" style="grid-template-columns:1.3fr 1fr">
    <div class="panel"><div class="panel-h" style="flex-wrap:wrap"><h2>Territory on the cube</h2>${cubeLegend(mine)}</div>${owned.length ? `<div data-profile data-tiphost>${cube(sn, { id: "profile", highlight: account, face: owned[0].sectorId })}<div style="padding:0 12px 16px">${cubeControls(sn, "profile")}</div></div>` : empty("No territory right now", "Badges earned for past actions stay on this profile.")}</div>
    <div class="stack">
      <div class="panel"><div class="panel-h"><h2>Holdings</h2></div>${!owned.length ? empty("Nothing held") : `<ul class="list">${owned.map(t => `<li style="display:flex;justify-content:space-between;gap:12px;padding:10px 16px"><a class="mono lime" href="#/app/map?t=${t.id}">${code(t)}</a><span class="muted" style="font-size:12.5px">${esc(sn.sectors[t.sectorId].name)}</span><span class="mono tab subtle" style="font-size:12px">${fmtUsd(t.priceUsd)}</span></li>`).join("")}</ul>`}</div>
      <div class="panel"><div class="panel-h"><h2>Billboards</h2></div>${boards.length ? `<div style="padding:16px">${boards.map(x => `<a href="#/app/map?t=${x.t.id}" style="display:block"><span class="label">${code(x.t)}</span>${outpostCard(x.b)}</a>`).join("")}</div>` : empty("No billboards", mine ? "Open one of your territories and write a name or message." : "")}</div>
    </div>
  </div>
  <div class="panel mt"><div class="panel-h"><h2>History</h2></div>${S.evLoading ? skelRows(4) : activityList(history, 20, "No history for this wallet")}</div></div>`;
}
