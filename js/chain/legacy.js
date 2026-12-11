/* The previous contract: what a wallet can still take out of it. */
import { LEGACY } from "../config.js";
import { W, callAt, pad, padAddr, rpc, words } from "./rpc.js";

const SEL = { ethCredit: "cb75b24f", earned: "008cc262", withdrawEth: "a0ef91df", claimRewards: "372500ab" };
export const LEGACY_SEL = SEL;

export async function readLegacy(account) {
  const [c, e] = await Promise.all([callAt(LEGACY, SEL.ethCredit, padAddr(account)), callAt(LEGACY, SEL.earned, padAddr(account))]);
  return { account, credit: W(words(c)[0]), earned: W(words(e)[0]) };
}

/* The previous contract's reward pot and who shares it. The wallets come from its acquisition history, because a
   wallet that lost its land earlier in the period is still paid for the time it held it. */
const OLD_DEPLOY_BLOCK = 133940958;
const TOPIC_ACQUIRED = "0x62bab326094655f852df100cf999313e8ec2dbe08218e953bff994fa5c3acc7a";
export async function readLegacyPot() {
  const [st, latest, head] = await Promise.all([callAt(LEGACY, "1865c57d"), rpc("eth_getBlockByNumber", ["latest", false]), rpc("eth_blockNumber")]);
  const s = words(st).map(W), now = Number(BigInt(latest.timestamp));
  const pot = s[6], nextDrop = Number(s[7]), total = s[10], dropped = nextDrop !== 0 && now >= nextDrop;
  const wallets = new Set();
  for (let f = OLD_DEPLOY_BLOCK; f <= Number(BigInt(head)); f += 50000) {
    const logs = await rpc("eth_getLogs", [{ address: LEGACY, topics: [TOPIC_ACQUIRED], fromBlock: "0x" + f.toString(16), toBlock: "0x" + Math.min(f + 49999, Number(BigInt(head))).toString(16) }]);
    for (const l of logs) for (const i of [2, 3]) { const a = "0x" + l.topics[i].slice(26); if (!/^0x0{40}$/.test(a)) wallets.add(a); }
  }
  const list = [...wallets], rows = [];
  for (let i = 0; i < list.length; i += 100) {
    const part = list.slice(i, i + 100);
    const times = words(await callAt(LEGACY, "56188e52", pad(32) + pad(part.length) + part.map(padAddr).join(""))).slice(2).map(W);
    const earnedNow = await Promise.all(part.map(a => callAt(LEGACY, SEL.earned, padAddr(a)).then(r => W(words(r)[0]))));
    part.forEach((a, k) => rows.push({ wallet: a, weightTime: times[k], earned: earnedNow[k] }));
  }
  return { at: Date.now(), pot, nextDrop, total, dropped, rows };
}
