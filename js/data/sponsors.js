/* Paid sector billboards. Ads are public input from advertisers, so even approved text goes through
   the same filter as player billboards before it's shown anywhere except the admin's review list. */
import { billboard } from "./social.js";

export const shownText = ad => billboard({ id: -1, outpost: { style: 0, name: ad.name, message: ad.message } });
export const isRunning = (ad, now) => ad.status === "approved" && ad.start <= now && now < ad.end;
export const isQueued = (ad, now) => ad.status === "approved" && ad.start > now;
/** The ad on a sector's banner right now, or null. */
export function liveAd(snap, sector) {
  const ad = snap.sponsors?.ads.find(a => a.sector === sector && isRunning(a, snap.state.now));
  const t = ad && shownText(ad);
  return t && !t.hidden ? { ...ad, name: t.name, message: t.message } : null;
}
