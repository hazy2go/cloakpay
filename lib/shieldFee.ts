/**
 * The shielding fee: what it costs in SOL to move a paid receiving address into
 * Cloak's pool, charged to the payer in USDC at cost. Server only.
 *
 * The lamports are fixed by the Cloak program, not chosen by CloakPay. They are
 * the sizes `depositFromDerivedKey` asks its `fundAccounts` hook for
 * (@cloak.dev/sdk 0.2.25, deposit-core):
 *   receiver     rent floor + deposit fee budget + cleanup fee budget
 *   risk_nonce   rent for the relay's risk nonce PDA
 *   nullifier ×2 rent for the deposit's two nullifier PDAs
 * plus the funding transaction's own fee (two signatures and a priority fee).
 *
 * Nothing here is a fixed price. Rent is read from Solana, and SOL is priced in USDC
 * by a live SODAX API quote, the same API every payment uses.
 * No markup: the fee is that lamport total at that rate, rounded up to the next
 * USDC base unit.
 */

import { createHmac, timingSafeEqual } from 'node:crypto';
import { sodax } from './sodaxApi';
import { SOLANA_CHAIN_KEY, SOLANA_USDC } from './constants';

// The SDK's floors (MAINNET_RENT_0/1) and fee budgets (FEE_BUDGET, CLEANUP_FEE_BUDGET).
// Rent is read live from the chain and these are only the minimums, as the SDK does.
const RENT_0_FLOOR = 890_880n;
const RENT_1_FLOOR = 897_840n;
const DEPOSIT_FEE_BUDGET = 130_000n;
const CLEANUP_FEE_BUDGET = 5_000n;

/** Compute units the funding transaction asks for, and the price paid per unit. */
export const FUND_TX_CU_LIMIT = 40_000;
export const FUND_TX_CU_PRICE_MICROLAMPORTS = 50_000;
const FUND_TX_FEE =
  2n * 5_000n + (BigInt(FUND_TX_CU_LIMIT) * BigInt(FUND_TX_CU_PRICE_MICROLAMPORTS)) / 1_000_000n;

let rentCache: { at: number; rent0: bigint; rent1: bigint } | null = null;
const RENT_TTL_MS = 10 * 60_000;

async function rentRates(): Promise<{ rent0: bigint; rent1: bigint }> {
  if (rentCache && Date.now() - rentCache.at < RENT_TTL_MS) return rentCache;
  const url = process.env.SOLANA_RPC_URL ?? 'https://api.mainnet-beta.solana.com';
  const ask = async (bytes: number) => {
    const res = await fetch(url, {
      method: 'POST',
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ jsonrpc: '2.0', id: 1, method: 'getMinimumBalanceForRentExemption', params: [bytes] }),
      cache: 'no-store',
      signal: AbortSignal.timeout(10_000),
    });
    const json = await res.json();
    if (typeof json.result !== 'number') throw new Error('rent read failed');
    return BigInt(json.result);
  };
  const [r0, r1] = await Promise.all([ask(0), ask(1)]);
  rentCache = { at: Date.now(), rent0: r0 > RENT_0_FLOOR ? r0 : RENT_0_FLOOR, rent1: r1 > RENT_1_FLOOR ? r1 : RENT_1_FLOOR };
  return rentCache;
}

/** Lamports the gas station sends for one shield: receiver, risk nonce, two nullifiers. */
export async function shieldTargetLamports(): Promise<bigint> {
  const { rent0, rent1 } = await rentRates();
  return rent0 + DEPOSIT_FEE_BUDGET + CLEANUP_FEE_BUDGET + rent0 + 2n * rent1;
}

const SOL_NATIVE = '11111111111111111111111111111111';
const PROBE_LAMPORTS = 100_000_000n; // 0.1 SOL

let rateCache: { at: number; usdcPerSol: bigint } | null = null;
const RATE_TTL_MS = 60_000;

/** USDC base units for one SOL, from a SODAX API quote. Cached a minute. */
export async function usdcPerSol(): Promise<bigint> {
  if (rateCache && Date.now() - rateCache.at < RATE_TTL_MS) return rateCache.usdcPerSol;
  const res = await sodax<{ quotedAmount: string }>('/quote', {
    method: 'POST',
    body: {
      tokenSrc: SOL_NATIVE,
      tokenSrcChainKey: SOLANA_CHAIN_KEY,
      tokenDst: SOLANA_USDC,
      tokenDstChainKey: SOLANA_CHAIN_KEY,
      amount: PROBE_LAMPORTS.toString(),
      quoteType: 'exact_input',
    },
  });
  const quoted = BigInt(res.quotedAmount);
  if (quoted <= 0n) throw new Error('SODAX API returned no SOL price');
  const rate = (quoted * 1_000_000_000n) / PROBE_LAMPORTS;
  rateCache = { at: Date.now(), usdcPerSol: rate };
  return rate;
}

export type ShieldFee = {
  /** Lamports the shield costs. */
  lamports: bigint;
  /** The fee in USDC base units. */
  usdc: bigint;
  /** USDC base units per SOL used for it. */
  usdcPerSol: bigint;
};

export async function shieldFee(): Promise<ShieldFee> {
  const [rate, targets] = await Promise.all([usdcPerSol(), shieldTargetLamports()]);
  const lamports = targets + FUND_TX_FEE;
  const usdc = (lamports * rate + 999_999_999n) / 1_000_000_000n;
  return { lamports, usdc, usdcPerSol: rate };
}

// ---------------------------------------------------------------------------
// Fee tickets: the fee a receiver reserved, so the gas station charges that.
// ---------------------------------------------------------------------------

/**
 * The browser proves the deposit amount before the gas station runs, so the fee
 * must be fixed first. A ticket pins it: the server quotes it, signs it with an
 * HMAC, and the gas station takes exactly that amount, never a fresher price.
 */
export const TICKET_TTL_MS = 10 * 60_000;

function ticketKey(): Buffer {
  const secret = process.env.GAS_WALLET_SECRET;
  if (!secret) throw new Error('GAS_WALLET_SECRET is not set');
  return createHmac('sha256', 'cloakpay-fee-ticket-v1').update(secret).digest();
}

export type FeeTicket = { address: string; usdc: string; exp: number };

export function signTicket(t: FeeTicket): string {
  const body = Buffer.from(JSON.stringify(t)).toString('base64url');
  const mac = createHmac('sha256', ticketKey()).update(body).digest('base64url');
  return `${body}.${mac}`;
}

export function readTicket(token: string): FeeTicket | null {
  const [body, mac] = token.split('.');
  if (!body || !mac) return null;
  const want = createHmac('sha256', ticketKey()).update(body).digest();
  const got = Buffer.from(mac, 'base64url');
  if (got.length !== want.length || !timingSafeEqual(got, want)) return null;
  try {
    const t = JSON.parse(Buffer.from(body, 'base64url').toString()) as FeeTicket;
    if (typeof t.address !== 'string' || typeof t.usdc !== 'string' || typeof t.exp !== 'number') return null;
    if (Date.now() > t.exp) return null;
    return t;
  } catch {
    return null;
  }
}
