/* Wallet discovery, connection and network switching. */
import { NET } from "../config.js";
import { S } from "../state.js";
import { refreshAccount } from "../data/sync.js";
import { txError } from "./errors.js";
import { toast } from "../ui/toast.js";
import { render } from "../render.js";

export const discovered = [];
window.addEventListener("eip6963:announceProvider", e => { if (!discovered.find(p => p.info.uuid === e.detail.info.uuid)) discovered.push(e.detail); });
window.dispatchEvent(new Event("eip6963:requestProvider"));
const hexChain = "0x" + NET.id.toString(16);

export async function connect() {
  const p = discovered[0]?.provider || window.ethereum;
  if (!p) { toast("info", "No wallet found", "Install a browser wallet such as MetaMask or Rabby, or open this page in your wallet's in-app browser."); return; }
  try {
    const accts = await p.request({ method: "eth_requestAccounts" });
    S.provider = p; S.account = accts[0]?.toLowerCase() || null;
    S.chainId = parseInt(await p.request({ method: "eth_chainId" }), 16);
    if (!p.__vantage) {
      p.__vantage = true;
      p.on?.("accountsChanged", a => { S.account = a[0]?.toLowerCase() || null; S.acct = null; S.balance = null; S.flow = { kind: "idle" }; refreshAccount().then(render); });
      p.on?.("chainChanged", c => { S.chainId = parseInt(c, 16); refreshAccount().then(render); });
    }
    try { localStorage.setItem("vantage.connected", "1"); } catch {}
    await refreshAccount(); render();
  } catch (e) { const i = txError(e); if (i.kind !== "rejected") toast("error", i.title, i.detail); }
}
export function disconnect() { S.account = null; S.balance = null; S.acct = null; S.flow = { kind: "idle" }; try { localStorage.removeItem("vantage.connected"); } catch {} render(); }
export async function ensureChain() {
  if (S.chainId === NET.id) return;
  try { await S.provider.request({ method: "wallet_switchEthereumChain", params: [{ chainId: hexChain }] }); }
  catch (e) {
    if (e?.code === 4902 || e?.data?.originalError?.code === 4902) {
      await S.provider.request({ method: "wallet_addEthereumChain", params: [{ chainId: hexChain, chainName: NET.name, nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 }, rpcUrls: [NET.rpc], ...(NET.explorer ? { blockExplorerUrls: [NET.explorer] } : {}) }] });
    } else throw e;
  }
  S.chainId = parseInt(await S.provider.request({ method: "eth_chainId" }), 16);
  if (S.chainId !== NET.id) throw Object.assign(new Error("Wallet is not on " + NET.name), { kind: "wrong-chain" });
}
