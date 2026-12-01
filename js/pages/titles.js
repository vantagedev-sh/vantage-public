/* The browser tab title for each page. */
import { NAV } from "../router.js";
import { label, short } from "../lib/format.js";

export function pageTitle(path, snap) {
  const brand = "VANTAGE";
  if (path === "/") return brand + " — The market is your territory";
  if (path === "/docs") return "Documentation — " + brand;
  if (path.startsWith("/app/profile/")) { const a = path.split("/")[3] || ""; return (/^0x[0-9a-fA-F]{40}$/.test(a) ? "Profile " + short(a) : "Profile") + " — " + brand; }
  if (path.startsWith("/app/sectors/")) { const s = snap?.sectors.find(x => x.slug === path.split("/")[3]); return (s ? s.name : "Sector") + " — " + brand; }
  if (path === "/app/admin") return "Admin — " + brand;
  const item = NAV.find(n => n[0] === path);
  return (item ? item[1] : "Page not found") + " — " + brand;
}
