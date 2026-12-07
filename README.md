# CloakPay

A payment link anyone can pay from any network the SODAX API routes, with whatever they hold. The receiver gets exact USDC on Solana, shielded into their private [Cloak](https://cloak.ag) balance. Nothing on-chain links the payment to the receiver's wallet.

Forked from SodaxPay. **SODAX is called only through its HTTP API** (`https://api.sodax.com/v1/swaps`); `@sodax/sdk` is not a dependency. Read [`SPEC.md`](SPEC.md) first: it is the audited build spec, including what changed in Cloak's SDK and the two open questions only a mainnet run can answer.

## How it works

| Who | Where | What happens |
|---|---|---|
| Receiver | `/create` | Signs Cloak's account message once (the same account the Cloak app opens). The browser derives a one-time receiving address `R_i` from the spend key and creates a link `{amount, memo, R_i}`. |
| Payer | `/p/[id]` | Connects any EVM, Solana, Sui, Stellar or ICON wallet. Quote → approve → build → sign → `submit-tx` → poll, all through `/api/sodax/*`. |
| Server | `/api/links/[id]/settle` | Marks a link paid only after `GET /submit-tx/status` says `solved` and `GET /intents/:hubTx` pays this link's address at least its amount. |
| Receiver | `/dashboard` | Rescans `R_0…R_n` on-chain, then shields each paid one with `depositFromDerivedKey`. The gas station (`/api/gas`) pays the SOL. |

## Where the code is

- `lib/sodaxApi.ts`: server-side SODAX API client (adds `x-api-key`).
- `app/api/sodax/[...path]/route.ts`: allowlisted proxy; trade-building calls must end in Solana USDC.
- `lib/pay.ts`: the payer flow over the API, and the one place a wallet signs.
- `lib/cloakKeys.ts`: spend key from the wallet signature; `R_i` derivation; encrypted local index cache.
- `lib/receiver.ts`: scan, shield, private balance.
- `app/api/gas/route.ts`: the gas station and its abuse limits.

## Run it

```bash
cp .env.example .env.local   # fill SODAX_API_KEY at least
pnpm install
pnpm dev                     # http://localhost:3000
pnpm typecheck && pnpm build
```

## Before anyone pays a real link

Cloak is mainnet only. Run the spike in `SPEC.md` §6.1 first, with about $5:

1. Pay a fresh link from Base USDC. Does the USDC land at `R_i` without a token account made in advance?
2. Shield it from `/dashboard` with the gas station funded. Does Cloak's relay accept an unclaimed `R_i` as an ordinary depositor?
