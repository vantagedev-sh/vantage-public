/* Single shared application state object. */
import { LIVE } from "./config.js";
import { buildPreview } from "./data/preview.js";

export const S = {
  snap: LIVE ? null : buildPreview(), snapErr: null, loading: LIVE,
  events: [], evLoading: LIVE, evErr: null,
  account: null, chainId: null, balance: null, provider: null, acct: null, drafts: {}, homeSel: null, cubeFilter: "all", mapView: "cube", adminTab: "overview", adminData: null, founders: new Map(),
  selected: null, sector: null, metric: "territories", actFilter: "all", actSector: "all", actShown: 50,
  flow: { kind: "idle" }, wd: { kind: "idle" }, legacy: null, legacyPot: null, navOpen: false
};
