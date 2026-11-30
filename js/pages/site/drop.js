/* Landing page: the daily reward drop and the territory tiers. Every figure comes from the contract. */
import { fmtToken } from "../../lib/format.js";
import { PAIR_WEIGHT, TIERS, tierOf } from "../../data/tiers.js";
import { S } from "../../state.js";
import { countdown } from "../../ui/countdown.js";
import { when } from "../app/sale.js";

const localTime = ts => new Date(ts * 1000).toLocaleTimeString(undefined, { hour: "numeric", minute: "2-digit" });

export function dropSection() {
  const sn = S.snap; if (!sn) return "";
  const st = sn.state;
  const tiers = Object.values(TIERS).map(t => {
    const open = sn.territories.filter(x => !x.owned && tierOf(x.id) === t).length, total = t.count * sn.sectors.length;
    return `<article class="tier-card ${t.key}"><span class="tier-tag ${t.key}">${t.name}</span><b>${t.weight / 100}×</b><p>reward weight · ${t.note}</p><p class="mono">${open} of ${total} unclaimed</p><button class="btn btn-secondary btn-sm" data-act="randomtier" data-tier="${t.key}" ${open ? "" : "disabled"}>${open ? "Find an open one" : "All claimed"}</button></article>`;
  }).join("");
  const clock = !st ? "" : `<div class="drop-clock hud reveal"><div><span class="label">${st.now < st.activationTime ? "First reward drop in" : "Next reward drop in"}</span><div class="big">${countdown(st.nextDrop - st.now)}</div><span class="subtle">${when(st.nextDrop)} · every day at 02:00 UTC (${localTime(st.nextDrop)} your time)</span></div>
    <div><span class="label">In the pot for this drop</span><div class="big lime">${st.rewardPot > 0n ? fmtToken(st.rewardPot, sn.symbol) : "Nothing yet"}</div><span class="subtle">${st.rewardPot > 0n ? "It can grow before the drop." : "A drop pays only what has been deposited."}</span></div></div>`;
  return `<section class="sec" id="drops"><div class="wrap in">
    <div class="reveal" style="margin-bottom:28px"><p class="label">Daily drops</p><h2 class="h2" style="max-width:680px">Every day at <span class="lime">02:00 UTC</span>, the pot is split among landholders.</h2><p class="muted" style="margin-top:14px;max-width:640px">Every hour you hold counts: the longer you've held since the last drop, the bigger your share of the next one. It's added to your rewards, ready to claim. Drops start after the presale. Not all land is equal: closer to the centre means more weight, and touching tiles add ${PAIR_WEIGHT} per pair.</p></div>
    ${clock}
    <div class="tier-cards">${tiers}</div>
    <p class="faint" style="margin-top:14px;font-size:12px">Weight sets your share of a drop, not an amount. All unclaimed territories cost the same. Drop sizes depend on what gets deposited, can be zero, and are not guaranteed; token value can fall. A territory's share is divided by how long each owner held it between drops. The count starts again after every drop, so holding for more days doesn't raise the rate.</p>
  </div></section>`;
}
