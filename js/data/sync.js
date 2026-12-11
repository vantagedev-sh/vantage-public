/* Refreshes on-chain data into state. */
import { LEGACY, LIVE } from "../config.js";
import { readLegacy, readLegacyPot } from "../chain/legacy.js";
import { rpc } from "../chain/rpc.js";
import { readAccount, readAdmin, readDropTimes, readEvents, readFounders, readMarket } from "../chain/market.js";
import { S } from "../state.js";
import { render } from "../render.js";
import { toast } from "../ui/toast.js";
import { fmtEth } from "../lib/format.js";

export async function refresh() {
  if (!LIVE) return;
  try { S.snap = await readMarket(); S.snapErr = null; } catch (e) { S.snapErr = e; }
  S.loading = false; render();
  try { S.events = await readEvents(); S.evErr = null; } catch (e) { S.evErr = e; }
  S.evLoading = false;
  // History can name wallets that no longer hold land but still share the next drop.
  if (S.snap) try { await readDropTimes(S.snap); } catch {}
  // Everyone who ever bought, plus the connected wallet and any profile being viewed.
  if (S.snap) try { S.founders = await readFounders([...S.events.map(e => e.buyer), ...(S.account ? [S.account] : []), ...(location.hash.match(/0x[0-9a-fA-F]{40}/g) || [])], S.snap.state.now >= S.snap.state.activationTime); } catch {}
  if (LEGACY && (!S.legacyPot || Date.now() - S.legacyPot.at > 60000)) try { S.legacyPot = await readLegacyPot(); } catch {}
  await refreshAccount();
  render();
}
async function refreshAdmin() {
  const sn = S.snap, mine = a => !!a && !!S.account && a.toLowerCase() === S.account.toLowerCase();
  if (!sn || !(mine(sn.owner) || mine(sn.priceOwner))) return;
  try { S.adminData = await readAdmin(sn); } catch {}
}
export async function refreshAccount() {
  if (!S.account) return;
  try { S.balance = BigInt(await rpc("eth_getBalance", [S.account, "latest"])); } catch {}
  if (LIVE && S.snap) try {
    const account = S.account, a = await readAccount(account);
    if (account === S.account) {
      // Let the owner know when ETH arrives while they have the site open (for example after a takeover).
      const before = S.creditSeen?.account === account ? S.creditSeen.value : null;
      if (before !== null && a.ethCredit > before) toast("success", "ETH is ready to withdraw", fmtEth(a.ethCredit, 6) + " ETH is waiting for you. Press Withdraw ETH at the top of the page.", 9000);
      S.creditSeen = { account, value: a.ethCredit };
      S.acct = a;
    }
  } catch {}
  if (LEGACY) try { const account = S.account, l = await readLegacy(account); if (account === S.account) S.legacy = l; } catch {}
  if (LIVE) await refreshAdmin();
}
