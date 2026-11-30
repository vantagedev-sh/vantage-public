/* Entry point: first render, polling and wallet auto-reconnect. */
import "./events.js";
import { LIVE } from "./config.js";
import { S } from "./state.js";
import { refresh } from "./data/sync.js";
import { connect, discovered } from "./wallet/wallet.js";
import { render } from "./render.js";
import { startCountdowns } from "./ui/countdown.js";
import { startBackdrop } from "./ui/backdrop.js";

render();
startBackdrop();
startCountdowns(() => { if (LIVE) refresh(); });
if (LIVE) { refresh(); setInterval(() => { if (!["prep", "sign", "pending"].includes(S.flow.kind) && S.wd.kind === "idle" && !document.activeElement?.closest?.("[data-outpost],[data-admin],[data-finder]")) refresh(); }, 20000); }
(async () => {
  try {
    if (localStorage.getItem("vantage.connected") !== "1") return;
    await new Promise(r => setTimeout(r, 300));
    const p = discovered[0]?.provider || window.ethereum; if (!p) return;
    const accts = await p.request({ method: "eth_accounts" });
    if (accts[0]) await connect();
  } catch {}
})();
