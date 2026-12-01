/* The sector competition: used on the leaderboard page and the landing page. */
import { esc } from "../../lib/format.js";
import { S } from "../../state.js";
import { ranks, standings, weekStart } from "../../data/social.js";
import { empty, skelRows } from "../../ui/components.js";
import { player } from "../../ui/badges.js";
import { countdown } from "../../ui/countdown.js";

export function competition() {
  const sn = S.snap;
  if (!sn?.state) return `<div class="panel">${empty("The sector competition needs live data")}</div>`;
  if (S.evLoading) return `<div class="panel">${skelRows(4)}</div>`;
  if (S.evErr) return `<div class="panel">${empty("Couldn't load this week's activity", esc(S.evErr.message))}</div>`;
  const now = sn.state.now, list = standings(sn, S.events, now), place = ranks(list), top = Math.max(1, ...list.map(x => x.control));
  // A sector with no moves and no land hasn't entered the race, so it gets no number.
  const active = x => x.moves > 0 || x.control > 0;
  const tied = i => list.filter((x, k) => active(x) && place[k] === place[i]).length > 1;
  const cards = list.map((x, i) => `<article class="race ${active(x) && place[i] === 1 ? "lead" : ""}">
    <header><span class="place" ${active(x) ? "" : 'title="Not ranked yet"'}>${active(x) ? (tied(i) ? "=" : "#") + place[i] : "—"}</span><a href="#/app/sectors/${x.s.slug}"><b>${x.s.code}</b> ${esc(x.s.name)}</a></header>
    <dl><div><dt>Moves this week</dt><dd>${x.moves}</dd></div><div><dt>Control</dt><dd>${x.control}</dd></div><div><dt>Claimed</dt><dd>${x.claimed}/${x.s.count}</dd></div></dl>
    <div class="meter"><i style="width:${x.control / top * 100}%"></i></div>
    <ol>${x.players.slice(0, 3).map((p, n) => `<li><span class="subtle">${1 + x.players.findIndex(q => q.weight === p.weight)}</span><span class="who">${player(p.account)}</span><span class="mono tab">${p.weight}</span></li>`).join("") || '<li class="subtle">No players yet. Claim the first spot.</li>'}</ol></article>`).join("");
  return `<div class="race-head"><span>This week ends in ${countdown(weekStart(now) + 7 * 86400 - now)}</span><span class="faint">Resets Mondays, 00:00 UTC</span></div>
  <div class="races">${cards}</div>
  <p class="faint" style="margin-top:12px;font-size:11.5px">Ranked by moves this week, then control. A move is a claim or takeover, counted once per wallet per territory each week. Control is reward weight: 100 per Standard, 200 per Prime and 300 per Core territory, plus 20 for each touching pair with the same owner. This is a ranking for recognition only: there are no prizes, and one person using several wallets can influence it.</p>`;
}
