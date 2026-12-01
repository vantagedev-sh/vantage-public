/* Acquire, withdraw, outpost and faucet transaction flows. */
import { CONTRACT } from "../config.js";
import { SEL, TOPIC_ACQUIRED } from "../chain/abi.js";
import { eq, parseUnits, utf8Hex, parsePercent } from "../lib/format.js";
import { W, callAt, pad, padAddr, rpc, wAddr, words } from "../chain/rpc.js";
import { call } from "../chain/rpc.js";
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
export const SLIPPAGE_BPS = 100n;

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
  const currency = S.currency;
  try {
    S.flow = { kind: "prep", id, stage: "network" }; render();
    await ensureChain(); if (stale()) return;
    S.flow = { kind: "prep", id, stage: "price" }; render();
    const snap = await readMarket();
    const [q, acct, bal, gp] = await Promise.all([call(SEL.quote, pad(id)), readAccount(S.account, snap.token), rpc("eth_getBalance", [S.account, "latest"]), rpc("eth_gasPrice")]);
    if (stale()) return;
    S.snap = snap; S.acct = acct;
    const t = snap.territories[id]; if (!t) throw new Error("Territory not found on contract.");
    if (eq(t.owner, S.account)) { S.flow = { kind: "idle" }; render(); return; }
    const [usd, weiCost, tokenCost] = words(q).map(W), inToken = currency === "token";
    const cost = inToken ? tokenCost : weiCost, max = cost + (cost * SLIPPAGE_BPS) / 10000n;
    const balance = BigInt(bal), gasPrice = BigInt(gp);
    let needsApproval = false;
    if (inToken) needsApproval = W(words(await callAt(snap.token, SEL.allowance, padAddr(S.account) + padAddr(CONTRACT)))[0]) < cost;
    const tx = inToken
      ? { to: CONTRACT, data: "0x" + SEL.acquireWithToken + pad(id) + pad(max) }
      : { to: CONTRACT, data: "0x" + SEL.acquireWithEth + pad(id) + pad(max), value: hex(max) };
    S.flow = { kind: "prep", id, stage: "simulate" }; render();
    let gas = 500000n;
    // A token purchase can only be simulated once the allowance exists.
    if (!needsApproval && (!inToken || acct.tokenBalance >= cost)) {
      try { gas = await estimate(tx); } catch (e) { if (txError(e).kind !== "funds") throw e; }
    }
    if (stale()) return;
    const gasCost = (gas * gasPrice * 12n) / 10n;
    const shortToken = inToken && acct.tokenBalance < cost;
    const shortEth = balance < (inToken ? gasCost : max + gasCost);
    S.flow = { kind: "review", id, currency, inToken, usd, cost, max, tx, gas, needsApproval, balance, tokenBalance: acct.tokenBalance, gasCost, prev: t.owner, fee: t.owner ? (cost * BigInt(snap.feeBps)) / 10000n : null, ok: !shortToken && !shortEth, shortToken };
    render();
  } catch (e) { if (!stale()) { S.flow = { kind: "failed", id, error: txError(e) }; render(); } }
}

export async function confirmAcquire() {
  const f = S.flow; if (f.kind !== "review") return;
  ++flowRun;
  const lbl = labelFor(f.id), base = { id: f.id, inToken: f.inToken, needsApproval: f.needsApproval };
  let hash = null, tid = null;
  try {
    await ensureChain();
    if (f.needsApproval) {
      S.flow = { kind: "sign", ...base, step: "approve" }; render();
      hash = await send({ to: S.snap.token, data: "0x" + SEL.approve + padAddr(CONTRACT) + pad(f.max) });
      S.flow = { kind: "pending", ...base, step: "approve", hash }; render();
      tid = toast("pending", "Approving " + S.snap.symbol, txLink(hash), 0);
      const a = await waitReceipt(hash);
      if (a.status !== "0x1") throw new Error("The approval was mined but reverted. Nothing was transferred.");
      hash = null;
    }
    S.flow = { kind: "sign", ...base, step: "acquire" }; render();
    const gas = await estimate(f.tx).catch(e => { if (txError(e).kind === "funds") return f.gas; throw e; });
    hash = await send({ ...f.tx, gas: hex((gas * 13n) / 10n) });
    S.flow = { kind: "pending", ...base, step: "acquire", hash }; render();
    tid = toast("pending", "Acquiring " + lbl, txLink(hash), 0, tid);
    const r = await waitReceipt(hash);
    if (r.status !== "0x1") { S.flow = { kind: "failed", id: f.id, hash, error: { title: "Transaction reverted", detail: "It was mined but reverted. No territory was transferred; only gas was spent." } }; toast("error", "Transaction reverted", txLink(hash), 6000, tid); render(); return; }
    const log = r.logs?.find(l => eq(l.address, CONTRACT) && l.topics[0] === TOPIC_ACQUIRED);
    S.flow = { kind: "success", id: f.id, inToken: f.inToken, paid: log ? decodeAcquired(log).paid : f.cost, excess: log && !f.inToken ? f.max - decodeAcquired(log).paid : 0n, hash, block: BigInt(r.blockNumber) };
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
    // The faucet's only revert is its once-a-day cooldown.
    toast("error", i.title, kind === "faucet" && i.kind === "reverted" ? "The test faucet works once every 24 hours per wallet." : i.detail);
  }
  S.wd = { kind: "idle" }; render();
  if (ok) await refresh();
  return ok;
}

/** kind: "withdrawEth" | "withdrawToken" | "claimRewards" */
export function withdraw(kind) {
  const done = { withdrawEth: "ETH withdrawn", withdrawToken: "Token proceeds withdrawn", claimRewards: "Rewards claimed" }[kind];
  return done ? simpleTx(kind, { to: CONTRACT, data: "0x" + SEL[kind] }, done) : false;
}
export const faucet = () => simpleTx("faucet", { to: S.snap.token, data: "0x" + SEL.faucet }, "Test tokens received");

export function saveOutpost(id, style, name, message) {
  let data;
  try { data = "0x" + SEL.saveOutpost + pad(id) + pad(style) + utf8Hex(name, 24, 32, "Name") + utf8Hex(message, 80, 96, "Message"); }
  catch (e) { toast("error", "Outpost not saved", e.message); return false; }
  return simpleTx("outpost", { to: CONTRACT, data }, "Outpost saved");
}

/* ── Takeover rewards: holders' ETH becomes VANTAGE for the next drop ── */
export const setRewarder = () => simpleTx("setRewarder", { to: CONTRACT, data: "0x" + SEL.setRewarder + padAddr(S.snap.router.address) }, "Reward contract approved");
export async function buyRewards(ethText, minText) {
  const r = S.snap.router;
  let amount, min;
  try {
    amount = parseUnits(ethText, 18, "the ETH amount");
    if (amount > r.holderAvailable) throw new Error("That is more than is set aside for owner rewards.");
    if (String(minText || "").trim()) min = parseUnits(minText, 18, "the minimum");
  } catch (e) { return invalid(e); }
  if (min === undefined) {
    if (!r.quoteable) return invalid(new Error("Enter the minimum number of tokens to accept."));
    // A fresh quote, minus 1% room for the price to move.
    try { min = W(words(await callAt(r.buyer, SEL.amountFor, pad(amount)))[0]) * 99n / 100n; } catch (e) { return invalid(new Error(txError(e).detail)); }
  }
  return simpleTx("buy", { to: r.address, data: "0x" + SEL.buyAndReward + pad(amount) + pad(min) }, "Rewards bought and deposited");
}
/** Sends exactly this ETH to buy rewards for owners. Resolves the quote used for the confirmation. */
export async function quoteDeposit(ethText) {
  let value;
  try { value = parseUnits(ethText, 18, "the ETH amount"); } catch (e) { return invalid(e) || null; }
  const r = S.snap.router;
  if (!r.quoteable) return invalid(new Error("The token buyer can't give a quote, so no safe minimum can be set.")) || null;
  try {
    if (BigInt(await rpc("eth_getBalance", [S.account, "latest"])) < value) return invalid(new Error("Your wallet doesn't hold that much ETH.")) || null;
    const tokens = W(words(await callAt(r.buyer, SEL.amountFor, pad(value)))[0]);
    return { value, tokens, min: tokens * 99n / 100n };
  } catch (e) { return invalid(new Error(txError(e).detail)) || null; }
}
export const depositEthRewards = ({ value, min }) => simpleTx("direct", { to: S.snap.router.address, data: "0x" + SEL.depositAndReward + pad(min), value: hex(value) }, "Rewards added to the next drop");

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
/** Open to anyone: samples the market cap, which can unlock a price level. */
export const checkpoint = () => toGame("checkpoint", ["checkpoint"], "Market cap checked");

function invalid(e) { toast("error", "Check the value", e.message); return false; }
export async function depositRewards(textAmount) {
  let amount;
  try { amount = parseUnits(textAmount, 18, "an amount"); } catch (e) { return invalid(e); }
  try {
    const [bal, allowed] = await Promise.all([callAt(S.snap.token, SEL.balanceOf, padAddr(S.account)), callAt(S.snap.token, SEL.allowance, padAddr(S.account) + padAddr(CONTRACT))]);
    if (W(words(bal)[0]) < amount) return invalid(new Error("Your wallet doesn't hold that many tokens."));
    if (W(words(allowed)[0]) < amount && !await simpleTx("deposit", { to: S.snap.token, data: "0x" + SEL.approve + padAddr(CONTRACT) + pad(amount) }, "Deposit approved")) return false;
  } catch (e) { return invalid(new Error(txError(e).detail)); }
  return toGame("deposit", ["depositReward", amount], "Rewards deposited");
}
/** Open to anyone: delivers holder ETH that is still waiting in the game. */
export const flushHolderEth = () => toGame("flush", ["flushHolderEth"], "Takeover rewards delivered");
export async function setTestPrices(ethText, tokenText) {
  let eth, token;
  try { eth = parseUnits(ethText, 6, "the ETH price"); token = parseUnits(tokenText, 18, "the token price"); } catch (e) { return invalid(e); }
  const source = wAddr(words(await call(SEL.priceSource))[0]);
  return simpleTx("prices", { to: source, data: "0x" + SEL.setPrices + pad(eth) + pad(token) }, "Prices updated");
}
