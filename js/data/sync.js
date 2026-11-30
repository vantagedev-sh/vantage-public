/* Refreshes on-chain data into state. */
import { LIVE } from "../config.js";
import { rpc } from "../chain/rpc.js";
import { readAccount, readAdmin, readDropTimes, readEvents, readFounders, readMarket } from "../chain/market.js";
import { S } from "../state.js";
import { render } from "../render.js";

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
    const account = S.account, a = await readAccount(account, S.snap.token);
    if (account === S.account) S.acct = a;
  } catch {}
  if (LIVE) await refreshAdmin();
}
