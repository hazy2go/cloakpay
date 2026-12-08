'use client';

import { useEffect, useState } from 'react';
import { IntentStatus } from '@/components/IntentStatus';
import { chainLabel } from '@/lib/chains';
import {
  fetchPaymentQuote,
  fetchTokens,
  formatUnits,
  parseUnits,
  type ApiToken,
  type PayState,
  type PaymentQuote,
} from '@/lib/pay';
import { fetchShieldFee } from '@/lib/shieldFeeClient';
import { SOLANA_CHAIN_KEY } from '@/lib/constants';
import { useShowcase } from '@/lib/showcase';

/**
 * Showcase checkout. Networks, tokens and quotes are real reads from the SODAX
 * API; the wallet and the payment are simulated. Only renders in showcase mode.
 */

const DEMO_CHAINS = ['0x2105.base', 'ethereum', '0xa4b1.arbitrum', 'sonic', 'solana', 'hedera', 'robinhood', 'xrp', 'near', 'sui', 'stellar'];
const DEMO_PAYER = '0x7a3f…91c2';

const PHASES: { phase: PayState['phase']; ms: number }[] = [
  { phase: 'allowance', ms: 700 },
  { phase: 'building', ms: 900 },
  { phase: 'signing', ms: 1400 },
  { phase: 'submitting', ms: 900 },
  { phase: 'relaying', ms: 2600 },
  { phase: 'filling', ms: 2200 },
  { phase: 'settled', ms: 0 },
];

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export function ShowcaseOnly({ children }: { children: React.ReactNode }) {
  const showcase = useShowcase();
  const [ready, setReady] = useState(false);
  useEffect(() => setReady(true), []);
  if (!ready) return null;
  if (!showcase) {
    return (
      <div className="mx-auto max-w-xl px-5 py-24 text-center sm:px-6">
        <h1 className="display" style={{ fontSize: '2rem' }}>This payment link doesn&apos;t exist</h1>
        <p className="mt-3 text-[15px] text-ink-2">Check the link you were sent, or ask for a new one.</p>
      </div>
    );
  }
  return <>{children}</>;
}

export function DemoCheckout({ amount }: { amount: string }) {
  const [chain, setChain] = useState(DEMO_CHAINS[0]);
  const [tokens, setTokens] = useState<ApiToken[]>([]);
  const [token, setToken] = useState<ApiToken | null>(null);
  const [quote, setQuote] = useState<PaymentQuote | null>(null);
  const [fee, setFee] = useState<bigint | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [connected, setConnected] = useState(false);
  const [pay, setPay] = useState<PayState | null>(null);

  useEffect(() => {
    let cancelled = false;
    setTokens([]);
    setToken(null);
    fetchTokens(chain)
      .then(list => {
        if (cancelled) return;
        setTokens(list);
        setToken(list.find(t => ['USDC', 'USDT', 'bnUSD'].includes(t.symbol)) ?? list[0] ?? null);
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, [chain]);

  useEffect(() => {
    if (!token || pay) return;
    let cancelled = false;
    setQuote(null);
    setQuoteError(null);
    (async () => {
      try {
        const f = await fetchShieldFee();
        const res = await fetchPaymentQuote({ srcToken: token, targetOutput: parseUnits(amount, 6) + f.usdc });
        if (cancelled) return;
        setFee(f.usdc);
        if (res.ok) setQuote(res.quote);
        else setQuoteError(res.error);
      } catch (e) {
        if (!cancelled) setQuoteError(e instanceof Error ? e.message : 'quote failed');
      }
    })();
    return () => { cancelled = true; };
  }, [token, amount, pay]);

  async function run() {
    for (const p of PHASES) {
      setPay(prev => ({
        ...(prev ?? {}),
        phase: p.phase,
        srcTxHash: p.phase === 'submitting' ? '0x9c1e5b7a…e04d' : prev?.srcTxHash,
        hubTxHash: p.phase === 'filling' ? '0x41d7c2f0…7b19' : prev?.hubTxHash,
        fillTxHash: p.phase === 'settled' ? '4tVbq9Wx…Lm2K' : prev?.fillTxHash,
      }));
      await sleep(p.ms);
    }
  }

  if (pay) {
    return (
      <IntentStatus state={pay} srcChainKey={chain} dstChainKey={SOLANA_CHAIN_KEY} srcChainType="EVM" />
    );
  }

  return (
    <div className="space-y-5">
      <div className="space-y-2">
        <span className="signage text-ink-mut">Pay from</span>
        <div className="flex flex-wrap gap-1.5">
          {DEMO_CHAINS.map(c => (
            <button key={c} className="seg" data-active={c === chain ? '' : undefined} onClick={() => setChain(c)}>
              {chainLabel(c)}
            </button>
          ))}
        </div>
      </div>

      <div className="space-y-2">
        <span className="signage text-ink-mut">With</span>
        <div className="field-shell">
          <select
            className="field-input text-[15px]"
            value={token?.address ?? ''}
            onChange={e => setToken(tokens.find(t => t.address === e.target.value) ?? null)}
          >
            {tokens.map(t => (
              <option key={t.address} value={t.address}>
                {t.symbol} · {t.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="rounded-xl bg-paper px-4 py-3">
        {quoteError ? (
          <p className="text-sm text-sun-deep">{quoteError}</p>
        ) : quote && token && fee !== null ? (
          <dl className="space-y-1.5 text-[14px]">
            <QuoteRow label="You pay" value={`~${trim(formatUnits(quote.inputAmount, token.decimals))} ${token.symbol}`} strong />
            <QuoteRow label="They receive" value={`${amount} USDC`} />
            <QuoteRow label="Privacy fee" value={`${trim(formatUnits(fee, 6))} USDC`} />
            <QuoteRow label="Route" value={`${chainLabel(chain)} → Solana`} />
          </dl>
        ) : (
          <p className="flex items-center gap-2 text-xs text-ink-mut"><span className="lamp lamp-transit" /> Getting a quote from the SODAX API…</p>
        )}
      </div>

      {!connected ? (
        <button className="btn-aqua w-full" onClick={() => setConnected(true)}>Connect wallet</button>
      ) : (
        <div className="space-y-3">
          <p className="text-[13px] text-ink-mut" style={{ fontFamily: 'var(--font-mono)' }}>Connected {DEMO_PAYER}</p>
          <button className="btn-aqua w-full" disabled={!quote} onClick={() => void run()}>
            Pay {amount} USDC
          </button>
        </div>
      )}
    </div>
  );
}

function QuoteRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-4">
      <dt className="text-ink-mut">{label}</dt>
      <dd className={`m-0 tabular ${strong ? 'font-semibold text-ink' : 'text-ink-2'}`}>{value}</dd>
    </div>
  );
}

function trim(v: string): string {
  const [w, f = ''] = v.split('.');
  const d = f.slice(0, 4).replace(/0+$/, '');
  return d ? `${w}.${d}` : w;
}
