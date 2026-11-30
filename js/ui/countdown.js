/* Ticking countdowns. The target is worked out from chain time when the page is drawn. */
function text(seconds) {
  const s = Math.max(0, Math.ceil(seconds)), d = Math.floor(s / 86400), two = n => String(n).padStart(2, "0");
  return (d ? d + "d " : "") + two(Math.floor(s % 86400 / 3600)) + ":" + two(Math.floor(s % 3600 / 60)) + ":" + two(s % 60);
}
export const countdown = secondsLeft => `<span class="countdown" data-until="${Date.now() + secondsLeft * 1000}">${text(secondsLeft)}</span>`;

/** Updates every countdown once a second; calls `done` once when one reaches zero. */
export function startCountdowns(done) {
  const fired = new Set();
  setInterval(() => {
    for (const el of document.querySelectorAll("[data-until]")) {
      const left = (Number(el.dataset.until) - Date.now()) / 1000;
      el.textContent = text(left);
      const key = Math.round(Number(el.dataset.until) / 60000);
      if (left <= 0 && !fired.has(key)) { fired.add(key); done(); }
    }
  }, 1000);
}
