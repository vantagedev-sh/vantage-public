# VANTAGE — modular source

The original single-file `index2.html` split into plain ES modules and separate stylesheets.
No framework, no build step, no dependencies. Behaviour and look are unchanged.

## Run it

ES modules don't load from `file://`, so serve the folder over HTTP:

```sh
npx serve .            # or: python3 -m http.server
```

Any static host (Vercel, Netlify, GitHub Pages, S3) works as-is.

## Go live

Edit **`js/config.js`** only: set `contract` and `deployBlock` (and optionally `rpcUrl`, `network`, `social`).

## How the game works

- Territories are bought with **ETH**, but prices are fixed in **US dollars**: the contract converts the
  dollar price to ETH at purchase using an ETH/USD feed (Chainlink's `AggregatorV3` interface). Presale:
  Standard $2, Prime $3, Core $4. After the presale unclaimed territories cost double. Every sale raises
  that territory's price 20%. A stale or invalid feed pauses buying (`maxPriceAge`).
- Feeds: use Chainlink's ETH/USD feed if one exists on the chain, otherwise deploy `KeeperPriceFeed`
  (a bot pushes the price, limited to 5% per update). `DeployTestnet` deploys a hand-set test feed;
  `DeployMainnet` takes `FEED` (or deploys a `KeeperPriceFeed`).
- Holder rewards (4% of each takeover price) are paid in **ETH** at the daily 02:00 UTC drop.
- **The presale starts only when the owner presses Start presale** on the Admin page (Controls tab),
  which calls `startPresale()` once. Nothing can be bought before that.
- `boostBps` / `setBooster` are a dormant hook for a later VANTAGE-token gacha. Nothing uses them yet.
- `SponsorBoard` sells sector banners for ETH; set `sponsorBoard` in `js/config.js` to enable it. Its
  owners' share is added to the daily ETH drop. An empty `sponsorBoard` hides sponsor features.
- Mainnet still needs an audit, an ETH/USD feed address and legal advice.

## Test on a local chain

The contracts are in `contracts/` (Foundry). From that folder:

```sh
anvil                                   # chain 31337 on http://127.0.0.1:8545
# in a second terminal, using one of the accounts anvil lists:
forge script script/DeployTestnet.s.sol --rpc-url http://127.0.0.1:8545 --broadcast --unlocked --sender <account>
```

Then set `network: "local"`, `contract` (the `VantageTerritories` address) and
`deployBlock` in `js/config.js`, import an anvil test key into a separate wallet
profile, and serve the site. **Revert the config before publishing.**

The presale lasts 2 days by default. Set `PRESALE_SECONDS` before deploying to
shorten it, or move anvil's clock: `cast rpc evm_increaseTime 172800`, then
`cast rpc evm_mine`. After deploying, press **Start presale** on the Admin page, or run
`cast send <game> "startPresale()"`. Set `ETH_USD` (whole dollars) for the test feed's starting price.

## Publish

Upload only `index.html`, `css/` and `js/`. Keep `contracts/` out of the public site.

## Layout

```
index.html                 Shell: <head>, #root, #toasts, one <script type="module">
css/
  base.css                 Design tokens (:root vars), reset, utility classes
  components.css           Buttons, badges, panels, tables, skeletons
  site.css                 Marketing site (nav, hero, sections, footer, hero window)
  territory.css            Territory tile grid, legend, tooltip
  cube.css                 3D territory cube and tile hover lift
  landing.css              Landing page effects, ticker and buying console
  app.css                  App shell, side nav, top bar, map page, detail panel
  toasts.css               Toast notifications
  docs.css                 Documentation page
  responsive.css           Breakpoints (loaded last)
js/
  main.js                  Entry: first render, 20s polling, wallet auto-reconnect
  config.js                CONFIG + resolved NET, RPC_URL, CONTRACT, LIVE
  state.js                 The single shared state object `S`
  router.js                Hash router (route, go) and app NAV items
  render.js                Picks and renders the page for the current route
  events.js                Delegated click/key/hover/resize/hashchange handlers
  lib/format.js            Pure helpers: fmtEth, short, ago, pct, esc, eq …
  chain/
    abi.js                 Function selectors, event topic, custom error messages
    rpc.js                 JSON-RPC transport + ABI word decoding
    market.js              Contract reads: readMarket, readEvents
  data/
    sectors.js             Static sector metadata
    preview.js             Deterministic sample data (preview mode)
    stats.js               Derived stats: sectorStats, leaderboard, portfolio
    sync.js                refresh / refreshAccount (chain -> state)
  wallet/
    wallet.js              EIP-6963 discovery, connect, disconnect, ensureChain
    errors.js              Wallet/RPC error -> user message
    transactions.js        Acquire, withdraw, outpost and faucet flows (receipt-confirmed)
  ui/
    components.js          Small HTML helpers: wordmark, addr, srcTag, stat, empty …
    grid.js                Territory grid renderer
    toast.js               toast()
    effects.js             Nav background on scroll, reveal-on-scroll
  pages/
    site/                  layout (nav + footer), home, docs, notFound
    app/                   shell, shared, sale, outpost, admin, calculator, adminParts, rewardsAdmin, sponsors, sponsorAdmin, profile, competition, overview, map, sectors,
                           leaderboard, portfolio, activity
```

## Dependency direction

`config / lib` → `chain / data` → `state` → `wallet` → `ui` → `pages` → `render` → `events` → `main`.
Lower layers never import pages. The one intentional cycle is that actions
(`data/sync`, `wallet/*`) call `render()` after updating state; it is only
used at call time, so module load order is safe.

## Changes beyond moving code

- Cross-module counters became functions: `cancelFlow()` (wallet/transactions.js)
  replaces `flowRun++`, and `stopHero()` (pages/site/home.js) replaces clearing
  `heroTimer` from the renderer.
- The Deployment section of the docs page now points to `js/config.js` instead
  of "the top of the script".

## License

MIT. See [LICENSE](LICENSE).
