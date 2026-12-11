/* Contract ABI constants: selectors, event topic, custom error messages. */

/* Function selectors = first 4 bytes of keccak256(signature), precomputed.
   Regenerate with: forge inspect VantageTerritories methodIdentifiers */
export const SEL = {
  // VantageTerritories reads
  getState: "1865c57d", getAccount: "fbcbc0f1", getTerritories: "7313dc7d", getOutposts: "08769674", dropWeightTimes: "56188e52",
  quote: "ed1bd76c", priceUsdOf: "05c14577", feed: "37a7b7d8", startTime: "78e97925",
  presaleClaims: "81fbb011", FEE_BPS: "bf333f2c", PRICE_STEP_BPS: "e56afd01", owner: "8da5cb5b",
  // VantageTerritories writes
  acquire: "548b0de9", saveOutpost: "47745e12",
  withdrawEth: "a0ef91df", claimRewards: "372500ab",
  // owner actions
  transferOwnership: "f2fde38b", treasury: "61d027b3", setPaused: "16c38b3c", depositReward: "5ec2dc8d",
  startPresale: "04c98b2b", startSale: "0e3ab61d", endSale: "380d831b",
  // SponsorBoard
  admin: "f851a440", pricePerDay: "fd2b9cf1", ownersBps: "24993f7f", adCount: "9c89dcf3", getAds: "f1457557", credit: "d5d44d80", totalToOwners: "f38b0074", totalToAdmin: "179490b3",
  adRequest: "7914641f", adApprove: "b759f954", adReject: "b8adaa11", adCancel: "40e58ee5", adTakeDown: "86e63450", adWithdraw: "3ccfd60b", adSetTerms: "75abfede"
};
export const TOPIC_ACQUIRED = "0x62bab326094655f852df100cf999313e8ec2dbe08218e953bff994fa5c3acc7a";
export const ERRORS = {
  "41cc6b21": "Check the sector, the number of days (1 to 30) and the ad's name and message.",
  "788a686f": "The price changed while you were confirming. Check the new total and try again.",
  "7dc6505a": "That ad request has already been decided or withdrawn.",
  "03b5e413": "That ad isn't running.",
  "30cd7471": "Only the owner can do this.",
  "07cc321c": "The contract rejected these settings.",
  "3e817dc8": "You already own this territory.",
  dd64fc0c: "The price moved above your maximum while you were confirming. Review the new price and try again.",
  "949ce241": "The amount sent was below the current price.",
  "9e87fac8": "Acquisitions are paused on the contract right now.",
  "6f312cbd": "The presale hasn't started yet.",
  "1fbde445": "The presale has already been started.",
  "149cbefb": "This territory does not exist on the contract.",
  "6ad0eb62": "Takeovers open when the presale ends.",
  "17893c40": "This wallet has used all of its presale claims.",
  fd1ee349: "The ETH price feed is stale or invalid, so purchases can't be priced right now. Try again shortly.",
  d0d04f60: "There is nothing to withdraw.",
  "90b8ec18": "The ETH transfer failed.",
  ba9bd4d8: "Only the current owner of this territory can edit its outpost.",
  d88051b5: "The outpost name or message is too long.",
  ab143c06: "Blocked by the contract's reentrancy guard."
};
