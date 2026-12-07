# Build spec #1: Cloak private payment links (audited 2026-12-07)

Research and writing only. Nobody contacted. The working name for the build is "CloakPay". It follows the SodaxPay build (`sodax-sdks/docs/resources/blog/vibecode-saga-sodaxpay.mdx`).

**Audit note.** The 2026-12-02 draft was checked again against the live SODAX API (`https://api.sodax.com/v1/swaps`, OpenAPI at `/v1/swaps/docs-json`, probed with real build-only calls) and against `@cloak.dev/sdk@0.2.25` (published 2026-12-05). Cloak shipped three releases after the draft was written, and one of them breaks the draft's core design. Every change is marked **[CHANGED]**. **[UNVERIFIED]** still marks what only a mainnet run can settle.

### 1. Pitch

A payment link that anyone can pay with whatever they hold, on any network the SODAX API routes. The money arrives in the receiver's **private** Cloak balance on Solana. Nothing on-chain links it to the receiver's wallet until the receiver withdraws (see §9.2).

### 2. User flow

**Receiver:** connects a Solana wallet on `/create` and signs Cloak's account message once. **[CHANGED]** This opens the *same* Cloak account the Cloak app and cloak.ag open for that wallet (`spendKeyFromSignature("solana", sig)` = `SHA-512(sig)[0..32]`, the mobile app's rule), so the money lands where the receiver already looks. They set the amount in USDC and a memo and get a link. The link carries a **one-time Solana receiving address derived from the receiver's Cloak spend key**, so their main wallet address never appears. A dashboard lists each link as Waiting, Paid, Shielding or Private, and shows the private balance. Sending privately and withdrawing are done in the Cloak app, which opens the same account.

**Payer:** opens `/p/[id]`, connects a wallet (EVM, Solana, Sui, Stellar or ICON) and picks a token they hold. They see a quote for "exactly X USDC arrives" and sign one transaction (two if an ERC-20 needs an approval first). The progress board shows signed → relayed → filled. The payer needs **no Cloak account, no Solana wallet and no SOL**.

### 3. SODAX calls used: the HTTP API, not the SDK **[CHANGED]**

Every SODAX call is a plain HTTP request to `https://api.sodax.com/v1/swaps`, made from the server with the key in `x-api-key`. The browser talks to a same-origin proxy (`/api/sodax/*`) with an allowlist of endpoints, so the key never ships to the client. `@sodax/sdk` is not a dependency. `@sodax/wallet-sdk-react` stays, only to connect payer wallets and sign the raw transactions the API builds. Destination is fixed to **USDC on Solana** (`EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v`, confirmed in live `GET /tokens/solana`).

| Step | Endpoint | Notes (checked live 2026-12-07) |
|---|---|---|
| Registry | `GET /tokens`, `GET /tokens/:chainKey` | 28 chain keys today (the draft said 22). |
| Quote | `POST /quote` | **`exact_input` only**: `exact_output` returns 400. Keep SodaxPay's ≤3-probe loop to land an exact output. |
| Deadline | `GET /deadline` | Hub time plus offset. |
| Approval | `POST /allowance/check`, `POST /approve` | EVM ERC-20 and Stellar. `valid:true` for native inputs. |
| Build | `POST /intents` | Returns `{ tx, intent, relayData }`. `tx` is `{from,to,value,data}` on EVM, a base64 transaction with an empty signature slot on Solana, a Sui transaction-block JSON on Sui. |
| Submit | `POST /submit-tx` | `relayData` is **`relayData.payload`** (the string), `walletAddress` is the **source** signer. Idempotent on `(txHash, srcChainKey)`. |
| Track | `GET /submit-tx/status` | `pending → relaying → relayed → posting_execution → posted_execution → solved \| failed`. |
| Recovery | `POST /intents/cancel` | Builds the cancel transaction when status is `failed` and the intent is still open. Replaces the draft's `sodax.recovery.*`. |

The backend runs relay, post-execution and solver notification itself on the submit-tx path, so the browser no longer drives `relayTxAndWaitPacket` / `postExecution` by hand.

**[UNVERIFIED] A fill to a brand-new Solana address that holds no SOL and no USDC token account.** No SODAX doc mentions associated token accounts. `POST /allowance/check` (which checks that "both release recipients can receive their token") returned `valid: true` for a fresh Solana `dstAddress`. That is a hint, not proof. Still test first with about $5. Fallback in §9.1.

### 4. What Cloak provides (`@cloak.dev/sdk@0.2.25`)

- A privacy layer on Solana. A shielded pool for SOL, USDC, USDT and BRS. Proofs are generated on the user's device. **Mainnet only, no devnet.** Minimum USDC deposit is 1. Bring your own RPC.
- `createCloak` → `shield / send / withdraw / quote / createPaymentLink / requestPayment / payRequest`. Cloak's own payment requests can only be paid from a Cloak private balance. That gap is what SODAX fills.
- **Keys [RESOLVED].** The draft asked whether `createCloak` exposes `ownerUtxoKeypair`. It does not, but the SDK exports the derivation: `CLOAK_ACCOUNT_MESSAGE`, `spendKeyFromSignature`, `deriveUtxoKeypairFromSpendKey`, and `createCloak({ account: spendKey })` (business mode). One Solana signature gives the spend key, the UTXO owner and the private balance, and it is the same account the Cloak app opens.
- **[CHANGED] The bridge-receiver path in the draft no longer works for money from outside Cloak.** Since 0.2.23 (2026-12-03/04), Cloak screens every bridge receiving address:
  - Cloak's paymaster funds only a receiver that has been *claimed* (`receiver_unclaimed`), and then only for money that a Cloak-screened 1Click order explains. Anything else is `receiver_unexplained_funds` (final), and up to 1 USDC of it is burned as dust.
  - The relay refuses a deposit from a known bridge receiver that holds more than its screened credit (`receiver_unscreened_funds`, "final at this balance").
  - A SODAX fill is not a Cloak-screened order. A link pointing at `deriveBridgeReceiver(owner, i)` would be refused or burned.
  - `deriveBridgeReceiver` indices are also shared with the receiver's own cloak.ag cross-network deposits, so CloakPay and cloak.ag would hand out the same addresses.
- **What the build uses instead.** A CloakPay-specific one-time key `R_i = ed25519 signer from HMAC-SHA512(key = spendKey, "cloakpay_receiver_v1:" + i)[0..32]`, never claimed on Cloak's bridge. The link points at `R_i`. Once paid, the browser shields with `depositFromDerivedKey(rpc, R_i, …, { noteSpendKey: spendKey })`: R signs, the note belongs to the receiver's account, and the relay screens R as an ordinary depositor (sanctions and issuer blacklist).
  - **Gas:** R holds USDC and no SOL. `depositFromDerivedKey`'s `fundAccounts` hook calls CloakPay's own **gas station** (`POST /api/gas`), which sends exactly the lamports R and its three program accounts are short. It is one shared CloakPay wallet, so the on-chain link is "a CloakPay user", not "this receiver". The receiver's main wallet never funds R.
  - **[UNVERIFIED]** that the relay treats an unclaimed, non-bridge R as an ordinary depositor. This is the second go/no-go of the spike (§6.1).
- **Fees:** deposits and private transfers are free. Withdrawals cost 0.45 USDC + 0.30%. CloakPay's gas station costs about 0.003–0.005 SOL per shield, partly reclaimed when R's accounts close.
- **Single-network constraint:** privacy exists only inside the Solana pool. Cloak's own ingress covers Base, Polygon and Sui through NEAR Intents 1Click (plus BRS over LayerZero since 0.2.22). SODAX extends ingress to every network and whitelisted token its API routes. Every route must end as USDC on Solana before anything becomes private.
- Partner maturity: the SDK is at 0.2.25, `github.com/cloak-ag/sdk` still 404s, audit status unverified.

### 5. Architecture

Next.js app forked from SodaxPay. `@sodax/sdk` removed.

- `/create`: wallet signs `CLOAK_ACCOUNT_MESSAGE` (twice the first time, to check the wallet signs the same way twice) → spend key → next index `i` → `R_i` → `POST /api/links {amount, memo, receivingAddress}`.
- `/p/[id]`: checkout via `/api/sodax/*`: quote loop → allowance/approve → `POST /intents` with `dstAddress = receivingAddress` → wallet signs and broadcasts → `POST /submit-tx` → poll status. The server re-checks `solved` with the API before marking a link paid.
- `/dashboard`: re-derives `R_0…R_n`, reads each one's USDC on-chain, and for each paid one: `depositFromDerivedKey` with the gas station → Private.
- `/api/gas`: tops up only a receiving address that belongs to a live link, holds at least the link's amount in USDC, and asks for at most 0.01 SOL across at most four accounts. Once per link.

**Privacy rules.**
- The server stores `{id, amount, memo, receivingAddress}` and the settlement hash. It never sees the main wallet, the spend key or the index. The payer's address is no longer stored (SodaxPay's activity page is removed).
- The index list in the browser is a cache, not a store you must keep. Receiving addresses are deterministic from the spend key, so a cleared browser rescans `0…N`. The scan stops after 20 unused indices in a row (well above the draft's "5"), and the dashboard can rescan deeper.
- The spend key is kept in memory only, never in localStorage. The receiver signs again each session.

### 6. Build plan (about 4–5 focused days)

1. **Mainnet spike (0.5 d), two go/no-go questions:** (a) $5 USDC from Base through the SODAX API to a fresh `R_i`: does the fill land without a pre-made token account? (b) does `depositFromDerivedKey` from that unclaimed `R_i`, funded by the gas station, pass the relay's risk quote?
2. **Fork SodaxPay, replace the SDK with the HTTP API (0.5 d)** ✅ done in this repo.
3. **Cloak account plus receiving keys (1 d)** ✅ done: `/create` emits links.
4. **Dashboard shielding (1–1.5 d)** ✅ code done: discovery, gas station, deposit, `withShieldRetries`, private balance. Needs the spike.
5. **Copy, error states, recovery (cancel), 3 real mainnet payments from 3 network families (1 d).**
6. **Demo recording and article draft (0.5–1 d).**

### 7. Demo script (about 75 s)

- 0–10s: "Payment links are great until you notice the receiver's whole wallet history is one click away."
- 10–25s: `/create`: sign once, 25 USDC, "Design invoice", copy the link.
- 25–50s: phone, payer on Sui (or Stellar) with SUI. Quote "exactly 25 USDC arrives", one signature, the board ticks through to "filled".
- 50–65s: receiver dashboard: "Shielding…" → "Private". Show the explorer: funds went to a one-time address, then into the pool. The receiver's wallet appears nowhere.
- 65–75s: "Any token, 20+ networks in, private on Solana. The SODAX API plus Cloak, about 5 days of vibe coding."

### 8. Article angle

**Working title:** "VibeCode Saga: Get paid from any network, privately". The sequel to SodaxPay: same checkout, but the receiver stays private, and this time the whole SODAX side is the HTTP API.

**Copy rules for the article:** say "call the SODAX API", "trade" and "cross-network". Never say "bridge", "SDK" or "solver marketplace". Use "a permissioned solver within the SODAX system" on first mention and "the permissioned solver" after that. Use "middleware for DeFi apps" where it fits. Name Cloak, since it's a partner case study.

### 9. Risks / open questions

1. **Fill to a fresh address (§3).** If the fill doesn't create the token account, the gas station creates it when the link is made (anyone can create a token account for any owner; about 0.002 SOL). The receiver's main wallet is never the fallback.
2. **Privacy is partial. Say so in the article.**
   - Public at the ingress step: the amount and the payer's source transaction.
   - Fixed-amount links make matching easier: "25 USDC arrives at a one-time address, 25 USDC enters the pool" can be paired by amount and time, and so can a later withdrawal of about 25 USDC.
   - What's hidden: the receiver's identity and everything after shielding, as long as they withdraw a different amount at a different time.
   - The gas station links every CloakPay receiving address to one CloakPay wallet. That says "used CloakPay", not who.
   - Pair this with Cloak's viewing keys for anyone who needs an audit trail.
3. **Shielding runs on the receiver's device.** Funds wait at the receiving address, under the receiver's keys, until they open the dashboard.
4. **Cloak's screening model (§4).** The build works around Cloak's bridge-receiver screening by not using bridge receivers. Get Cloak's explicit OK that CloakPay one-time addresses depositing as ordinary depositors is intended use, before publishing. They could tighten this.
5. **NEAR Intents overlap.** Cloak's built-in cross-network ingress runs through NEAR Intents, a close competitor to SODAX. Position this build as "adds every SODAX network and any whitelisted token", and **get David's OK** before co-marketing.
6. **Partner maturity:** SDK 0.2.x with three releases in the week this spec was written, repo not public, audit status unverified. Pin the exact version. Get Cloak's go-ahead and an audit status check before publishing (Hazy approves any outreach).
7. **Minimum amount.** Cloak's minimum deposit is 1 USDC. `/create` refuses links under 2 USDC to leave room for nothing to strand.
8. **Memo is public** to anyone with the link and stored on the server. The form says so.
