'use client';

import { useCallback, useEffect, useMemo, useState } from 'react';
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
  fetchRoutableChains,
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
import { fetchShieldFee } from '@/lib/shieldFeeClient';

/** What the checkout needs from a link: never the receiver, only where to pay. */
export type CheckoutLink = { id: string; amount: string; receivingAddress: string };
const DST_LABEL = 'Solana';
import { IntentStatus } from '@/components/IntentStatus';
import { fetchBalance, type BalanceResult } from '@/lib/balance';

const QUOTE_TTL_MS = 30_000;

export function Checkout({ link }: { link: CheckoutLink }) {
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
  return <CheckoutInner link={link} />;
}

function CheckoutInner({ link }: { link: CheckoutLink }) {
  const [srcChainType, setSrcChainType] = useState<SodaxChainType>('EVM');
  const [srcChainKey, setSrcChainKey] = useState<SpokeChainKey>(ChainKeys.BASE_MAINNET as SpokeChainKey);

  // Token count per chain from GET /tokens. Until it loads (or if it fails), every wired chain shows;
  // once loaded, chains the API lists with no tokens are hidden, and families left empty with them.
  const [routable, setRoutable] = useState<Record<string, number> | null>(null);
  useEffect(() => {
    let cancelled = false;
    fetchRoutableChains()
      .then(r => { if (!cancelled) setRoutable(r); })
      .catch(e => console.warn('routable chains load failed', e));
    return () => { cancelled = true; };
  }, []);
  const routableChains = useCallback(
    (t: SodaxChainType) => chainsForFamily(t).filter(c => !routable || (routable[c.key] ?? 0) > 0),
    [routable],
  );
  const families = useMemo(() => CHAIN_FAMILIES.filter(f => routableChains(f.type).length > 0), [routableChains]);

  function pickFamily(t: SodaxChainType) {
    setSrcChainType(t);
    const list = routableChains(t);
    if (list.length) setSrcChainKey(list[0].key);
  }

  const account = useXAccount({ xChainType: srcChainType });
  const rawConnectors = useXConnectors({ xChainType: srcChainType });
  // The Sui kit can register the same wallet twice (Slush); a duplicate key leaves an orphan button
  // behind when switching families, so keep the first of each id.
  const connectors = useMemo(
    () => rawConnectors.filter((c, i, all) => all.findIndex(o => o.id === c.id) === i),
    [rawConnectors],
  );
  const { mutateAsync: connect } = useXConnect();
  const walletProvider = useWalletProvider({ xChainId: srcChainKey });
  const { isWrongChain, handleSwitchChain } = useEvmSwitchChain({
    xChainId: (isEvmChain(srcChainKey) ? srcChainKey : ChainKeys.BASE_MAINNET) as EvmChainKey,
  });
  const showSwitchChain = srcChainType === 'EVM' && isWrongChain;

  const [srcTokens, setSrcTokens] = useState<ApiToken[]>([]);
  const [shieldFeeUsdc, setShieldFeeUsdc] = useState<bigint | null>(null);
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
        // USDC first: on some chains (Stacks, Injective) bnUSD is listed but has no route to Solana USDC.
        const preferred = ['USDC', 'USDT', 'bnUSD'].map(s => sopts.find(o => o.symbol === s)).find(Boolean);
        setSrcToken(preferred ?? sopts[0] ?? null);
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
        // The shielding fee rides on top: the receiver keeps the full invoice.
        const fee = await fetchShieldFee();
        if (cancelled) return;
        setShieldFeeUsdc(fee.usdc);
        const res = await fetchPaymentQuote({
          srcToken: srcToken!,
          targetOutput: parseUnits(link.amount, USDC_DECIMALS) + fee.usdc,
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
  const srcChainList = useMemo(() => routableChains(srcChainType), [routableChains, srcChainType]);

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
        srcPublicKey: account.publicKey,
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
        <SectionLabel n="4" label="Payment status" />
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
        <SectionLabel n="1" label="Choose your wallet" />
        <div className="mt-3 flex flex-wrap gap-2">
          {families.map(f => {
            const active = f.type === srcChainType;
            return (
              <button
                key={f.type}
                onClick={() => pickFamily(f.type)}
                className="seg"
                data-active={active ? '' : undefined}
                aria-pressed={active}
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
            Connect the wallet you want to pay from. You can pay with any token it holds; the receiver gets
            exactly <span className="font-semibold text-ink">{link.amount} {USDC_SYMBOL}</span>. You don&apos;t need a
            Solana wallet or SOL.
          </p>
          <div className="flex flex-wrap gap-2">
            {connectors.length === 0 && (
              <span className="text-xs text-ink-mut">No {CHAIN_FAMILIES.find(f => f.type === srcChainType)?.label ?? srcChainType} wallet found in this browser. Install one, or pick another network above.</span>
            )}
            {connectors.map(c => (
              <button key={c.id} onClick={() => connect(c)} className="btn-pearl">
                {c.icon ? <img src={c.icon} alt="" width={16} height={16} /> : null}
                {c.name}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <>
          <div className="flex items-center justify-between">
            <span className="signage text-ink-mut">Paying from</span>
            <span className="flex items-center gap-2 text-xs text-ink" style={{ fontFamily: 'var(--font-mono)' }}>
              <span className="lamp lamp-settled" />
              {shortAddr(account.address)}
            </span>
          </div>

          <div className="grid gap-3 sm:grid-cols-2">
            <PickField label="Network">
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
            <PickField label="Pay with">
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

          <div>
            <div className="flex items-center justify-between">
              <SectionLabel n="2" label="Review" />
              {quoting && <span className="text-xs text-ink-mut">Fetching…</span>}
              {!quoting && quote && (
                <span className="flex items-center gap-1.5 text-xs text-ink-mut">
                  <span className={`lamp ${isStale ? 'lamp-transit' : 'lamp-settled'}`} />
                  {isStale ? 'Quote expired' : 'Live quote'}
                </span>
              )}
            </div>

            <div className="mt-3 rounded-xl border border-line bg-[#fafbfc] p-5">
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
                    <Row label="They receive" value={`${link.amount} ${USDC_SYMBOL}`} />
                    {shieldFeeUsdc !== null && (
                      <Row
                        label="Privacy fee"
                        value={`${trimDisplay(formatUnits(shieldFeeUsdc, USDC_DECIMALS))} ${USDC_SYMBOL}`}
                        muted
                      />
                    )}
                    <Row label="Route" value={`${chainLabel(srcChainKey)} → ${DST_LABEL}`} />
                    <Row label="Rate" value={`1 ${srcToken.symbol} ≈ ${quote.rate.toFixed(4)} ${USDC_SYMBOL}`} muted />
                    <div className="mt-4 border-t border-line-2 pt-3">
                      <p className="text-xs leading-relaxed text-ink-mut">
                        Quoted by the SODAX API and refreshed every 30 seconds. The privacy fee is the Solana gas that moves this payment into the receiver&apos;s private balance, at cost and at today&apos;s SOL price; CloakPay adds nothing. A 0.5% buffer means the receiver never gets less than the full amount.
                      </p>
                    </div>
                  </>
                ) : (
                  <div className="flex items-center gap-2 text-xs text-ink-mut">
                    <span className="lamp lamp-transit" />
                    Getting a quote…
                  </div>
                )}
              </div>
            </div>
          </div>

          {pay && (
            <Reveal className="rounded-xl border border-line p-4">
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
              <p className="rounded-xl border px-4 py-3 text-sm" style={{ borderColor: 'rgba(183,121,31,0.45)', background: '#fdf8ef' }}>
                <span className="relative z-10 block text-ink-2">
                  This wallet holds{' '}
                  <strong className="text-ink">
                    {trimDisplay(formatUnits(balance.balance, srcToken.decimals))} {srcToken.symbol}
                  </strong>
                  , and the payment needs{' '}
                  <strong className="text-ink">
                    {trimDisplay(formatUnits(quote.inputAmount, srcToken.decimals))} {srcToken.symbol}
                  </strong>
                  . Routing and the price buffer cost a little over face value. Add about{' '}
                  {trimDisplay(formatUnits(shortBy, srcToken.decimals))} {srcToken.symbol}, or pay with a different token or network.
                </span>
              </p>
            </Reveal>
          )}

          {error && (
            <Reveal>
              <p className="rounded-xl border px-4 py-3 text-sm" style={{ borderColor: 'rgba(194,65,47,0.4)', background: '#fdf3f1', color: 'var(--color-alarm-deep)' }}>
                <span className="relative z-10 block">{error}</span>
              </p>
            </Reveal>
          )}

          <div>
            <SectionLabel n="3" label="Pay" />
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
                  ) : isStale ? 'Refreshing the quote…' : (
                    <>
                      Pay {link.amount} {USDC_SYMBOL}
                    </>
                  )}
                </button>
              )}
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
    { key: 'allowance', label: 'Check allowance' },
    { key: 'approving', label: 'Approve spending' },
    { key: 'building', label: 'Prepare payment' },
    { key: 'signing', label: 'Sign in wallet' },
  ];
  const labels = needsApproval ? all : all.filter(l => l.key === 'building' || l.key === 'signing');
  const idx = labels.findIndex(l => l.key === state.phase);
  const approvalTx = state.approvalTxHash ?? null;
  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-3">
        {labels.map((l, i) => (
          <div key={l.key} className="flex items-center gap-2">
            <span className={`lamp ${i < idx ? 'lamp-settled' : i === idx ? 'lamp-live' : 'lamp-idle'}`} />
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
    case 'approving': return 'Approve spending in your wallet…';
    case 'building': return 'Preparing payment…';
    case 'signing': return 'Sign in your wallet…';
    case 'submitting': return 'Sending to SODAX…';
    case 'relaying': return 'Confirming…';
    case 'filling': return 'Delivering USDC…';
    case 'settled': return 'Paid';
    default: return 'Working…';
  }
}

function SectionLabel({ n, label }: { n: string; label: string }) {
  return (
    <div className="flex items-center gap-2.5">
      <span className="step-no">{Number(n)}</span>
      <span className="text-[15px] font-semibold text-ink">{label}</span>
    </div>
  );
}

function PickField({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="field-shell">
      <div className="signage mb-1.5 text-ink-mut">{label}</div>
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
            ? { fontFamily: 'var(--font-display)', fontWeight: 700, letterSpacing: '-0.02em' }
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

