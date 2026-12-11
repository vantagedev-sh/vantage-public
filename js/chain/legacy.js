/* The previous contract: what a wallet can still take out of it. */
import { LEGACY } from "../config.js";
import { W, callAt, padAddr, words } from "./rpc.js";

const SEL = { ethCredit: "cb75b24f", earned: "008cc262", withdrawEth: "a0ef91df", claimRewards: "372500ab" };
export const LEGACY_SEL = SEL;

export async function readLegacy(account) {
  const [c, e] = await Promise.all([callAt(LEGACY, SEL.ethCredit, padAddr(account)), callAt(LEGACY, SEL.earned, padAddr(account))]);
  return { account, credit: W(words(c)[0]), earned: W(words(e)[0]) };
}
