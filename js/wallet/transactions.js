/* Acquire, withdraw, outpost and faucet transaction flows. */
import { CONTRACT, LEGACY } from "../config.js";
import { LEGACY_SEL } from "../chain/legacy.js";
import { SEL, TOPIC_ACQUIRED } from "../chain/abi.js";
import { eq, parseUnits, utf8Hex, parsePercent } from "../lib/format.js";
import { W, call, pad, padAddr, rpc, words } from "../chain/rpc.js";
import { decodeAcquired, readAccount, readMarket } from "../chain/market.js";
import { S } from "../state.js";
import { refresh } from "../data/sync.js";
import { connect, ensureChain } from "./wallet.js";
import { txError } from "./errors.js";
import { toast } from "../ui/toast.js";
import { labelFor, txLink } from "../ui/components.js";
import { render } from "../render.js";

/* The amount sent (or approved) may exceed the quote by this much, so small
   price-feed moves don't revert. The contract only keeps the exact price. */
export const SLIPPAGE_BPS = 30n; // 0.3%

let flowRun = 0;
/** Invalidate any in-flight acquire flow so its late results are ignored. */
export function cancelFlow() { flowRun++; }

const hex = v => "0x" + v.toString(16);
const send = tx => S.provider.request({ method: "eth_sendTransaction", params: [{ from: S.account, ...tx }] });
async function estimate(tx) {
  const full = { from: S.account, ...tx };
  await rpc("eth_call", [full, "latest"]);
  return BigInt(await rpc("eth_estimateGas", [full]));
}

export async function prepareAcquire(id) {
  const run = ++flowRun, stale = () => run !== flowRun;
  if (!S.account) return connect();
  try {
    S.flow = { kind: "prep", id, stage: "network" }; render();
    await ensureChain(); if (stale()) return;
    S.flow = { kind: "prep", id, stage: "price" }; render();
    const snap = await readMarket();
    const [q, acct, bal, gp] = await Promise.all([call(SEL.quote, pad(id)), readAccount(S.account), rpc("eth_getBalance", [S.account, "latest"]), rpc("eth_gasPrice")]);
    if (stale()) return;
    S.snap = snap; S.acct = acct;
    const t = snap.territories[id]; if (!t) throw new Error("Territory not found on contract.");
    if (eq(t.owner, S.account)) { S.flow = { kind: "idle" }; render(); return; }
    const [usd, cost] = words(q).map(W), max = cost + (cost * SLIPPAGE_BPS) / 10000n;
    const balance = BigInt(bal), gasPrice = BigInt(gp);
    const tx = { to: CONTRACT, data: "0x" + SEL.acquire + pad(id) + pad(max), value: hex(max) };
    S.flow = { kind: "prep", id, stage: "simulate" }; render();
    let gas = 500000n;
    try { gas = await estimate(tx); } catch (e) { if (txError(e).kind !== "funds") throw e; }
    if (stale()) return;
    const gasCost = (gas * gasPrice * 12n) / 10n;
    S.flow = { kind: "review", id, usd, cost, max, tx, gas, balance, gasCost, prev: t.owner, fee: t.owner ? (cost * BigInt(snap.feeBps)) / 10000n : null, ok: balance >= max + gasCost };
    render();
  } catch (e) { if (!stale()) { S.flow = { kind: "failed", id, error: txError(e) }; render(); } }
}

export async function confirmAcquire() {
  const f = S.flow; if (f.kind !== "review") return;
  ++flowRun;
  const lbl = labelFor(f.id), base = { id: f.id };
  let hash = null, tid = null;
  try {
    await ensureChain();
    S.flow = { kind: "sign", ...base, step: "acquire" }; render();
    const gas = await estimate(f.tx).catch(e => { if (txError(e).kind === "funds") return f.gas; throw e; });
    hash = await send({ ...f.tx, gas: hex((gas * 13n) / 10n) });
    S.flow = { kind: "pending", ...base, step: "acquire", hash }; render();
    tid = toast("pending", "Acquiring " + lbl, txLink(hash), 0, tid);
    const r = await waitReceipt(hash);
    if (r.status !== "0x1") { S.flow = { kind: "failed", id: f.id, hash, error: { title: "Transaction reverted", detail: "It was mined but reverted. No territory was transferred; only gas was spent." } }; toast("error", "Transaction reverted", txLink(hash), 6000, tid); render(); return; }
    const log = r.logs?.find(l => eq(l.address, CONTRACT) && l.topics[0] === TOPIC_ACQUIRED);
    S.flow = { kind: "success", id: f.id, paid: log ? decodeAcquired(log).paid : f.cost, excess: log ? f.max - decodeAcquired(log).paid : 0n, hash, block: BigInt(r.blockNumber) };
    toast("success", lbl + " acquired", txLink(hash), 6000, tid);
    render(); await refresh();
  } catch (e) {
    const i = txError(e); S.flow = { kind: "failed", id: f.id, hash, error: i }; if (tid) toast("error", i.title, i.detail, 6000, tid); render();
  }
}

async function waitReceipt(hash) {
  const start = Date.now();
  while (Date.now() - start < 180000) {
    const r = await rpc("eth_getTransactionReceipt", [hash]).catch(() => null);
    if (r && r.blockNumber) return r;
    await new Promise(res => setTimeout(res, 2000));
  }
  throw new Error("Timed out waiting for confirmation. Check the explorer: the transaction may still confirm.");
}

/* One wallet transaction with a busy state in S.wd (one at a time). */
async function simpleTx(kind, tx, done) {
  if (S.wd.kind !== "idle") return false;
  let ok = false;
  try {
    S.wd = { kind: "sign", action: kind }; render();
    await ensureChain();
    const gas = await estimate(tx);
    const hash = await send({ ...tx, gas: hex((gas * 13n) / 10n) });
    S.wd = { kind: "pending", action: kind, hash }; render();
    const r = await waitReceipt(hash);
    if (r.status !== "0x1") throw new Error("The transaction reverted.");
    ok = true; toast("success", done, txLink(hash));
  } catch (e) {
    const i = txError(e);
    toast("error", i.title, i.detail);
  }
  S.wd = { kind: "idle" }; render();
  if (ok) await refresh();
  return ok;
}

/** kind: "withdrawEth" | "claimRewards" */
export function withdraw(kind) {
  const done = { withdrawEth: "ETH withdrawn", claimRewards: "Rewards claimed" }[kind];
  return done ? simpleTx(kind, { to: CONTRACT, data: "0x" + SEL[kind] }, done) : false;
}

/** The previous contract. kind: "withdrawEth" | "claimRewards" */
export function withdrawLegacy(kind) {
  const done = { withdrawEth: "ETH withdrawn from the old contract", claimRewards: "Rewards claimed from the old contract" }[kind];
  return done && LEGACY ? simpleTx("legacy" + kind, { to: LEGACY, data: "0x" + LEGACY_SEL[kind] }, done) : false;
}

export function saveOutpost(id, style, name, message) {
  let data;
  try { data = "0x" + SEL.saveOutpost + pad(id) + pad(style) + utf8Hex(name, 24, 32, "Name") + utf8Hex(message, 80, 96, "Message"); }
  catch (e) { toast("error", "Outpost not saved", e.message); return false; }
  return simpleTx("outpost", { to: CONTRACT, data }, "Outpost saved");
}

/* ── Sponsor billboards ── */
const toSponsor = (kind, data, done, value) => simpleTx(kind, { to: S.snap.sponsors.address, data: "0x" + data, ...(value ? { value: hex(value) } : {}) }, done);
/** Encodes an ad request, or explains what's wrong with it and returns null. */
export function adData(sector, days, name, message) {
  try {
    if (!name) throw new Error("Give your ad a name.");
    if (!/^\d+$/.test(days) || Number(days) < 1 || Number(days) > 30) throw new Error("Choose between 1 and 30 days.");
    return SEL.adRequest + pad(Number(sector)) + pad(Number(days)) + utf8Hex(name, 24, 32, "Name") + utf8Hex(message, 80, 96, "Message");
  } catch (e) { invalid(e); return null; }
}
export const requestAd = (data, cost) => toSponsor("sponsor", data, "Ad sent for review", cost);
export const decideAd = (kind, id) => toSponsor(kind + id, SEL[kind] + pad(id), { adApprove: "Ad approved", adReject: "Ad rejected and refunded", adCancel: "Request withdrawn", adTakeDown: "Ad taken down" }[kind]);
export const sponsorWithdraw = () => toSponsor("adWithdraw", SEL.adWithdraw, "Withdrawn from the sponsor board");
export function setAdTerms(priceText, percentValue) {
  let price, bps;
  try { price = parseUnits(priceText, 18, "the daily price"); bps = parsePercent(percentValue); if (price === 0n) throw new Error("The price must be above zero."); if (bps < 3000) throw new Error("Territory owners must get at least 30%."); } catch (e) { return invalid(e); }
  return toSponsor("adTerms", SEL.adSetTerms + pad(price) + pad(bps), "Sponsor terms updated");
}

/* ── Owner actions ── */
const toGame = (kind, args, done) => simpleTx(kind, { to: CONTRACT, data: "0x" + SEL[args[0]] + args.slice(1).map(pad).join("") }, done);
export const transferOwnership = to => simpleTx("transfer", { to: CONTRACT, data: "0x" + SEL.transferOwnership + padAddr(to) }, "Ownership transferred");
export const setPaused = value => toGame("pause", ["setPaused", value ? 1 : 0], value ? "Acquisitions paused" : "Acquisitions resumed");
function invalid(e) { toast("error", "Check the value", e.message); return false; }
/** Owner only. Opens the presale now; takeovers open when it ends. */
export const startPresale = () => toGame("startPresale", ["startPresale"], "Presale started");
/** Owner only. Unclaimed territories cost the presale price for this many hours. */
export function startSale(hoursText) {
  const h = Number(hoursText);
  if (!/^\d+(\.\d+)?$/.test(String(hoursText).trim()) || !(h >= 1 / 60 && h <= 720)) return invalid(new Error("Enter a length between 1 minute and 30 days (0.02 to 720 hours)."));
  return toGame("sale", ["startSale", Math.round(h * 3600)], "Sale started");
}
export const endSale = () => toGame("sale", ["endSale"], "Sale ended");
/** Open to anyone: adds ETH to the next drop for territory owners. */
export async function depositRewards(textAmount) {
  let amount;
  try { amount = parseUnits(textAmount, 18, "an amount"); if (amount === 0n) throw new Error("Enter an amount above zero."); } catch (e) { return invalid(e); }
  return simpleTx("deposit", { to: CONTRACT, data: "0x" + SEL.depositReward, value: hex(amount) }, "ETH added to the next drop");
}
