/* Contract ABI constants: selectors, event topic, custom error messages. */

/* Function selectors = first 4 bytes of keccak256(signature), precomputed.
   Regenerate with: forge inspect VantageTerritories methodIdentifiers */
export const SEL = {
  // VantageTerritories reads
  getState: "1865c57d", getAccount: "fbcbc0f1", getTerritories: "7313dc7d", getOutposts: "08769674",
  quote: "ed1bd76c", token: "fc0c546a", priceSource: "20531bc9", maxPriceAge: "1584410a",
  presaleClaims: "81fbb011", FEE_BPS: "bf333f2c", PRICE_STEP_BPS: "e56afd01", owner: "8da5cb5b",
  // VantageTerritories writes
  acquireWithEth: "2dcef7e7", acquireWithToken: "2830a30e", saveOutpost: "47745e12",
  withdrawEth: "a0ef91df", withdrawToken: "ca628c78", claimRewards: "372500ab",
  // owner actions (checkpoint is open to anyone)
  transferOwnership: "f2fde38b", treasury: "61d027b3", setPaused: "16c38b3c", depositReward: "1e2720ff", withdrawBuyback: "ada98ab2", checkpoint: "c2c4c5c1",
  // price source, ERC-20 and the testnet token faucet
  setPrices: "05fefda7",
  prices: "d3419bf3", totalSupply: "18160ddd", symbol: "95d89b41", balanceOf: "70a08231", allowance: "dd62ed3e",
  approve: "095ea7b3", faucet: "de5f72fd"
};
export const TOPIC_ACQUIRED = "0x411ccb252b02b31f51ba2fb1a6462d7cc05225e8569a63aa047b97f52e348a2d";
export const ERRORS = {
  "30cd7471": "Only the owner can do this.",
  "07cc321c": "The contract rejected these settings.",
  "3e817dc8": "You already own this territory.",
  dd64fc0c: "The price moved above your maximum while you were confirming. Review the new price and try again.",
  "949ce241": "The amount sent was below the current price.",
  "9e87fac8": "Acquisitions are paused on the contract right now.",
  "6f312cbd": "The sale hasn't started yet.",
  "149cbefb": "This territory does not exist on the contract.",
  "6ad0eb62": "Takeovers open when the presale ends.",
  "17893c40": "This wallet has used all of its presale claims.",
  fd1ee349: "The contract's price feed is stale or invalid, so purchases can't be priced right now.",
  d0d04f60: "There is nothing to withdraw.",
  "90b8ec18": "The token or ETH transfer failed.",
  ba9bd4d8: "Only the current owner of this territory can edit its outpost.",
  d88051b5: "The outpost name or message is too long.",
  ab143c06: "Blocked by the contract's reentrancy guard."
};
