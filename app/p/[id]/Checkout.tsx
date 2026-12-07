'use client';

import { useEffect, useMemo, useState } from 'react';
import { Reveal } from '@/components/Reveal';
import {
  useXAccount,
  useXConnect,
  useXConnectors,
  useWalletProvider,
  useEvmSwitchChain,
} from '@sodax/wallet-sdk-react';
import { ChainKeys, type SpokeChainKey } from '@sodax/types';
import {
  CHAIN_FAMILIES,
  type EvmChainKey,
  type SodaxChainType,
  isEvmChain,
  chainsForFamily,
  chainLabel,
} from '@/lib/chains';
import {
  executePayment,
  fetchPaymentQuote,
  fetchTokens,
  needsApproval,
  parseUnits,
  formatUnits,
  type ApiToken,
  type PayPhase,
  type PayState,
  type PaymentQuote,
} from '@/lib/pay';
import { USDC_DECIMALS, USDC_SYMBOL } from '@/lib/constants';

/** What the checkout needs from a link: never the receiver, only where to pay. */
export type CheckoutLink = { id: string; amount: string; receivingAddress: string };
const DST_LABEL = 'Solana';
import { IntentStatus } from '@/components/IntentStatus';
import { PriceChart } from '@/components/PriceChart';
import { fetchBalance, type BalanceResult } from '@/lib/balance';

const QUOTE_TTL_MS = 30_000;

export function Checkout({ link, markets }: { link: CheckoutLink; markets: string[] }) {
  // Wait until the wallet provider is mounted client-side — SDK hooks like
  // useEvmSwitchChain throw if their context isn't installed yet.
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  if (!mounted) {
    return (
      <div className="flex items-center gap-2 text-sm text-ink-mut">
        <span className="inline-block h-3 w-3 rounded-full border-2 border-ink-mut/30 border-t-ink-mut spin-slow" />
        Loading checkout…
      </div>
    );
  }
  return <CheckoutInner link={link} markets={markets} />;
}

function CheckoutInner({ link, markets }: { link: CheckoutLink; markets: string[] }) {
  const [srcChainType, setSrcChainType] = useState<SodaxChainType>('EVM');
  const [srcChainKey, setSrcChainKey] = useState<SpokeChainKey>(ChainKeys.BASE_MAINNET as SpokeChainKey);

  function pickFamily(t: SodaxChainType) {
    setSrcChainType(t);
    const list = chainsForFamily(t);
    if (list.length) setSrcChainKey(list[0].key);
  }

  const account = useXAccount({ xChainType: srcChainType });
  const connectors = useXConnectors({ xChainType: srcChainType });
  const { mutateAsync: connect } = useXConnect();
  const walletProvider = useWalletProvider({ xChainId: srcChainKey });
  const { isWrongChain, handleSwitchChain } = useEvmSwitchChain({
    xChainId: (isEvmChain(srcChainKey) ? srcChainKey : ChainKeys.BASE_MAINNET) as EvmChainKey,
  });
  const showSwitchChain = srcChainType === 'EVM' && isWrongChain;

  const [srcTokens, setSrcTokens] = useState<ApiToken[]>([]);
  const [srcToken, setSrcToken] = useState<ApiToken | null>(null);
  const [loadingTokens, setLoadingTokens] = useState(false);

  const [quote, setQuote] = useState<PaymentQuote | null>(null);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoting, setQuoting] = useState(false);

  const [balance, setBalance] = useState<BalanceResult | null>(null);
  const [pay, setPay] = useState<PayState | null>(null);
  const [error, setError] = useState<string | null>(null);
  const paying = pay !== null && pay.phase !== 'settled' && error === null;

  useEffect(() => {
    let cancelled = false;
    (async () => {
      setLoadingTokens(true);
      try {
        // GET /tokens/:chainKey through the proxy: exactly the set the API can route.
        const sopts = await fetchTokens(srcChainKey);
        if (cancelled) return;
        setSrcTokens(sopts);
        setSrcToken(sopts.find(o => ['USDC', 'USDT', 'bnUSD'].includes(o.symbol)) ?? sopts[0] ?? null);
      } catch (e) {
        console.error('token load failed', e);
      } finally {
        if (!cancelled) setLoadingTokens(false);
      }
    })();
    return () => { cancelled = true; };
  }, [srcChainKey]);

  // Once a payment is in flight the quote is locked in — stop refreshing it, so the
  // amount on screen stays the amount the user actually signed for.
  const payStarted = pay !== null;

  useEffect(() => {
    if (!srcToken || payStarted) return;
    let cancelled = false;

    async function refresh() {
      setQuoting(true);
      setQuoteError(null);
      try {
        const res = await fetchPaymentQuote({
          srcToken: srcToken!,
          targetOutput: parseUnits(link.amount, USDC_DECIMALS),
        });
        if (cancelled) return;
        if (!res.ok) {
          setQuote(null);
          setQuoteError(res.error);
          return;
        }
        setQuote(res.quote);
      } catch (e) {
        if (!cancelled) {
          setQuote(null);
          setQuoteError(e instanceof Error ? e.message : 'quote failed');
        }
      } finally {
        if (!cancelled) setQuoting(false);
      }
    }

    refresh();
    const interval = setInterval(refresh, QUOTE_TTL_MS);
    return () => { cancelled = true; clearInterval(interval); };
  }, [srcToken, link.amount, payStarted]);

  useEffect(() => {
    if (!account.address || !srcToken) { setBalance(null); return; }
    let cancelled = false;
    (async () => {
      const res = await fetchBalance({
        chainKey: srcChainKey,
        tokenAddress: srcToken.address,
        ownerAddress: account.address!,
      });
      if (!cancelled) setBalance(res);
    })();
    return () => { cancelled = true; };
  }, [account.address, srcChainKey, srcToken]);

  /**
   * An exact-output invoice always costs more than its face value, so "I have
   * exactly the invoice amount" is a real and confusing failure. Only block on
   * a balance we actually read — an unverifiable chain must not stop a payment.
   */
  const shortBy =
    balance?.status === 'ok' && quote && balance.balance < quote.inputAmount
      ? quote.inputAmount - balance.balance
      : null;

  const isStale = quote ? Date.now() - quote.fetchedAt > QUOTE_TTL_MS : false;
  const srcChainList = useMemo(() => chainsForFamily(srcChainType), [srcChainType]);

  async function handlePay() {
    setError(null);
    if (!walletProvider || !account.address) return setError('Connect a wallet');
    if (!srcToken) return setError('Token not loaded');
    if (!quote) return setError('No quote yet');
    if (showSwitchChain) return setError('Switch network first');

    setPay({ phase: 'allowance' });
    try {
      const result = await executePayment({
        srcChainType,
        srcChainKey,
        srcAddress: account.address,
        receivingAddress: link.receivingAddress,
        inputToken: srcToken.address,
        quote,
        walletProvider,
        onProgress: setPay,
      });
      setPay(result.state);
      if (!result.ok) {
        setError(result.error);
        return;
      }
      // Record the settlement against the link. The server re-checks with the SODAX
      // API that this payment went to this link's address, so a failure here costs
      // the "paid" badge, not the payment. The payer's address is not sent.
      if (result.state.srcTxHash) {
        void fetch(`/api/links/${link.id}/settle`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ srcTxHash: result.state.srcTxHash, srcChainKey }),
        }).catch(() => {});
      }
    } catch (e) {
      setError(e instanceof Error ? e.message : 'payment failed');
    }
  }

  // Once the source transaction exists the payment is in flight — hand the whole
  // panel over to the settlement view, which keeps updating as phases advance.
  if (pay?.srcTxHash) {
    return (
      <Reveal>
        <SectionLabel n="4" label="Settlement" />
        <IntentStatus
          state={pay}
          error={error}
          srcChainKey={srcChainKey}
          dstChainKey="solana"
          srcChainType={srcChainType}
          walletProvider={walletProvider}
        />
      </Reveal>
    );
  }

  return (
    <Reveal className="space-y-7">
      <div>
        <SectionLabel n="1" label="Pay from" />
        <div className="mt-3 flex flex-wrap gap-2">
          {CHAIN_FAMILIES.map(f => {
            const active = f.type === srcChainType;
            return (
              <button
                key={f.type}
                onClick={() => pickFamily(f.type)}
                className="inline-flex h-9 items-center rounded-full px-4 text-[13px] font-medium transition-all"
                style={
                  active
                    ? {
                        color: 'var(--color-aqua-deep)',
                        background: 'rgba(255,255,255,0.92)',
                        border: '1px solid var(--color-aqua)',
                        boxShadow: 'inset 0 1px 0 rgba(255,255,255,1), 0 4px 14px -4px rgba(24,168,212,0.5)',
                      }
                    : {
                        color: 'var(--color-ink-2)',
                        background: 'rgba(255,255,255,0.45)',
                        border: '1px solid rgba(255,255,255,0.7)',
                      }
                }
              >
                {f.label}
              </button>
            );
          })}
        </div>
      </div>

      {!account.address ? (
        <div className="space-y-3">
          <p className="text-sm leading-relaxed text-ink-2">
            Connect your {srcChainType} wallet to continue. The receiver gets exactly{' '}
            <span className="font-semibold text-ink">{link.amount} {USDC_SYMBOL}</span> on{' '}
            <span className="font-semibold text-ink">{DST_LABEL}</span>. You need no Solana wallet and no SOL.
          </p>
          <div className="flex flex-wrap gap-2">
            {connectors.length === 0 && (
              <span className="text-xs text-ink-mut">No connectors available for {srcChainType}</span>
            )}
            {connectors.map(c => (
              <button key={c.id} onClick={() => connect(c)} className="btn-pearl">
                {c.icon ? <img src={c.icon} alt="" width={16} height={16} /> : null}
                {c.name}
              </button>
            ))}
          </div>
          <p className="text-xs text-ink-mut">
            Self-custodial: you sign in your own wallet. CloakPay never holds funds.
          </p>

          {/* Before a wallet is connected there is no source token to chart,
              but the invoice already names what is being asked for — so show
              that market rather than an empty slot. Once connected this is
              replaced by the market for the token actually being sent. */}
          <div className="pt-1">
            <div className="mb-2 flex items-baseline justify-between gap-3">
              <span className="signage text-ink-mut">Requested — market</span>
              <span className="text-[11px] text-ink-mut">SODAX price oracle</span>
            </div>
            <PriceChart tokenSymbol={USDC_SYMBOL} markets={markets} height={170} />
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-ink-mut">Connected</span>
            <span className="flex items-center gap-2 text-xs text-ink" style={{ fontFamily: 'var(--font-mono)' }}>
              <span
                className="inline-block h-2 w-2 rounded-full"
                style={{ background: 'var(--color-grass)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.7), 0 0 6px rgba(45,122,58,0.45)' }}
              />
              {shortAddr(account.address)}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <PickField label="Source chain">
              <select
                value={srcChainKey}
                onChange={e => setSrcChainKey(e.target.value as SpokeChainKey)}
                disabled={srcChainList.length <= 1}
                className="field-input text-base disabled:opacity-60"
              >
                {srcChainList.map(c => (
                  <option key={c.key} value={c.key}>{c.name}</option>
                ))}
              </select>
            </PickField>
            <PickField label="Source token">
              <select
                disabled={loadingTokens || srcTokens.length === 0}
                value={srcToken?.address ?? ''}
                onChange={e => setSrcToken(srcTokens.find(t => t.address === e.target.value) ?? null)}
                className="field-input text-base disabled:opacity-40"
              >
                {loadingTokens && <option>Loading…</option>}
                {!loadingTokens && srcTokens.length === 0 && <option>No tokens</option>}
                {srcTokens.map(t => (
                  <option key={t.address} value={t.address}>{t.symbol}</option>
                ))}
              </select>
            </PickField>
          </div>

          {/* The market for the token being sent. A payer choosing which of
              their holdings to spend is making a price decision, and until now
              the panel showed them a solver rate with nothing to judge it
              against. Not numbered: it informs the choice above, it isn't a
              step of its own. */}
          {srcToken && (
            <div>
              <div className="mb-2 flex items-baseline justify-between gap-3">
                <span className="signage text-ink-mut">Sending — market</span>
                <span className="text-[11px] text-ink-mut">SODAX price oracle</span>
              </div>
              <PriceChart tokenSymbol={srcToken.symbol} markets={markets} />
            </div>
          )}

          <div>
            <div className="flex items-center justify-between">
              <SectionLabel n="2" label="Solver quote" />
              {quoting && <span className="text-xs text-ink-mut">Fetching…</span>}
              {!quoting && quote && (
                <span className="flex items-center gap-1.5 text-xs text-ink-mut">
                  <span
                    className="inline-block h-1.5 w-1.5 rounded-full"
                    style={
                      isStale
                        ? { background: 'var(--color-sun)' }
                        : { background: 'var(--color-grass)', boxShadow: '0 0 6px rgba(45,122,58,0.45)' }
                    }
                  />
                  {isStale ? 'Stale' : 'Live'}
                </span>
              )}
            </div>

            <div className="pane mt-3 p-5">
              <div className="relative z-10">
                {quoteError ? (
                  <div className="text-sm text-sun-deep">{quoteError}</div>
                ) : quote && srcToken ? (
                  <>
                    <Row
                      label="You pay"
                      value={`~${trimDisplay(formatUnits(quote.inputAmount, srcToken.decimals))} ${srcToken.symbol}`}
                      accent
                    />
                    <Row label="Receiver gets" value={`${link.amount} ${USDC_SYMBOL}`} />
                    <Row label="Route" value={`${chainLabel(srcChainKey)} → ${DST_LABEL}`} />
                    <Row label="Rate" value={`1 ${srcToken.symbol} ≈ ${quote.rate.toFixed(4)} ${USDC_SYMBOL}`} muted />
                    <div className="mt-4 pt-3" style={{ borderTop: '1px solid rgba(8,42,92,0.08)' }}>
                      <p className="text-xs text-ink-mut">
                        Live quote from the SODAX API. Refreshes every 30 seconds with a 0.5% buffer, so the receiver never gets less.
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-ink-mut">
                    <span className="inline-block h-2 w-2 animate-pulse rounded-full" style={{ background: 'var(--color-aqua)' }} />
                    Loading quote…
                  </div>
                )}
              </div>
            </div>
          </div>

          {pay && (
            <Reveal className="pane p-4">
              <div className="relative z-10">
                <PayStageStrip
                  state={pay}
                  needsApproval={needsApproval(srcChainType, srcToken?.address ?? '')}
                />
              </div>
            </Reveal>
          )}

          {shortBy !== null && srcToken && quote && balance?.status === 'ok' && (
            <Reveal>
              <p
                className="pane px-4 py-3 text-sm"
                style={{ borderColor: 'rgba(168,106,8,0.55)' }}
              >
                <span className="relative z-10 block text-ink-2">
                  This wallet holds{' '}
                  <strong className="text-ink">
                    {trimDisplay(formatUnits(balance.balance, srcToken.decimals))} {srcToken.symbol}
                  </strong>
                  , and the payment needs{' '}
                  <strong className="text-ink">
                    {trimDisplay(formatUnits(quote.inputAmount, srcToken.decimals))} {srcToken.symbol}
                  </strong>
                  . A {link.amount} {USDC_SYMBOL} invoice costs a little more than its face
                  value once routing and the slippage buffer are covered — add about{' '}
                  {trimDisplay(formatUnits(shortBy, srcToken.decimals))} {srcToken.symbol}, or pay
                  from a different chain or token.
                </span>
              </p>
            </Reveal>
          )}

          {error && (
            <Reveal>
              <p
                className="pane px-4 py-3 text-sm"
                style={{ borderColor: 'rgba(168,60,52,0.55)', color: 'var(--color-alarm-deep)' }}
              >
                <span className="relative z-10 block">{error}</span>
              </p>
            </Reveal>
          )}

          <div>
            <SectionLabel n="3" label="Confirm" />
            <div className="mt-3">
              {showSwitchChain ? (
                <button onClick={() => handleSwitchChain()} className="btn-aqua w-full">
                  Switch network to {chainLabel(srcChainKey)}
                </button>
              ) : (
                <button
                  onClick={handlePay}
                  disabled={paying || !walletProvider || !quote || isStale || shortBy !== null}
                  className="btn-aqua w-full"
                >
                  {pay ? (
                    <>
                      <span className="inline-block h-3 w-3 rounded-full border-2 border-white/40 border-t-white spin-slow" />
                      {stageLabel(pay.phase)}
                    </>
                  ) : shortBy !== null && srcToken ? (
                    `Not enough ${srcToken.symbol}`
                  ) : isStale ? 'Quote expired — refresh' : (
                    <>
                      Pay {link.amount} {USDC_SYMBOL}
                      <span aria-hidden>→</span>
                    </>
                  )}
                </button>
              )}
              <p className="mt-3 text-xs text-ink-mut">
                Self-custodial. You sign every transaction. No funds held by CloakPay.
              </p>
            </div>
          </div>
        </>
      )}
    </Reveal>
  );
}

function PayStageStrip({
  state, needsApproval,
}: { state: PayState; needsApproval: boolean }) {
  const all: { key: PayPhase; label: string }[] = [
    { key: 'allowance', label: 'Checking allowance' },
    { key: 'approving', label: 'Approving token' },
    { key: 'building', label: 'Building payment' },
    { key: 'signing', label: 'Signing in wallet' },
  ];
  const labels = needsApproval ? all : all.filter(l => l.key === 'building' || l.key === 'signing');
  const idx = labels.findIndex(l => l.key === state.phase);
  const approvalTx = state.approvalTxHash ?? null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {labels.map((l, i) => (
          <div key={l.key} className="flex items-center gap-2">
            <span
              className="inline-block h-2.5 w-2.5 rounded-full"
              style={
                i < idx
                  ? { background: 'var(--color-grass)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.7), 0 0 6px rgba(45,122,58,0.5)' }
                  : i === idx
                    ? { background: 'var(--color-aqua)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.7), 0 0 8px rgba(24,168,212,0.65)' }
                    : { background: 'rgba(130,152,184,0.4)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.6)' }
              }
            />
            <span className={`text-xs font-medium ${i <= idx ? 'text-ink' : 'text-ink-mut'}`}>{l.label}</span>
          </div>
        ))}
      </div>
      {approvalTx && (
        <div className="text-xs text-ink-2" style={{ fontFamily: 'var(--font-mono)' }}>
          Approval: {approvalTx.slice(0, 10)}…{approvalTx.slice(-6)}
        </div>
      )}
    </div>
  );
}

function stageLabel(phase: PayPhase): string {
  switch (phase) {
    case 'allowance': return 'Checking allowance…';
    case 'approving': return 'Approve token in wallet…';
    case 'building': return 'Building payment…';
    case 'signing': return 'Sign in your wallet…';
    case 'submitting': return 'Handing to SODAX…';
    case 'relaying': return 'Relaying to hub…';
    case 'filling': return 'Waiting for the fill…';
    case 'settled': return 'Settled';
    default: return 'Working…';
  }
}

function SectionLabel({ n, label }: { n: string; label: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span
        className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-bold text-aqua-deep"
        style={{
          background: 'linear-gradient(180deg, rgba(255,255,255,0.95) 0%, rgba(220,236,248,0.65) 100%)',
          border: '1px solid rgba(255,255,255,0.85)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,1), 0 2px 4px rgba(8,42,92,0.18)',
          fontFamily: 'var(--font-ui)',
        }}
      >
        {Number(n)}
      </span>
      <span className="text-sm font-semibold text-ink">{label}</span>
    </div>
  );
}

function PickField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="field-shell">
      <div className="mb-2 text-xs font-semibold text-ink-mut">{label}</div>
      {children}
    </div>
  );
}

function Row({ label, value, accent = false, muted = false }: { label: string; value: string; accent?: boolean; muted?: boolean }) {
  return (
    <div className="flex items-baseline justify-between py-1.5 last:pb-0">
      <span className="text-xs font-medium text-ink-mut">{label}</span>
      <span
        className={`tabular text-right ${accent ? 'text-2xl text-ink' : muted ? 'text-xs text-ink-mut' : 'text-sm text-ink'}`}
        style={
          accent
            ? { fontFamily: 'var(--font-ui)', fontWeight: 700, letterSpacing: '-0.01em', textShadow: '0 1px 0 rgba(255,255,255,0.6)' }
            : muted
              ? { fontFamily: 'var(--font-mono)' }
              : { fontFamily: 'var(--font-ui)' }
        }
      >
        {value}
      </span>
    </div>
  );
}

function shortAddr(a: string): string {
  if (a.length <= 12) return a;
  return `${a.slice(0, 6)}…${a.slice(-4)}`;
}

function trimDisplay(s: string): string {
  if (!s.includes('.')) return s;
  const [w, f] = s.split('.');
  const trimmed = f.replace(/0+$/, '').slice(0, 6);
  return trimmed ? `${w}.${trimmed}` : w;
}

