/* Top-level render: picks the page for the current route. */
import { S } from "./state.js";
import { route } from "./router.js";
import { siteFooter, siteNav } from "./pages/site/layout.js";
import { homePage, startHero, stopHero } from "./pages/site/home.js";
import { docsPage } from "./pages/site/docs.js";
import { notFound } from "./pages/site/notFound.js";
import { appShell } from "./pages/app/shell.js";
import { onScrollNav, setupReveal } from "./ui/effects.js";
import { mountCubes } from "./ui/cube.js";
import { pageTitle } from "./pages/titles.js";

let lastPath = null, lastKey = null;
export function render() {
  const { path, q } = route();
  const root = document.getElementById("root");
  const keep = document.activeElement?.dataset?.tile;
  const keepStage = document.activeElement?.closest?.("[data-cube-stage]")?.dataset.cubeStage;
  // Blocks already revealed stay visible when live data redraws the same page.
  const seen = path === lastPath ? [...root.querySelectorAll(".reveal")].map(el => el.classList.contains("shown")) : [];
  if (path !== lastPath) { window.scrollTo({ top: 0, behavior: "instant" }); S.navOpen = false; }
  stopHero();
  if (path.startsWith("/app")) root.innerHTML = appShell(path, q);
  else if (path === "/docs") root.innerHTML = siteNav() + docsPage() + siteFooter();
  else if (path === "/") root.innerHTML = siteNav() + homePage() + siteFooter();
  else root.innerHTML = notFound();
  if (path === "/") startHero();
  root.querySelectorAll(".reveal").forEach((el, i) => { if (seen[i]) el.classList.add("shown", "instant"); });
  mountCubes();
  if (keep) document.querySelector(`${keepStage ? `[data-cube-stage="${keepStage}"] ` : ""}[data-tile="${keep}"]`)?.focus({ preventScroll: true });
  setupReveal(); onScrollNav();
  document.title = pageTitle(path, S.snap);
  // Scroll to a linked documentation section once, not on every data refresh.
  // Judged by the whole address, so opening the same link twice scrolls both times.
  const key = location.hash;
  if (path === "/docs" && q.get("s") && key !== lastKey) document.getElementById(q.get("s"))?.scrollIntoView({ block: "start", behavior: "instant" });
  lastKey = key;
  lastPath = path;
}

