/* Scroll-linked nav style and reveal-on-scroll animation. */
import { S } from "../state.js";

export function onScrollNav() { document.getElementById("nav")?.classList.toggle("solid", window.scrollY > 8 || S.navOpen); }
let io;
export function setupReveal() {
  io?.disconnect();
  io = new IntersectionObserver(es => es.forEach(x => { if (x.isIntersecting) { x.target.classList.add("shown"); io.unobserve(x.target); } }), { rootMargin: "-40px" });
  document.querySelectorAll(".reveal:not(.shown)").forEach(el => io.observe(el));
}
