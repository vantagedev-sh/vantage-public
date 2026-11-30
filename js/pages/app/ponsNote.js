/* Tells holders the current share of Pons creator fees, since the team can change it. */
import { percentText } from "../../lib/format.js";

export const ponsNote = sn => !sn.router ? "" : `<p class="faint" style="margin-top:12px;font-size:12px">Territory owners currently receive <b class="muted">${percentText(sn.router.holderBps)}</b> of VANTAGE's Pons creator fees, used to buy ${sn.symbol.replace(/[<>&"]/g, "")} for the reward stream. The team can change this share, and rewards depend on trading.</p>`;
