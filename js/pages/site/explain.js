/* The landing page's plain-words explanation: what you do, where money goes and what can go wrong.
   Figures come from the contract's rules; sponsor wording only appears when sponsor ads are set up.
   It must never promise earnings. */
import { SPONSOR } from "../../config.js";
import { percentText } from "../../lib/format.js";
import { S } from "../../state.js";

export function explainSection() {
  const share = S.snap?.sponsors ? percentText(S.snap.sponsors.ownersBps) : "a share";
  const cut = S.snap?.sponsors ? percentText(10000 - S.snap.sponsors.ownersBps) : "the rest";
  const steps = [
    ["Claim a tile", "Pick one of 256 territories. In the presale each costs $1."],
    ["Someone may take it", "Anyone can take it over by paying a price 20% higher. You can't refuse."],
    ["You get paid then", "95% of what they pay is credited to you, ready to withdraw."]
  ];
  const ways = [
    ["Takeover", "If someone takes your tile", "You paid $1. They pay $1.20. You're credited <b>$1.14</b>. You only get this if someone actually takes it."],
    ["Daily drop · 02:00 UTC", "While you hold a tile", "4% of every takeover goes into a reward pot for tile holders, paid in VANTAGE. Better tiles and longer holding get a bigger share. The team can add more."],
    ...(SPONSOR ? [["Sponsor ads", "When a brand advertises", `Brands pay to put an ad on the cube. <b>${share}</b> of each approved ad goes into the same reward pot. This money comes from advertisers, not players.`]] : [])
  ];
  const team = [["First claims", "The price of a tile nobody owned before"], ["Takeovers", "1% of each takeover price"], ...(SPONSOR ? [["Sponsor ads", `${cut} of each approved ad`]] : [])];
  return `<section class="sec" id="how"><div class="wrap in">
    <div class="reveal"><p class="label">How it works</p><h2 class="h2" style="max-width:640px">VANTAGE in 30 seconds.</h2><p class="muted" style="margin-top:14px;max-width:560px">It's a game of holding digital tiles on a blockchain. Other players can always take yours, and pay you when they do.</p></div>
    <ol class="ex-steps">${steps.map((s, i) => `<li class="reveal"><span class="ex-n">${i + 1}</span><h3>${s[0]}</h3><p>${s[1]}</p></li>`).join("")}</ol>
    <h3 class="ex-h reveal">${ways.length === 3 ? "Three" : "Two"} ways money can come back to you</h3>
    <div class="ex-ways">${ways.map(w => `<article class="reveal"><p class="label">${w[0]}</p><h4>${w[1]}</h4><p>${w[2]}</p></article>`).join("")}</div>
    <div class="ex-split">
      <div class="ex-box reveal"><h3>How the VANTAGE team earns</h3><ul>${team.map(t => `<li><b>${t[0]}</b><span>${t[1]}</span></li>`).join("")}</ul></div>
      <div class="ex-box ex-risk reveal"><h3>The catch: you can lose money</h3><p>Nobody has to take your tile. If no one does, you don't get your payment back, and you can't sell or cancel it. ${SPONSOR ? "Apart from sponsor ads, the" : "The"} money players receive comes from other players buying in, or from what the team adds. Drops can be tiny or zero, and the VANTAGE token can lose value. <b>Only spend what you can afford to lose.</b></p></div>
    </div>
    <p class="reveal ex-more">${SPONSOR ? '<a class="btn btn-secondary btn-sm" href="#/app/sponsors">Advertise on the cube</a>' : ""}<button class="btn btn-ghost btn-sm" data-scroll="rewards">Read the full rules</button></p>
  </div></section>`;
}
