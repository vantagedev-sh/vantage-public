/* Toast notifications. */
import { esc } from "../lib/format.js";

let toastN = 0;
export function toast(tone, title, body = "", ms = 6000, replaceId = null) {
  const id = replaceId || "t" + ++toastN, box = document.getElementById("toasts");
  const color = { success: "var(--up)", error: "var(--down)", pending: "var(--lime)", info: "var(--info)" }[tone];
  const html = `<span class="d ${tone === "pending" ? "pulse" : ""}" style="background:${color}"></span><div style="min-width:0"><div class="t">${esc(title)}</div>${body ? `<div class="b">${body}</div>` : ""}</div><button class="x" aria-label="Dismiss" data-x>&times;</button>`;
  let el = document.getElementById(id);
  if (!el) { el = document.createElement("div"); el.id = id; el.className = "toast"; el.setAttribute("role", tone === "error" ? "alert" : "status"); box.appendChild(el); }
  el.innerHTML = html; el.querySelector("[data-x]").onclick = () => el.remove();
  if (ms) setTimeout(() => el.remove(), ms);
  while (box.children.length > 4) box.firstChild.remove();
  return id;
}
