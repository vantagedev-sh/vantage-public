/* Badge chips and links to player profiles. */
import { eq, short } from "../lib/format.js";
import { S } from "../state.js";

export const isFounder = account => S.founders.get(account.toLowerCase()) === true;
export const founderMark = account => isFounder(account) ? '<span class="fmark" title="Founder: claimed during the presale">★</span>' : "";
/** A wallet shown as a player: links to its profile. */
export const player = a => `<a class="addr" href="#/app/profile/${a.toLowerCase()}" title="View profile ${a}">${short(a)}${eq(a, S.account) ? '<span class="you">You</span>' : ""}</a>${founderMark(a)}`;
export const badgeChips = list => list.length ? `<ul class="badges">${list.map(([k, name, why, icon]) => `<li class="bdg bdg-${k}" title="${why}"><i aria-hidden="true">${icon}</i><div><b>${name}</b><span>${why}</span></div></li>`).join("")}</ul>` : "";
