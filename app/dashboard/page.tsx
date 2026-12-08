'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, RefreshCw, ShieldCheck } from 'lucide-react';
import { SiteFrame } from '@/components/SiteFrame';
import { Board, Lamp, type BoardStatus } from '@/components/Board';
import { ReceiverGate } from '@/components/ReceiverSession';
import { DashboardPreview } from '@/components/GatePreview';
import { loadIssued } from '@/lib/cloakKeys';
import { privateBalance, scanReceivers, shieldReceiver, type ReceiverRow } from '@/lib/receiver';
import { formatUnits } from '@/lib/pay';
import { DEMO_ADDRESSES, SHOWCASE_SPEND_KEY, showcaseLinks } from '@/lib/showcase';

/** Showcase rows: sample links in every state, plus any made this session. */
function demoRows(): ReceiverRow[] {
  const made = showcaseLinks().map((l, i) => ({
    index: 10 + i,
    address: DEMO_ADDRESSES[(i + 3) % DEMO_ADDRESSES.length],
    usdc: 0n,
    hasHistory: false,
    state: 'waiting' as const,
    link: { index: 10 + i, linkId: 'demo', amount: l.amount, memo: l.memo, createdAt: l.createdAt },
  }));
  return [
    ...made,
    { index: 2, address: DEMO_ADDRESSES[0], usdc: 250_220_000n, hasHistory: true, state: 'paid', link: { index: 2, linkId: 'demo', amount: '250', memo: 'Logo design, final files', createdAt: 0 } },
    { index: 1, address: DEMO_ADDRESSES[1], usdc: 0n, hasHistory: true, state: 'private', link: { index: 1, linkId: 'demo', amount: '1200', memo: 'Brand retainer, December', createdAt: 0 } },
    { index: 0, address: DEMO_ADDRESSES[2], usdc: 0n, hasHistory: true, state: 'private', link: { index: 0, linkId: 'demo', amount: '640', memo: 'Website copy', createdAt: 0 } },
  ];
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

export default function DashboardPage() {
  return (
    <SiteFrame>
      <section className="relative">
        <div className="mx-auto max-w-2xl px-5 py-10 sm:px-6 sm:py-16">
          <ReceiverGate preview={<DashboardPreview />}>{s => <Dashboard spendKey={s.spendKey} />}</ReceiverGate>
        </div>
      </section>
    </SiteFrame>
  );
}

const LABEL: Record<ReceiverRow['state'] | 'shielding', string> = {
  waiting: 'Waiting',
  paid: 'Paid',
  shielding: 'Shielding',
  private: 'Private',
  unknown: 'Couldn’t check',
};

const LAMP: Record<ReceiverRow['state'] | 'shielding', BoardStatus> = {
  waiting: 'idle',
  paid: 'live',
  shielding: 'transit',
  private: 'settled',
  unknown: 'failed',
};

function Dashboard({ spendKey }: { spendKey: Uint8Array }) {
  const demo = spendKey === SHOWCASE_SPEND_KEY;
  const [rows, setRows] = useState<ReceiverRow[] | null>(null);
  const [scanning, setScanning] = useState(false);
  const [balance, setBalance] = useState<Record<string, string> | null>(null);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [shielding, setShielding] = useState<number | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const rescan = useCallback(async () => {
    setScanning(true);
    if (demo) {
      await sleep(700);
      setRows(prev => prev ?? demoRows());
      setScanning(false);
      return;
    }
    try {
      const issued = await loadIssued(spendKey);
      await scanReceivers(spendKey, issued, setRows);
    } finally {
      setScanning(false);
    }
  }, [spendKey, demo]);

  const refreshBalance = useCallback(async () => {
    setBalanceError(null);
    if (demo) {
      setBalance(b => b ?? { USDC: '1840.00' });
      return;
    }
    try {
      setBalance(await privateBalance(spendKey));
    } catch (e) {
      setBalanceError(e instanceof Error ? e.message : 'could not read the private balance');
    }
  }, [spendKey, demo]);

  useEffect(() => {
    void rescan();
    void refreshBalance();
  }, [rescan, refreshBalance]);

  async function shield(index: number) {
    setShielding(index);
    setError(null);
    setLog([]);
    if (demo) {
      const row = rows?.find(r => r.index === index);
      const fee = 220_000n;
      for (const line of [
        `Shielding fee 0.22 USDC (0.0037 SOL at the SODAX API's SOL price)`,
        'Proving the deposit in your browser…',
        'Gas station: funding 4 account(s), fee paid from the payment',
        'Deposit sent to the Cloak relay',
        'Confirmed',
      ]) {
        await sleep(900);
        setLog(l => [...l, line]);
      }
      const amount = (row?.usdc ?? 0n) - fee;
      setLog(l => [...l, `Shielded ${fmtAmount(formatUnits(amount, 6))} USDC · 5vGq2hXw9Lr…`]);
      setRows(rs => (rs ?? []).map(r => (r.index === index ? { ...r, usdc: 0n, state: 'private' } : r)));
      setBalance(b => ({ USDC: (Number(b?.USDC ?? 0) + Number(amount) / 1e6).toFixed(2) }));
      setShielding(null);
      return;
    }
    try {
      const out = await shieldReceiver(spendKey, index, line => setLog(l => [...l.slice(-30), line]));
      setLog(l => [...l, `Shielded ${fmtAmount(formatUnits(out.amount, 6))} USDC · ${out.signature.slice(0, 12)}…`]);
      await Promise.all([rescan(), refreshBalance()]);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'shielding failed');
    } finally {
      setShielding(null);
    }
  }

  const visible = (rows ?? []).filter(r => r.link || r.state !== 'waiting');
  const paidCount = visible.filter(r => r.state === 'paid').length;

  return (
    <div className="space-y-7">
      <header className="space-y-3">
        <h1 className="display" style={{ fontSize: 'clamp(2rem, 6vw, 2.75rem)' }}>
          Your links
        </h1>
        <p className="max-w-lg text-[15px] leading-relaxed text-ink-2">
          Paid links hold their USDC at a one-time address until you shield it. Shielding moves it into your private
          balance, and runs here in your browser.
        </p>
      </header>

      <div className="board">
        <div className="board-rail tint">
          <span className="seal-tag"><ShieldCheck size={12} strokeWidth={2.4} /> Private balance</span>
        </div>
        <div className="flex flex-wrap items-end justify-between gap-4 p-6">
          <div>
            <div
              className="tabular mt-1 text-ink"
              style={{ fontFamily: 'var(--font-display)', fontWeight: 700, fontSize: '2.5rem', letterSpacing: '-0.04em' }}
            >
              {balance ? fmtAmount(balance.USDC ?? '0', 2) : '—'}{' '}
              <span className="text-sm font-semibold text-ink-2">USDC</span>
            </div>
            {balanceError && <div className="mt-1 text-xs text-sun-deep">{balanceError}</div>}
          </div>
          <div className="text-xs text-ink-mut">
            Send or withdraw in the <a href="https://cloak.ag" target="_blank" rel="noreferrer" className="font-medium text-ink-2 underline underline-offset-2">Cloak app</a>. It opens this same account.
          </div>
        </div>
      </div>

      <Board
        rail={paidCount ? `${paidCount} ready to shield` : 'Links'}
        railStatus={paidCount ? 'live' : 'idle'}
        meta={
          <button onClick={() => void rescan()} disabled={scanning} className="signage flex items-center gap-1.5 text-ink-mut hover:text-ink">
            <RefreshCw size={11} strokeWidth={2.4} className={scanning ? 'spin-slow' : ''} />
            {scanning ? 'Checking' : 'Refresh'}
          </button>
        }
      >
        {rows === null && <p className="px-[18px] py-6 text-sm text-ink-mut">Checking your links on Solana…</p>}
        {rows !== null && visible.length === 0 && !scanning && (
          <div className="px-[18px] py-8 text-sm text-ink-2">
            No links yet. <Link href="/create" className="font-medium text-aqua underline underline-offset-2">Create your first link</Link>.
          </div>
        )}
        {visible.map(r => {
          const st = shielding === r.index ? 'shielding' : r.state;
          return (
            <div key={r.index} className="board-row" style={{ gridTemplateColumns: 'auto 1fr auto' }}>
              <Lamp status={LAMP[st]} />
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold text-ink">
                  {r.link ? `${fmtAmount(r.link.amount)} USDC` : `Address #${r.index}`}
                  {r.link?.memo ? <span className="font-normal text-ink-2"> · {r.link.memo}</span> : null}
                </span>
                <span className="mt-0.5 block text-[12px] text-ink-mut" style={{ fontFamily: 'var(--font-mono)' }}>
                  {r.address.slice(0, 6)}…{r.address.slice(-4)}
                  {r.usdc > 0n ? ` · ${formatUnits(r.usdc, 6).replace(/\.?0+$/, '')} USDC waiting` : ''}
                </span>
              </span>
              <span className="flex items-center gap-3">
                {r.link && (
                  <Link href={`/p/${r.link.linkId}`} className="signage text-ink-mut hover:text-ink">
                    Open <ArrowRight size={11} />
                  </Link>
                )}
                {r.state === 'paid' && shielding === null ? (
                  <button onClick={() => void shield(r.index)} className="btn-aqua h-8 rounded-lg px-3 text-[13px]">
                    Shield
                  </button>
                ) : (
                  <span className={`signage ${st === 'private' ? 'text-grass-deep' : 'text-ink-mut'}`}>{LABEL[st]}</span>
                )}
              </span>
            </div>
          );
        })}
        {error && (
          <p className="board-foot" style={{ color: 'var(--color-alarm-deep)', background: '#fdf3f1' }}>
            {error}
          </p>
        )}
      </Board>

      {log.length > 0 && (
        <div className="pane p-4">
          <div className="signage mb-2 text-ink-mut">Shielding log</div>
          <pre className="max-h-56 overflow-auto whitespace-pre-wrap text-[11px] text-ink-2" style={{ fontFamily: 'var(--font-mono)' }}>
            {log.join('\n')}
          </pre>
        </div>
      )}

      <p className="max-w-lg text-[13px] leading-relaxed text-ink-mut">
        Public: each payment&apos;s amount, and that its one-time address deposited into Cloak. Private: that the
        address is yours, and everything after. Withdraw a different amount at a different time so the two
        can&apos;t be matched.
      </p>
    </div>
  );
}

/** "1200" → "1,200"; keeps up to six decimals, or exactly `fixed` when given. */
function fmtAmount(v: string, fixed?: number): string {
  const n = Number(v);
  if (!Number.isFinite(n)) return v;
  return n.toLocaleString('en-US', fixed !== undefined ? { minimumFractionDigits: fixed, maximumFractionDigits: fixed } : { maximumFractionDigits: 6 });
}
