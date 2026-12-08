# CloakPay

**Private payment links over the SODAX API and Cloak.** Send one link. Your payer pays with whatever they hold, on any of 22 networks. You get exact USDC in your private [Cloak](https://cloak.ag) balance, and nothing on-chain ties the payment to your wallet.

**Live:** [cloakpay-mu.vercel.app](https://cloakpay-mu.vercel.app) · **Try the whole flow without a wallet:** [cloakpay-mu.vercel.app/?showcase=1](https://cloakpay-mu.vercel.app/?showcase=1)

![CloakPay home page: "Get paid. Keep your wallet to yourself." with a payment request slip on a guilloche rosette](docs/images/hero.png)

> Mainnet code that moves real money. The first end-to-end mainnet payment and shield has not been run yet (see [Status](#status)). Test with small amounts.

---

## Contents

- [What it is](#what-it-is)
- [The idea: a security envelope](#the-idea-a-security-envelope)
- [How a payment flows](#how-a-payment-flows)
- [Built on the SODAX HTTP API](#built-on-the-sodax-http-api)
  - [1. A keyed, locked-down proxy](#1-a-keyed-locked-down-proxy)
  - [2. Pricing backwards with `exact_input`](#2-pricing-backwards-with-exact_input)
  - [3. One signing seam for 22 networks](#3-one-signing-seam-for-22-networks)
  - [4. Settlement the browser can't fake](#4-settlement-the-browser-cant-fake)
  - [5. Pricing SOL with the same API](#5-pricing-sol-with-the-same-api)
- [The privacy side: Cloak](#the-privacy-side-cloak)
- [Fees: the payer covers the shielding, at cost](#fees-the-payer-covers-the-shielding-at-cost)
- [The design](#the-design)
- [Showcase mode](#showcase-mode)
- [Networks](#networks)
- [What made it easy](#what-made-it-easy)
- [Tips for builders](#tips-for-builders)
- [Where the code is](#where-the-code-is)
- [Run it](#run-it)
- [Status](#status)
- [Stack](#stack)

---

## What it is

A payment link with a private recipient. The receiver sets an amount and a note and gets a URL. Whoever opens it pays from EVM, Solana, Sui, Stellar, XRP Ledger, NEAR, Stacks, Injective or ICON, in any token the SODAX API can route. The receiver gets **exactly** the amount they asked for in USDC on Solana, then shields it into their private Cloak balance.

Four surfaces:

| Who | Page | What happens |
|---|---|---|
| Receiver | `/create` | Opens their Cloak account with one signed message, sets an amount and a note, gets a link. The browser derives a fresh one-time receiving address for it. |
| Payer | `/p/[id]` | Picks a network and token, sees a live SODAX quote, signs one transaction in their own wallet, watches it settle. |
| Receiver | `/dashboard` | Finds every paid link on-chain and shields each one into their private balance, in the browser. |
| Everyone | `/` | The landing page, with live numbers from the SODAX API. |

Nobody signs up. CloakPay never holds funds, never sees the receiver's wallet address, and takes no fee.

| Create a link | Send it |
|---|---|
| ![New payment link form with 420 USDC and a note](docs/images/create.png) | ![Link created, with copy button](docs/images/created.png) |

---

## The idea: a security envelope

Blockchains show everything. A normal payment link publishes your wallet, and anyone who pays you can then read your whole balance and history.

Banks solved a version of this a century ago. The inside of a security envelope is printed with a dense blue pattern so nobody can read the contents through the paper. **The amount is printed on the outside; who it's for is sealed inside.** CloakPay is that envelope:

- **Printed on the outside (public):** the payer's transaction, the amount in USDC, a one-time Solana address receiving it, and that address depositing into Cloak's pool.
- **Sealed inside (private):** that the one-time address is yours, your wallet and everything it holds, your private balance, and where the money goes next.

![The envelope cut open: what anyone can see vs what stays sealed](docs/images/cutaway.png)

The whole visual system comes from that one object (see [The design](#the-design)).

---

## How a payment flows

```mermaid
sequenceDiagram
    autonumber
    participant R as Receiver (browser)
    participant CP as CloakPay server
    participant P as Payer (any network)
    participant S as SODAX API + solver
    participant Sol as Solana
    participant C as Cloak pool

    R->>R: Sign Cloak's account message → spend key (never leaves the tab)
    R->>R: Derive one-time address R_i = HMAC(spend key, i)
    R->>CP: POST /api/links {amount, memo, R_i}
    CP-->>R: /p/{id}
    P->>S: quote → allowance → approve → intents (via /api/sodax proxy)
    P->>P: Sign + broadcast on the source network
    P->>S: submit-tx, poll submit-tx/status
    S->>Sol: Solver delivers exact USDC (+ privacy fee) to R_i
    P->>CP: settle: server re-checks status + intent before marking paid
    R->>Sol: Scan R_0…R_n, find the paid one
    R->>CP: GET /api/gas/fee?address=R_i → signed fee ticket
    R->>CP: POST /api/gas → one tx: SOL to R_i's accounts + USDC fee back
    R->>Sol: R_i co-signs and sends it
    R->>C: depositFromDerivedKey(R_i → receiver's private note)
```

The receiver's main wallet never touches `R_i`. On-chain, the payment and the shield look like "someone paid a fresh address, and that address deposited into Cloak."

---

## Built on the SODAX HTTP API

Everything that moves money goes through the **SODAX Swaps HTTP API** (`https://api.sodax.com/v1/swaps`) with a server-side `x-api-key`. `@sodax/sdk` is not a dependency. The only SODAX packages are `@sodax/wallet-sdk-react` and `@sodax/types`, used to connect wallets and to sign the raw transactions the API builds.

The full payer flow, from `lib/pay.ts`:

```
1. POST /quote              exact_input, probed until the output lands on the invoice
2. POST /allowance/check    EVM ERC-20 and Stellar
   POST /approve            { tx, resetTx? } when the allowance is short
3. POST /intents            { tx, intent, relayData }: tx is unsigned
4. the payer's wallet signs and broadcasts tx on the source network
5. POST /submit-tx          the backend relays, posts execution and notifies the solver
6. GET  /submit-tx/status   poll until solved | failed
```

Step 4 is the only place a wallet library is involved.

### 1. A keyed, locked-down proxy

The browser never sees the API key. It calls `/api/sodax/<path>`, and `app/api/sodax/[...path]/route.ts` forwards to the API with the key added. Only the endpoints checkout needs are forwarded, and **every request that builds or prices a trade must end in USDC on Solana**, so the proxy can't become a free keyed SODAX endpoint for anyone who finds it:

```ts
const POST_PATHS = new Set([
  'quote', 'allowance/check', 'approve', 'intents',
  'submit-tx', 'intents/cancel', 'intents/status',
]);

/** POST paths whose body names a destination that must be Solana USDC. */
const DST_LOCKED: Record<string, { chain: string; token: string }> = {
  quote: { chain: 'tokenDstChainKey', token: 'tokenDst' },
  'allowance/check': { chain: 'dstChainKey', token: 'outputToken' },
  approve: { chain: 'dstChainKey', token: 'outputToken' },
  intents: { chain: 'dstChainKey', token: 'outputToken' },
};
```

It's rate-limited per IP (a checkout polls quotes and status, so the limit is roomier than link creation).

### 2. Pricing backwards with `exact_input`

An invoice fixes the **output**: the receiver must get exactly 420 USDC. The API quotes `exact_input` only (`exact_output` is a 400). So the checkout probes with a trial input, rescales from the answer, and re-probes until two estimates agree within 10 bps, then adds a 0.5% buffer so the receiver never gets less:

```ts
let input = scaleDecimals(targetOutput, 6, srcToken.decimals);
for (let probe = 0; probe < MAX_PROBES; probe++) {
  const res = await api('quote', { method: 'POST', body: {
    tokenSrc: srcToken.address, tokenSrcChainKey: srcToken.chainKey,
    tokenDst: SOLANA_USDC,      tokenDstChainKey: 'solana',
    amount: input.toString(),   quoteType: 'exact_input',
  } });
  const quoted = BigInt(res.quotedAmount);
  const next = ceilDiv(input * targetOutput, quoted);   // rescale toward the target
  if (withinBps(next, input, CONVERGENCE_BPS)) break;
  input = next;
}
```

`targetOutput` is the invoice amount **plus the privacy fee** (see [Fees](#fees-the-payer-covers-the-shielding-at-cost)). The quote refreshes every 30 seconds and locks once the payer starts signing.

![Checkout: network picker, token, live quote with privacy fee](docs/images/checkout.png)

### 3. One signing seam for 22 networks

The API returns an unsigned transaction in each network's own shape. `signAndBroadcast(family, provider, tx)` in `lib/pay.ts` hands it to the wallet kit's provider for that family and returns the hash in the format `/submit-tx` expects:

| Family | What the API returns | How it's signed |
|---|---|---|
| EVM (14 networks) | `{from, to, value, data}` | `sendTransaction`, then a receipt check |
| Solana | base64 tx with an empty signature slot | `signAndSendTransaction`, then confirmation |
| Sui | serialized transaction block | `signAndExecuteTxn` |
| Stellar | XDR | `signAndSendTransaction` |
| XRP Ledger | unsigned `Payment` in `tx.transaction` | GemWallet fills, signs and submits; wait for `tesSUCCESS` |
| NEAR | `{signerId, params: {contractId, method, args, deposit, gas}}` | `signAndSubmitTxn` |
| Stacks | `{payload}` (needs `srcPublicKey` on `/intents`) | `signAndSendTransaction` |
| Injective | signing bytes as a JSON object (`{"0":10,…}`) | converted back to bytes, then `signAndSendTransaction` |
| ICON | ICON tx object | `sendTransaction` |

The chain list itself is built from `baseChainInfo` in `@sodax/types` and filtered by `GET /tokens`, so a network with zero routable tokens stays hidden and lights up on its own when the API starts listing tokens for it.

![Payment settled: departed, in transit, arrived, with source, hub and settlement hashes](docs/images/paid.png)

### 4. Settlement the browser can't fake

The payer's browser reports its source transaction, but nothing it says is trusted. `POST /api/links/[id]/settle` marks a link paid only when **both** API checks agree:

```ts
// 1. The solver says it's done.
const st = await getSubmitTxStatus(srcTxHash, srcChainKey);
if (st.status !== 'solved') return conflict(`payment is ${st.status}`);

// 2. The intent on the hub pays THIS link's address at least THIS link's amount, in Solana USDC.
const intent = await sodax(`/intents/${st.result.dstIntentTxHash}`, { method: 'GET' });
const ok =
  intent.dstAddress?.toLowerCase() === expectedDst.toLowerCase() &&
  intent.outputToken?.toLowerCase() === SOLANA_USDC_HUB_ASSET &&
  BigInt(intent.minOutputAmount ?? '0') >= owed;
```

Anyone with a link id can call it and still can't mark a link paid with someone else's payment.

### 5. Pricing SOL with the same API

The privacy fee is denominated in SOL and charged in USDC. The SOL price comes from a SODAX quote too, not a separate price feed:

```ts
// lib/shieldFee.ts: USDC base units per SOL, cached a minute
const res = await sodax<{ quotedAmount: string }>('/quote', { method: 'POST', body: {
  tokenSrc: '11111111111111111111111111111111', tokenSrcChainKey: 'solana',   // native SOL
  tokenDst: SOLANA_USDC,                        tokenDstChainKey: 'solana',
  amount: (100_000_000n).toString(),            quoteType: 'exact_input',     // 0.1 SOL
} });
const usdcPerSol = (BigInt(res.quotedAmount) * 1_000_000_000n) / 100_000_000n;
```

---

## The privacy side: Cloak

**One account, the Cloak app's own.** The receiver signs Cloak's account message (`CLOAK_ACCOUNT_MESSAGE`) once. That yields the same spend key the Cloak app derives, so the private balance CloakPay fills is the one the Cloak app opens. The key lives in React state only: never localStorage, a cookie or the server. The first time on a device, the wallet is asked to sign twice to prove it signs deterministically; a wallet that doesn't would strand every note under a key it can never produce again.

**A fresh address per link.** Each link gets its own receiving address, derived in the browser:

```ts
// lib/cloakKeys.ts
export function receiverSeed(spendKey: Uint8Array, index: number): Uint8Array {
  return hmac(sha512, spendKey, new TextEncoder().encode(`cloakpay_receiver_v1:${index}`)).slice(0, 32);
}
export const receiverAddress = (k: Uint8Array, i: number) =>
  Keypair.fromSeed(receiverSeed(k, i)).publicKey.toBase58();
```

The server stores `{amount, memo, R_i}` and nothing else. The list of indices the browser handed out is a cache, encrypted under a key derived from the spend key. If it's lost, `/dashboard` rescans `R_0, R_1, …` on-chain until 20 unused addresses in a row, so every paid link is found again.

**Shielding in the browser.** For each paid address, `/dashboard` calls `depositFromDerivedKey` from `@cloak.dev/sdk` with `R_i` as the depositor and the receiver's spend key as the note owner, then closes `R_i`'s emptied token account.

![Your links: private balance, paid links, shielding log](docs/images/dashboard.png)

**Why not Cloak's bridge receiver?** The original plan used Cloak's `deriveBridgeReceiver`. `@cloak.dev/sdk` 0.2.23–0.2.25 now screens bridge receivers: the paymaster refuses funds that Cloak's own bridge didn't deliver (`receiver_unscreened_funds`). A SODAX fill isn't a Cloak bridge delivery, so CloakPay uses its own HMAC-derived addresses and a gas station instead. [`SPEC.md`](SPEC.md) has the full audit.

---

## Fees: the payer covers the shielding, at cost

The receiving address holds USDC and no SOL, and every Solana transaction needs SOL. The receiver's own wallet must never send it SOL, or the chain would link the two. So the **payer** pays for it, inside their payment:

1. **Checkout adds a "Privacy fee" line** on top of the invoice. It's the exact lamports the Cloak deposit needs, priced at the live SODAX SOL quote, with no markup. Rent is read live from Solana. Today that's about 0.0037 SOL, roughly 0.22 USDC. It moves with the SOL price.
2. **The receiver keeps the full amount.** The solver delivers invoice + fee to `R_i`.
3. **At shield time, one transaction settles it.** CloakPay's gas station signs a transaction that sends the deposit's accounts exactly the SOL they're short and, in the same transaction, moves the ticketed USDC fee from `R_i` back to the station. It lands only once `R_i` co-signs it in the browser, so **the SOL never goes out unless the fee comes back.** Any change to the transaction voids the station's signature.
4. Leftover SOL on `R_i` after cleanup is swept back to the station.

```ts
// app/api/gas/route.ts (abridged)
tx.add(ComputeBudgetProgram.setComputeUnitLimit({ units: FUND_TX_CU_LIMIT }));
for (const t of targets) {             // receiver, risk_nonce, nullifier_0, nullifier_1
  tx.add(SystemProgram.transfer({ fromPubkey: station.publicKey, toPubkey: t.pubkey, lamports: t.lamports }));
}
tx.add(createAtaIdempotent(station.publicKey, station.publicKey, USDC));
tx.add(transferChecked(R_usdcAccount, USDC, stationUsdc, R, ticket.usdc, 6));  // needs R's signature
tx.partialSign(station);                // the browser adds R's signature and sends it
```

The fee is fixed before the deposit is proved (the SDK proves the amount first), so `GET /api/gas/fee?address=R_i` returns an HMAC-signed **fee ticket** and the station takes exactly that amount.

![What it costs: payer gas, privacy fee at the live SOL price, free receiving, Cloak's withdrawal fee, CloakPay 0](docs/images/costs.png)

| Who | What | Cost |
|---|---|---|
| Payer | Their own network's gas | Set by their network |
| Payer | Privacy fee | Solana gas + rent at cost, live SOL price |
| Receiver | Receiving and shielding | Free |
| Receiver | Withdrawing from Cloak | 0.45 USDC + 0.30% (Cloak's fee) |
| CloakPay | | 0 |

---

## The design

One object, used literally: **the security envelope.**

- **Night is the inside of the envelope.** A deep ultramarine (`#0c1350`) with a fine crosshatch sits behind the hero, the "Sealed inside" half of the cutaway, the closing band and the top of every payment link. Like the tint, it only ever means "private".
- **The guilloche rosette is the signature.** `components/Guilloche.tsx` draws the banknote anti-copy rosette from math (three bands of curves, each a radius wobbling at two frequencies, repeated around the centre), one path per band reused with `<use>`. It fades in and turns very slowly. The payment request slip sits on its centre like a cheque on the envelope's lining.
- **The tint marks private values.** The recipient on a payment link is printed, then sealed under the tint as the page loads.
- **Type:** Archivo set wide (`font-stretch: 112%`) and heavy for headings, the face of security printing. Hanken Grotesk for reading. IBM Plex Mono for every amount, address and form label, the way a cheque prints its fields.
- **Gated pages show what's behind them.** Before the account is open, `/create` and `/dashboard` render a static preview blurred under the gate card.
- Reduced motion turns off the rosette and the seal animation.

| Account gate with preview | Mobile |
|---|---|
| ![Open your private balance card over a blurred preview of Your links](docs/images/gate.png) | ![Mobile home page](docs/images/hero-mobile.png) |

[`DESIGN.md`](DESIGN.md) has the full rules.

---

## Showcase mode

Add `?showcase=1` to any page to run the whole flow with no wallet and no money; `?showcase=0` turns it off. It lasts for the browser tab.

- The account gate opens with a stand-in wallet (no real signature).
- Links are kept in sessionStorage, never written to the database.
- `/p/demo` shows a checkout with **real SODAX API networks, tokens and quotes**, then simulates the payment through the same status board.
- Your links shows sample links in every state, with a simulated shield.

Nothing signs, writes to the database or moves money. Without the flag, `/p/demo` says the link doesn't exist. Built for demos, videos and docs screenshots: every image in this README came from showcase mode via [`scripts/readme-shots.mjs`](scripts/readme-shots.mjs).

![Mobile checkout](docs/images/checkout-mobile.png)

---

## Networks

![Pay from 22 networks, with token counts read live from the SODAX API](docs/images/networks.png)

22 networks and 571 payable tokens as of December 2026, read live from `GET /tokens` and regenerated every ten minutes:

Sonic · Stellar · Hedera · Robinhood · Solana · XRP Ledger · Ethereum · Arbitrum · BSC · Base · Sui · Redbelly · LightLink · HyperEVM · Optimism · Polygon · Avalanche · NEAR · Stacks · Kaia · Injective · ICON

Tron and Monad are wired and appear automatically once the API lists tokens for them. Not wired:

- **Bitcoin:** `/intents` needs an access token from Bound Exchange (formerly Radfi), plus a sign-in and a funded multisig trading wallet, which an HTTP-only flow doesn't have.
- **TON, Zcash, Cardano:** their wallets can't sign and broadcast the transaction the API builds as-is (TON's send returns no hash for `/submit-tx`; Zcash wallets build their own transfer; Cardano needs the signature assembled into the transaction).

---

## What made it easy

- **The SODAX HTTP API as the whole backend.** Quote, allowance, approve, build, submit, status, intent lookup: seven endpoints and an API key replaced an SDK dependency. The server side is a thin proxy.
- **One API for prices, too.** The same `/quote` endpoint prices the payment and prices SOL for the privacy fee.
- **`/submit-tx` does the relay work.** After the payer broadcasts, one idempotent call hands it to SODAX, which relays, posts execution and notifies the solver. Retrying is safe.
- **The wallet kit as a pure signer.** `@sodax/wallet-sdk-react` 2.4.0 connects 9 wallet families behind one hook shape and signs exactly what the API built.
- **`@sodax/types` as the chain registry.** Chain keys, names and families come from `baseChainInfo`, so adding a network is mostly data.

---

## Tips for builders

- **`quoteType` is `exact_input` only.** For invoices, probe and rescale toward the target output, then add a small buffer.
- **`submit-tx`'s `relayData` is `relayData.payload`** (the hex string, not the `{address, payload}` object), and `walletAddress` is the **source** signer.
- **Solana `dstAddress` on the hub is the raw 32 bytes as hex.** The settle check compares against that form.
- **Stacks needs `srcPublicKey`** on `/intents`, matching `srcAddress`.
- **Injective's signing bytes arrive as a JSON object** (`{"0":10,…}`); convert back to a `Uint8Array` before signing.
- **Lock the proxy's destination.** If your proxy adds the API key, refuse any trade that doesn't end where your app settles.
- **Verify settlement server-side twice:** `submit-tx/status` must be `solved` and `GET /intents/:hubTx` must pay your address your amount.
- **The SODAX `/quote` minimum is about $2** for cross-network routes (a $1 USDC → SOL quote is refused), so tiny side-payments like a separate gas top-up don't route.
- **In Next.js, mount the wallet provider after a client mount;** wallet adapters touch `window` at import time.

---

## Where the code is

| Path | What |
|---|---|
| `lib/sodaxApi.ts` | Server-side SODAX API client (adds `x-api-key`) |
| `app/api/sodax/[...path]/route.ts` | Allowlisted, destination-locked proxy |
| `lib/pay.ts` | The payer flow over the API, quote probing, and the one place a wallet signs |
| `lib/chains.ts`, `lib/rpc.ts`, `app/providers.tsx` | Networks from `@sodax/types`, RPCs, wallet kit config |
| `app/api/links/[id]/settle/route.ts` | Two-check settlement |
| `lib/cloakKeys.ts` | Spend key from the wallet signature, `R_i` derivation, encrypted index cache |
| `lib/receiver.ts` | Scan, shield, sweep leftovers, private balance |
| `lib/shieldFee.ts`, `app/api/gas/fee/route.ts` | Live privacy fee and fee tickets |
| `app/api/gas/route.ts` | The gas station: one co-signed fund-and-repay transaction |
| `lib/showcase.ts`, `app/p/[id]/DemoCheckout.tsx` | Showcase mode |
| `components/Guilloche.tsx`, `app/globals.css`, `DESIGN.md` | The design system |
| `SPEC.md` | The audited build spec and Cloak SDK notes |

---

## Run it

```bash
cp .env.example .env.local
pnpm install
pnpm dev                      # http://localhost:3000
pnpm typecheck && pnpm build
```

Environment:

| Variable | Needed for |
|---|---|
| `SODAX_API_KEY` | Everything. Create one in the SODAX partner portal. |
| `DATABASE_URL` | Links (Neon Postgres; table `cloakpay_links`) |
| `SOLANA_RPC_URL` | Solana reads and the gas station |
| `GAS_WALLET_SECRET` | Shielding. A base58 Solana secret key for the gas station; fund it with ~0.05 SOL as a float. It is repaid in the same transaction every time. |

Regenerate the README images against any running copy:

```bash
node scripts/readme-shots.mjs https://cloakpay-mu.vercel.app docs/images
```

---

## Status

Built December 7–8, 2026. Live on mainnet.

- [x] Payment links, checkout, settlement over the SODAX API
- [x] 22 payer networks
- [x] Receiver account, one-time addresses, on-chain rescan
- [x] Shielding with the payer-funded gas station
- [x] Showcase mode
- [ ] **Mainnet spike (~$5):** pay a fresh link from Base USDC, then shield it. Confirms the fill lands at a brand-new address and that Cloak's relay accepts it as an ordinary depositor.
- [ ] One small live payment per new network family (Injective, Stacks, XRP Ledger and NEAR first)
- [ ] Cloak's sign-off on the receiving-address approach before a public launch

One habit keeps a receiver private after shielding: **withdraw a different amount at a different time.** A 250 USDC deposit followed by a 250 USDC withdrawal an hour later is easy to match.

---

## Stack

Next.js 16 · React 19 · Tailwind CSS 4 · **SODAX Swaps HTTP API** · `@sodax/wallet-sdk-react` + `@sodax/types` 2.4.0 · `@cloak.dev/sdk` 0.2.25 · `@solana/web3.js` · Neon Postgres · Vercel
