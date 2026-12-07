'use client';

import { useMemo, useState } from 'react';
import Link from 'next/link';
import { Board, BoardRows } from '@/components/Board';
import { ChainMark } from '@/components/ChainMark';
import { PriceChart } from '@/components/PriceChart';
import { resolveSymbol } from '@/lib/oracle';
import type { RegistryFacts } from '@/lib/registry';

/**
 * The destinations board, now openable.
 *
 * A row expands *in place* rather than navigating: the board is the landing
 * page's hero, and sending someone to a separate chart page would trade the
 * thesis for a detour. Opening a network reveals its tokens; picking one draws
 * its candles inside the same frame.
 *
 * Tokens with no price feed are shown greyed rather than hidden. Hiding them
 * would make the expanded list contradict the token count on the row it came
 * out of, and "no feed" is a truthful thing for a board to display.
 */
export function DestinationsBoard({
  facts,
  markets,
}: {
  facts: RegistryFacts;
  markets: string[];
}) {
  const [openKey, setOpenKey] = useState<string | null>(null);
  const [token, setToken] = useState<string | null>(null);

  return (
    <Board
      rail="Destinations · live"
      meta={
        <span className="signage text-ink-mut tabular">
          {facts.wired} networks · {facts.tokens} tokens
        </span>
      }
    >
      <BoardRows>
        {facts.destinations.map(d => {
          const open = openKey === d.key;
          return (
            <div key={d.key}>
              <button
                type="button"
                aria-expanded={open}
                onClick={() => {
                  if (open) { setOpenKey(null); return; }
                  setOpenKey(d.key);
                  // Open onto a chart rather than onto a second decision.
                  setToken(firstCharted(d.symbols, markets));
                }}
                className="board-row w-full text-left"
                style={{ gridTemplateColumns: 'auto 1fr auto auto' }}
              >
                <ChainMark name={d.name} />
                <span className="min-w-0">
                  <span className="block truncate text-[15px] font-semibold text-ink">
                    {d.name}
                  </span>
                  <span
                    className="mt-0.5 block truncate text-[12px] text-ink-mut"
                    style={{ fontFamily: 'var(--font-mono)' }}
                  >
                    {d.sample.join(' · ')}
                  </span>
                </span>
                <span className="tabular text-[13px] text-ink-2">{d.tokens}</span>
                <span className="row-chevron" data-open={open ? 'true' : undefined} aria-hidden="true" />
              </button>

              {open && (
                <div className="board-expand">
                  <div className="chip-row">
                    {sortForDisplay(d.symbols, markets).map(s => {
                      const m = resolveSymbol(s, markets);
                      return (
                        <button
                          key={s}
                          type="button"
                          disabled={!m}
                          onClick={() => setToken(s)}
                          className="tok-chip"
                          data-active={token === s ? 'true' : undefined}
                          title={
                            m
                              ? m.proxied
                                ? `${s} — charted as ${m.symbol}`
                                : `${s} — priced by the SODAX oracle`
                              : `${s} — no price feed`
                          }
                        >
                          {s}
                          {m?.proxied && <span className="tok-proxy" aria-hidden="true">≈</span>}
                        </button>
                      );
                    })}
                  </div>

                  {token ? (
                    <PriceChart
                      key={token}
                      tokenSymbol={token}
                      markets={markets}
                      className="mt-3"
                      height={170}
                    />
                  ) : (
                    <p className="mt-3 text-[13px] text-ink-mut">
                      No token on {d.name} has an oracle price feed yet.
                    </p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </BoardRows>

      <div className="board-dock">
        <span className="signage text-ink-mut">Ready to be paid?</span>
        <Link href="/create" className="btn-gel h-10 px-5 text-[14px]">
          Create a payment link
        </Link>
      </div>

      <p className="board-foot">
        Read live from the SODAX API. It routes {facts.settled} networks in total;
        CloakPay takes payment from {facts.wired} of them today. Open a network for its tokens
        and live prices — <span aria-hidden="true">≈</span> marks a wrapper charted at its
        underlying asset&apos;s price.
      </p>
    </Board>
  );
}

/** Charted first, wrapper-charted next, unpriced last; alphabetical within. */
function sortForDisplay(symbols: string[], markets: string[]): string[] {
  return [...symbols].sort((a, b) => rank(a, markets) - rank(b, markets) || a.localeCompare(b));
}

function rank(symbol: string, markets: string[]): number {
  const m = resolveSymbol(symbol, markets);
  if (!m) return 2;
  return m.proxied ? 1 : 0;
}

/**
 * What a row should open onto.
 *
 * Alphabetically first among the charted set is almost always a stablecoin,
 * and a pegged asset draws a flat scribble in the fourth decimal — technically
 * correct and the worst possible first impression of a price chart. Prefer
 * something that actually moves, and fall back to the stables only if a chain
 * routes nothing else.
 */
function firstCharted(symbols: string[], markets: string[]): string | null {
  const charted = sortForDisplay(symbols, markets).filter(s => resolveSymbol(s, markets));
  return charted.find(s => !isPegged(resolveSymbol(s, markets)!.symbol)) ?? charted[0] ?? null;
}

const PEGGED = new Set(
  ['USDC', 'USDT', 'USDT0', 'USDe', 'USD1', 'USDH', 'DAI', 'BUSD', 'FDUSD', 'PYUSD',
   'bnUSD', 'ftUSD', 'sUSDe', 'sUSDat'].map(s => s.toLowerCase()),
);

function isPegged(symbol: string): boolean {
  return PEGGED.has(symbol.toLowerCase());
}
