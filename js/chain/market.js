/* Contract reads: market snapshot, token details and acquisition events. */
import { CONTRACT, DEPLOY_BLOCK, SPONSOR } from "../config.js";
import { SEL, TOPIC_ACQUIRED } from "./abi.js";
import { SECTOR_META, SECTOR_SIZE } from "../data/sectors.js";
import { W, call, callAt, pad, padAddr, rpc, text, wAddr, words } from "./rpc.js";

const TOTAL = SECTOR_META.length * SECTOR_SIZE;
const isZero = a => /^0x0{40}$/.test(a);

/* Values fixed at deployment are read once. */
let fixed = null;
async function readFixed() {
  if (fixed) return fixed;
  const [fee, step] = await Promise.all([SEL.FEE_BPS, SEL.PRICE_STEP_BPS].map(s => call(s)));
  return fixed = { feeBps: Number(W(words(fee)[0])), stepBps: Number(W(words(step)[0])) };
}

/* Territory prices are fixed in dollars (6 decimals); the contract converts them to ETH at purchase
   using its ETH/USD feed, so the same dollar price needs more or less ETH as ETH moves. */
const usdToWei = (usd, ethUsd) => ethUsd > 0n ? (usd * 10n ** 18n + ethUsd - 1n) / ethUsd : 0n;

export async function readMarket() {
  const f = await readFixed();
  const [own, st, list, outs, block] = await Promise.all([
    call(SEL.owner), call(SEL.getState), call(SEL.getTerritories, pad(0) + pad(TOTAL)), call(SEL.getOutposts, pad(0) + pad(TOTAL)),
    rpc("eth_getBlockByNumber", ["latest", false])
  ]);
  const s = words(st).map(W);
  const sponsors = SPONSOR ? await readSponsors().catch(() => null) : null;
  const ethUsd = s[2], priceUpdatedAt = Number(s[3]), maxPriceAge = Number(s[4]);
  const now = Number(BigInt(block.timestamp));
  const state = {
    startTime: Number(s[0]), activationTime: Number(s[1]), totalWeight: s[5], rewardPot: s[6], nextDrop: Number(s[7]),
    periodStart: Number(s[9]), dropWeightTime: s[10], saleEnd: Number(s[11] ?? 0n), hasSale: s.length > 11, started: s[0] !== 0n, now
  };
  const w = words(list), ow = words(outs), n = Number(W(w[1]));
  const territories = [];
  for (let id = 0; id < n; id++) {
    const b = 2 + id * 4, owner = wAddr(w[b]), owned = !isZero(owner), priceUsd = W(w[b + 1]), o = 2 + id * 5;
    territories.push({
      id, sectorId: Math.floor(id / SECTOR_SIZE), index: id % SECTOR_SIZE, owned, owner: owned ? owner : null,
      priceUsd, price: usdToWei(priceUsd, ethUsd), count: Number(W(w[b + 2])), last: Number(W(w[b + 3])),
      outpost: decodeOutpost(ow.slice(o, o + 5))
    });
  }
  const sectors = SECTOR_META.map((m, id) => ({ id, ...m, first: id * SECTOR_SIZE, count: SECTOR_SIZE }));
  const snap = {
    sponsors, source: "live", sectors, territories, feeBps: f.feeBps, stepBps: f.stepBps, paused: s[6] === 1n, state,
    owner: wAddr(words(own)[0]), ethUsd, priceUpdatedAt, maxPriceAge,
    priceStale: ethUsd === 0n || priceUpdatedAt > now || now - priceUpdatedAt > maxPriceAge
  };
  await readDropTimes(snap).catch(() => {});
  return snap;
}

/* Each wallet's holding time (weight x seconds) at the coming drop, if nothing changes. A wallet that
   lost its land earlier in the period still has some, so past buyers are asked about as well. */
export async function readDropTimes(snap) {
  const wallets = [...new Set([...snap.territories.filter(t => t.owned).map(t => t.owner), ...history.logs.map(e => e.buyer)].map(a => a.toLowerCase()))];
  const times = new Map();
  for (let i = 0; i < wallets.length; i += 200) {
    const part = wallets.slice(i, i + 200);
    const w = words(await call(SEL.dropWeightTimes, pad(32) + pad(part.length) + part.map(padAddr).join("")));
    part.forEach((a, k) => { const v = W(w[2 + k]); if (v > 0n) times.set(a, v); });
  }
  snap.dropTimes = times;
}

/* Outpost struct: style, name, then an 80-byte message across three words. */
function decodeOutpost(w) {
  const name = text(w[1]), message = text(w[2] + w[3] + w[4]), style = Number(W(w[0]));
  // An accent on its own counts. All zeros means nothing is saved (which also looks like plain Lime).
  return name || message || style ? { style, name, message } : null;
}

const num = (to, sel, args) => callAt(to, sel, args).then(h => W(words(h)[0]));
const adr = (to, sel) => callAt(to, sel).then(h => wAddr(words(h)[0]));

/* Paid sector billboards: the terms, and the newest 100 requests. */
const AD_STATUS = ["pending", "approved", "rejected", "cancelled", "takendown"];
async function readSponsors() {
  const [pricePerDay, ownersBps, count, toOwners, toAdmin] = await Promise.all([SEL.pricePerDay, SEL.ownersBps, SEL.adCount, SEL.totalToOwners, SEL.totalToAdmin].map(s => num(SPONSOR, s)));
  const admin = await adr(SPONSOR, SEL.admin);
  const first = count > 100n ? count - 100n : 0n, ads = [];
  if (count > 0n) {
    const w = words(await callAt(SPONSOR, SEL.getAds, pad(first) + pad(100))), n = Number(W(w[1]));
    for (let i = 0; i < n; i++) {
      const a = w.slice(2 + i * 12, 14 + i * 12);
      ads.push({ id: Number(first) + i, sponsor: wAddr(a[0]), sector: Number(W(a[1])), days: Number(W(a[2])), status: AD_STATUS[Number(W(a[3]))], ownersBps: Number(W(a[4])),
        start: Number(W(a[5])), end: Number(W(a[6])), paid: W(a[7]), name: text(a[8]), message: text(a[9] + a[10] + a[11]) });
    }
  }
  return { address: SPONSOR, admin, pricePerDay, ownersBps: Number(ownersBps), toOwners, toAdmin, ads };
}
/* What a wallet can withdraw from the sponsor board: refunds, or the admin's share. */
export const readSponsorCredit = account => num(SPONSOR, SEL.credit, padAddr(account));

/* Extra figures only the Admin page needs. */
export async function readAdmin() {
  const [treasury, eth, feed] = await Promise.all([call(SEL.treasury), rpc("eth_getBalance", [CONTRACT, "latest"]).then(BigInt), call(SEL.feed)]);
  return { treasury: wAddr(words(treasury)[0]), eth, feed: wAddr(words(feed)[0]) };
}

/* A founder is any wallet with a presale claim. The counter never goes down, so "yes" is permanent,
   and "no" is permanent once the presale is over. */
const founderCache = new Map();
export async function readFounders(wallets, presaleOver) {
  const todo = [...new Set(wallets.map(a => a.toLowerCase()))].filter(a => { const c = founderCache.get(a); return !c || (!c.yes && !c.final); });
  for (let i = 0; i < todo.length; i += 20)
    await Promise.all(todo.slice(i, i + 20).map(async a => founderCache.set(a, { yes: W(words(await call(SEL.presaleClaims, padAddr(a)))[0]) > 0n, final: presaleOver })));
  return new Map([...founderCache].map(([a, c]) => [a, c.yes]));
}

export async function readAccount(account) {
  const acct = await call(SEL.getAccount, padAddr(account));
  const v = words(acct).map(W);
  const sponsorCredit = SPONSOR ? await readSponsorCredit(account).catch(() => 0n) : 0n;
  return { sponsorCredit, weight: v[0], earned: v[1], ethCredit: v[2], presaleClaims: Number(v[3]), dropWeightTime: v[4] };
}

/* History is fetched once, then only new blocks. Robinhood Chain makes a block about every
   quarter second, so ranges are large and shrink only if the RPC refuses one. */
const OVERLAP = 100n; // re-read recent blocks in case they were reorganised
let span = 9000000n, history = { to: null, logs: [] }, scanning = null;
const stamps = new Map();

export function readEvents() {
  return scanning ||= scan().finally(() => scanning = null);
}
async function scan() {
  if (DEPLOY_BLOCK === null) throw new Error("Set CONFIG.deployBlock so activity can be read from the chain.");
  const head = BigInt(await rpc("eth_blockNumber"));
  let from = history.to === null || history.to - OVERLAP < DEPLOY_BLOCK ? DEPLOY_BLOCK : history.to - OVERLAP;
  const out = history.logs.filter(e => e.block < from);
  while (from <= head) {
    const to = from + span - 1n > head ? head : from + span - 1n;
    let logs;
    try { logs = await rpc("eth_getLogs", [{ address: CONTRACT, topics: [TOPIC_ACQUIRED], fromBlock: "0x" + from.toString(16), toBlock: "0x" + to.toString(16) }]); }
    catch (e) {
      if (span <= 1000n || !/range|span|limit|too (many|large)|more than/i.test(e.message)) throw e;
      span /= 4n; continue;
    }
    for (const l of logs) out.push(decodeAcquired(l));
    from = to + 1n;
  }
  out.sort((a, b) => a.block === b.block ? b.logIndex - a.logIndex : a.block > b.block ? -1 : 1);
  // Times are needed for the newest 120 events, and for everything in the past week.
  const latest = await rpc("eth_getBlockByNumber", ["0x" + head.toString(16), false]), weekAgo = Number(BigInt(latest.timestamp)) - 7 * 86400;
  for (let i = 0; i < out.length && i < 1500; i += 20) {
    const missing = [...new Set(out.slice(i, i + 20).map(e => e.block))].filter(bn => !stamps.has(bn));
    await Promise.all(missing.map(async bn => { const b = await rpc("eth_getBlockByNumber", ["0x" + bn.toString(16), false]); stamps.set(bn, Number(BigInt(b.timestamp))); }));
    if (i + 20 >= 120 && stamps.get(out[Math.min(out.length, i + 20) - 1].block) < weekAgo) break;
  }
  out.forEach(e => e.ts = stamps.get(e.block) ?? null);
  history = { to: head, logs: out };
  return out;
}

/* TerritoryAcquired: indexed id, buyer, previousOwner; data priceUsd, paid (wei), fee (wei), nextPriceUsd. */
export function decodeAcquired(l) {
  const d = words(l.data).map(W), prev = wAddr(l.topics[3].slice(2)), territoryId = Number(BigInt(l.topics[1]));
  return {
    territoryId, sectorId: Math.floor(territoryId / SECTOR_SIZE), buyer: wAddr(l.topics[2].slice(2)), previousOwner: isZero(prev) ? null : prev,
    inToken: false, priceUsd: d[0], paid: d[1], fee: d[2], nextPriceUsd: d[3],
    tx: l.transactionHash, block: BigInt(l.blockNumber), logIndex: Number(BigInt(l.logIndex)), ts: null
  };
}
