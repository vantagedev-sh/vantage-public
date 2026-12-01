/* Hash router and app navigation items. */

export function route() {
  const h = location.hash.replace(/^#/, "") || "/";
  const [path, q = ""] = h.split("?");
  return { path: path.replace(/\/+$/, "") || "/", q: new URLSearchParams(q) };
}
export function go(path) { location.hash = path; }

export const NAV = [
  ["/app", "Overview", '<rect x="2" y="2" width="5" height="5" rx="1"/><rect x="9" y="2" width="5" height="5" rx="1"/><rect x="2" y="9" width="5" height="5" rx="1"/><rect x="9" y="9" width="5" height="5" rx="1"/>'],
  ["/app/map", "Market Map", '<path d="M2 2h12v12H2zM2 6h12M2 10h12M6 2v12M10 2v12"/>'],
  ["/app/sectors", "Sectors", '<path d="M8 2v6h6A6 6 0 1 1 8 2z"/><path d="M10 1.5A5 5 0 0 1 14.5 6H10z"/>'],
  ["/app/leaderboard", "Leaderboard", '<path d="M2 14V9h3v5M6.5 14V4h3v10M11 14V7h3v7M1.5 14h13"/>'],
  ["/app/sponsors", "Sponsor", '<path d="M2 6.500v3l8 3.500V3zM10 5.500a2.500 2.500 0 0 1 0 5M4 10v3.500h2.500V11"/>'],
  ["/app/portfolio", "Portfolio", '<rect x="2" y="4.5" width="12" height="9" rx="1.5"/><path d="M5.5 4.5V3a1 1 0 0 1 1-1h3a1 1 0 0 1 1 1v1.5M2 8.5h12"/>'],
  ["/app/activity", "Activity", '<path d="M1.5 8h3l2-5 3 10 2-5h3"/>']
];
