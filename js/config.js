/* Deployment config and resolved network constants. Edit CONFIG to go live. */

/* ════════════════════════════════════════════════════════════════════
   CONFIG — the only part you need to edit.
   Network values are from https://docs.robinhood.com/chain/connecting
   Leave CONTRACT empty until VantageTerritories is deployed: the site
   then runs in clearly-labelled sample-data mode with buying disabled.
   ════════════════════════════════════════════════════════════════════ */
export const CONFIG = {
  network: "mainnet",      // "testnet" (46630), "mainnet" (4663) or "local" (Anvil, 31337)
  contract: "0x0eafdc8ce0789f65da2e65a16549544dd42b7dc1",            // e.g. "0x1234…" — your deployed VantageTerritories address
  deployBlock: "135579491",         // block number the contract was deployed in, e.g. "1234567"
  sponsorBoard: "",        // optional: SponsorBoard address (paid sector billboards); empty hides the feature
  presaleDays: 1,          // how long the presale lasts on the deployed contract (fixed at deployment); used only for wording
  hiddenOutposts: [],    // optional: territory ids whose billboard text the site must not show, e.g. [12, 70]
  rpcUrl: "",              // optional: your Alchemy/provider URL; empty = official public RPC
  social: { x: "https://x.com/vantageinrh", discord: "", github: "https://github.com/vantagedev-sh/vantage-public" } // optional; empty links are hidden
};

const NETWORKS = {
  testnet: { id: 46630, name: "Robinhood Chain Testnet", rpc: "https://rpc.testnet.chain.robinhood.com", explorer: "https://explorer.testnet.chain.robinhood.com" },
  mainnet: { id: 4663, name: "Robinhood Chain", rpc: "https://rpc.mainnet.chain.robinhood.com", explorer: "https://robinhoodchain.blockscout.com" },
  local: { id: 31337, name: "Local Anvil", rpc: "http://127.0.0.1:8545", explorer: "" }
};
export const NET = NETWORKS[CONFIG.network] || NETWORKS.testnet;
/* The VANTAGE token lives on mainnet whichever network the game itself is pointed at, so its link always uses the mainnet explorer. */
export const TOKEN = { address: "0xe6912790967486642f1701f69498b25c7e9181b5", symbol: "VANT", url: NETWORKS.mainnet.explorer + "/token/0xe6912790967486642f1701f69498b25c7e9181b5" };
export const RPC_URL = CONFIG.rpcUrl || NET.rpc;
export const CONTRACT = /^0x[0-9a-fA-F]{40}$/.test(CONFIG.contract) ? CONFIG.contract.toLowerCase() : null;
export const DEPLOY_BLOCK = /^\d+$/.test(CONFIG.deployBlock) ? BigInt(CONFIG.deployBlock) : null;
export const LIVE = !!CONTRACT;
/* The previous mainnet contract. Its holders were carried over, but ETH and rewards they had already earned stay there. */
export const LEGACY = CONFIG.network === "mainnet" ? "0xf4d1c64768d24ed6002dca33245b92dd226753a0" : null;
export const PRESALE_TEXT = Number(CONFIG.presaleDays) === 1 ? "1 day" : (Number(CONFIG.presaleDays) || 2) + " days";
export const SPONSOR = LIVE && /^0x[0-9a-fA-F]{40}$/.test(CONFIG.sponsorBoard) ? CONFIG.sponsorBoard.toLowerCase() : null;
