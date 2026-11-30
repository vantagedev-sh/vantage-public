/* Outpost: a name, short message and accent colour the owner can attach to a territory. */
import { eq, esc } from "../../lib/format.js";
import { S } from "../../state.js";
import { ACCENTS, accentOf } from "../../data/accents.js";
import { billboard } from "../../data/social.js";

export function outpostCard(o) {
  const [accent, color] = accentOf(o.style);
  return `<div class="outpost" style="border-left-color:${color}">${o.name ? `<p class="n">${esc(o.name)}</p>` : ""}${o.message ? `<p class="m">${esc(o.message)}</p>` : ""}<p class="a"><i style="background:${color}"></i>${accent} accent</p></div>`;
}

export function outpostSection(t) {
  if (S.snap.source !== "live" || !t.owned) return "";
  const mine = eq(t.owner, S.account), o = t.outpost;
  if (!mine && !o) return "";
  let out = `<section><h3 class="label" style="margin-bottom:10px">Billboard</h3>`;
  const shown = billboard(t);
  if (shown) out += outpostCard(shown);
  if (shown?.hidden) out += `<p class="note err" style="margin-bottom:12px">This billboard's text is hidden by the site because it looks like a link, address or scam wording, or the team removed it.${mine ? " Save different text to show it." : ""}</p>`;
  if (mine) {
    const d = S.drafts[t.id] || o || { style: 0, name: "", message: "" };
    const busy = S.wd.kind !== "idle", saving = busy && S.wd.action === "outpost";
    out += `<form class="op-form" data-outpost="${t.id}">
      <label>Name<input name="name" maxlength="24" value="${esc(d.name)}" placeholder="Up to 24 bytes" autocomplete="off"></label>
      <label>Message<textarea name="message" maxlength="80" rows="2" placeholder="Up to 80 bytes">${esc(d.message)}</textarea></label>
      <label>Accent<select name="style">${ACCENTS.map((a, i) => `<option value="${i}" ${Number(d.style) % ACCENTS.length === i ? "selected" : ""}>${a[0]}</option>`).join("")}</select></label>
      <button class="btn btn-secondary btn-sm" ${busy ? "disabled" : ""}>${saving ? '<span class="spin"></span>' + (S.wd.kind === "sign" ? "Confirm in wallet" : "Saving") : "Save billboard"}</button>
      <p class="faint" style="font-size:11.5px">Your name and message appear on the cube after the transaction confirms. Links, wallet addresses and scam wording are hidden. The accent colours this tile on your map. Stored publicly on-chain and cleared from view if someone takes over this territory.</p>
    </form>`;
  }
  return out + "</section>";
}
