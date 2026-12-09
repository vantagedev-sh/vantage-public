/* The landing page's plain explanation of how VANTAGE works. Short, factual and free of earnings promises.
   Figures come from the contract's fixed rules; sponsor wording only appears when sponsor ads are set up. */
import { SPONSOR } from "../../config.js";

export function explainSection() {
  const steps = [
    ["Claim a territory", "Choose one of 256 territories. Presale prices start at $2."],
    ["Hold it", "Territory holders share a reward drop every day at 02:00 UTC. Core and Prime tiles get a bigger share."],
    ["Get paid on takeover", "Another player can take your territory at a price 20% higher. You're credited 95% of that price."]
  ];
  const facts = [["+20%", "price rise on every takeover"], ["95%", "of the price credited to the seller"], ["02:00 UTC", "daily reward drop"], ...(SPONSOR ? [["Sponsors", "advertisers add to the reward pot"]] : [])];
  return `<section class="sec" id="how"><div class="wrap in howg">
    <div class="reveal"><p class="label">How it works</p><h2 class="h2">Claim. Hold. Get paid.</h2>
      <p class="muted" style="margin-top:20px;max-width:400px">VANTAGE is a market game on Robinhood Chain. You hold territories, other players can take them, and holders share daily rewards.</p>
      <p class="ex-more"><button class="btn btn-secondary btn-sm" data-scroll="rewards">Read the full rules</button>${SPONSOR ? '<a class="btn btn-ghost btn-sm" href="#/app/sponsors">Advertise on the cube</a>' : ""}</p></div>
    <div>
      <ol class="steps">${steps.map((s, i) => `<li class="reveal"><span class="n">${String(i + 1).padStart(2, "0")}</span><div><h3>${s[0]}</h3><p>${s[1]}</p></div></li>`).join("")}</ol>
      <div class="ex-card reveal" aria-label="Example payout"><p class="label">Example</p>
        <div class="ex-flow"><div><span>You claim</span><b>$2.00</b></div><i aria-hidden="true">→</i><div><span>Taken over at</span><b>$2.40</b></div><i aria-hidden="true">→</i><div class="out"><span>You're credited</span><b>$2.28</b></div></div>
      </div>
      <dl class="ex-facts reveal">${facts.map(f => `<div><dt>${f[0]}</dt><dd>${f[1]}</dd></div>`).join("")}</dl>
    </div>
  </div></section>`;
}
