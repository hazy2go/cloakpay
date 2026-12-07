/**
 * Registry facts for display, read live from the SODAX API (`GET /tokens`).
 * The supported set changes without a release, so nothing here is a constant.
 */

import { getAllTokens } from './sodaxApi';
import { WIRED_CHAINS, chainLabel } from './chains';

export type Destination = {
  key: string;
  name: string;
  tokens: number;
  /** Symbols shown on the board, longest-lived stables first. */
  sample: string[];
  /** Every routable symbol on the chain, for the row's expanded token list. */
  symbols: string[];
};

export type RegistryFacts = {
  /** Networks CloakPay can take payment from today (wallet adapters wired). */
  wired: number;
  /** Networks the SODAX API routes in total. */
  settled: number;
  /** Swap-routable tokens across the wired set. */
  tokens: number;
  destinations: Destination[];
};

const PREFERRED = ['USDC', 'USDT', 'bnUSD', 'ETH', 'SOL', 'BTC'];

function pickSample(symbols: string[]): string[] {
  const preferred = PREFERRED.filter(p => symbols.includes(p));
  const rest = symbols.filter(s => !PREFERRED.includes(s)).sort();
  return [...preferred, ...rest].slice(0, 3);
}

export async function getRegistryFacts(): Promise<RegistryFacts> {
  let all: Record<string, { symbol: string }[]> = {};
  try {
    all = await getAllTokens();
  } catch (e) {
    console.warn('[registry] SODAX API unavailable', e);
  }

  const destinations: Destination[] = [];
  let tokens = 0;
  for (const key of WIRED_CHAINS) {
    const list = all[key] ?? [];
    if (list.length === 0) continue;
    tokens += list.length;
    const symbols = [...new Set(list.map(t => t.symbol))];
    destinations.push({ key, name: chainLabel(key), tokens: list.length, sample: pickSample(symbols), symbols });
  }
  destinations.sort((a, b) => b.tokens - a.tokens);

  return { wired: destinations.length, settled: Object.keys(all).length, tokens, destinations };
}
