/* The site's own confirmation dialog. It lives outside #root, so page redraws don't close it.
   A native <dialog> supplies the focus trap, Escape to cancel and focus restore. */
import { esc } from "../lib/format.js";

let open = null;

/** Resolves true only if the person presses the confirm button. `body` is trusted HTML. */
export function confirmDialog({ title, body = "", confirmText = "Confirm", cancelText = "Cancel", danger = false }) {
  open?.close("cancel");
  const el = document.createElement("dialog"), from = document.activeElement?.closest?.("[data-act]")?.dataset.act;
  el.className = "modal";
  el.setAttribute("aria-labelledby", "modal-title");
  el.setAttribute("aria-describedby", "modal-body");
  el.innerHTML = `<form method="dialog"><h2 id="modal-title">${esc(title)}</h2><div id="modal-body" class="modal-body">${body}</div>
    <div class="modal-actions"><button class="btn btn-ghost" value="cancel" data-dialog="cancel" autofocus>${esc(cancelText)}</button><button class="btn ${danger ? "btn-danger" : "btn-primary"}" value="ok" data-dialog="ok">${esc(confirmText)}</button></div></form>`;
  document.body.appendChild(el);
  // A click on the dimmed backdrop targets the dialog element itself.
  el.addEventListener("click", e => { if (e.target === el) el.close("cancel"); });
  el.addEventListener("cancel", () => el.returnValue = "cancel");
  el.showModal();
  open = el;
  return new Promise(resolve => el.addEventListener("close", () => {
    const ok = el.returnValue === "ok";
    el.remove();
    if (open === el) open = null;
    // If the page redrew meanwhile, the opener was replaced; put focus back on its successor.
    if (document.activeElement === document.body && from) document.querySelector(`[data-act="${from}"]`)?.focus({ preventScroll: true });
    resolve(ok);
  }, { once: true }));
}
export const dialogOpen = () => !!open;
export const closeDialog = () => open?.close("cancel");
