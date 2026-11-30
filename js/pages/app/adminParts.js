/* Building blocks shared by the Admin tabs. */
import { esc } from "../../lib/format.js";
import { S } from "../../state.js";

export function button(action, text, attrs = "", cls = "btn-secondary") {
  const busy = S.wd.kind !== "idle", mine = busy && S.wd.action === action;
  return `<button class="btn ${cls} btn-sm" ${attrs} ${busy ? "disabled" : ""}>${mine ? '<span class="spin"></span>' + (S.wd.kind === "sign" ? "Confirm in wallet" : "Confirming") : text}</button>`;
}
export const field = (name, label, value, hint = "") => `<label>${label}<input name="${name}" inputmode="decimal" autocomplete="off" value="${esc(S.drafts[name] ?? value)}" placeholder="${hint}"></label>`;
export const panel = (title, body, cls = "") => `<div class="panel ${cls}"><div class="panel-h"><h2>${title}</h2></div><div style="padding:20px">${body}</div></div>`;
export const form = (action, body) => `<form class="op-form" data-admin="${action}">${body}</form>`;
export const note = t => `<p class="faint" style="font-size:11.5px">${t}</p>`;
export const rows = list => `<dl class="meta">${list.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("")}</dl>`;
export const pill = (level, text) => `<span class="badge ${{ good: "b-lime", warn: "b-warn", bad: "b-bad" }[level] || ""}">${text}</span>`;
