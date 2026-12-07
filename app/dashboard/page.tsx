'use client';

import { useCallback, useEffect, useState } from 'react';
import Link from 'next/link';
import { ArrowRight, RefreshCw, ShieldCheck } from 'lucide-react';
import { SiteFrame } from '@/components/SiteFrame';
import { Board, Lamp, type BoardStatus } from '@/components/Board';
import { ReceiverGate } from '@/components/ReceiverSession';
import { loadIssued } from '@/lib/cloakKeys';
import { privateBalance, scanReceivers, shieldReceiver, type ReceiverRow } from '@/lib/receiver';
import { formatUnits } from '@/lib/pay';

export default function DashboardPage() {
  return (
    <SiteFrame>
      <section className="relative">
        <div className="relative mx-auto max-w-2xl px-5 py-6 sm:px-6 sm:py-16">
          <ReceiverGate>{s => <Dashboard spendKey={s.spendKey} />}</ReceiverGate>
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
  unknown: 'Could not read',
};

const LAMP: Record<ReceiverRow['state'] | 'shielding', BoardStatus> = {
  waiting: 'idle',
  paid: 'live',
  shielding: 'transit',
  private: 'settled',
  unknown: 'failed',
};

function Dashboard({ spendKey }: { spendKey: Uint8Array }) {
  const [rows, setRows] = useState<ReceiverRow[] | null>(null);
  const [scanning, setScanning] = useState(false);
  const [balance, setBalance] = useState<Record<string, string> | null>(null);
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [shielding, setShielding] = useState<number | null>(null);
  const [log, setLog] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);

  const rescan = useCallback(async () => {
    setScanning(true);
    try {
      const issued = await loadIssued(spendKey);
      await scanReceivers(spendKey, issued, setRows);
    } finally {
      setScanning(false);
    }
  }, [spendKey]);

  const refreshBalance = useCallback(async () => {
    setBalanceError(null);
    try {
      setBalance(await privateBalance(spendKey));
    } catch (e) {
      setBalanceError(e instanceof Error ? e.message : 'could not read the private balance');
    }
  }, [spendKey]);

  useEffect(() => {
    void rescan();
    void refreshBalance();
  }, [rescan, refreshBalance]);

  async function shield(index: number) {
    setShielding(index);
    setError(null);
    setLog([]);
    try {
      const out = await shieldReceiver(spendKey, index, line => setLog(l => [...l.slice(-30), line]));
      setLog(l => [...l, `Shielded ${formatUnits(out.amount, 6)} USDC · ${out.signature.slice(0, 12)}…`]);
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
        <h1 className="display on-sky" style={{ fontSize: 'clamp(1.9rem, 7vw, 3rem)' }}>
          Your links
        </h1>
        <p className="on-sky-2 max-w-lg text-[15px] leading-relaxed">
          Each link pays its own one-time address. Paid money waits there, in the open, until you shield it into your
          private balance. Shielding runs here on your device.
        </p>
      </header>

      <div className="board">
        <div className="relative z-10 flex flex-wrap items-center justify-between gap-4 p-6">
          <div>
            <div className="signage text-ink-mut">Private balance</div>
            <div
              className="tabular mt-1 text-ink"
              style={{ fontFamily: 'var(--font-ui)', fontWeight: 700, fontSize: '2.25rem', letterSpacing: '-0.02em' }}
            >
              {balance ? (balance.USDC ?? '0') : '—'}{' '}
              <span className="text-sm font-semibold text-ink-2">USDC</span>
            </div>
            {balanceError && <div className="mt-1 text-xs text-sun-deep">{balanceError}</div>}
          </div>
          <div className="flex items-center gap-2 text-xs text-ink-mut">
            <ShieldCheck size={14} /> Send or withdraw in the Cloak app: it opens this same account.
          </div>
        </div>
      </div>

      <Board
        rail={paidCount ? `${paidCount} paid, ready to shield` : 'Receiving addresses'}
        railStatus={paidCount ? 'live' : 'idle'}
        meta={
          <button onClick={() => void rescan()} disabled={scanning} className="signage flex items-center gap-1.5 text-ink-mut hover:text-ink">
            <RefreshCw size={11} strokeWidth={2.4} className={scanning ? 'spin-slow' : ''} />
            {scanning ? 'Scanning' : 'Rescan'}
          </button>
        }
      >
        {rows === null && <p className="board-foot">Reading your receiving addresses…</p>}
        {rows !== null && visible.length === 0 && !scanning && (
          <p className="board-foot">
            No links yet. <Link href="/create" className="underline">Create one</Link>.
          </p>
        )}
        {visible.map(r => {
          const st = shielding === r.index ? 'shielding' : r.state;
          return (
            <div key={r.index} className="board-row" style={{ gridTemplateColumns: 'auto 1fr auto' }}>
              <Lamp status={LAMP[st]} />
              <span className="min-w-0">
                <span className="block text-[15px] font-semibold text-ink">
                  {r.link ? `${r.link.amount} USDC` : `Address #${r.index}`}
                  {r.link?.memo ? <span className="font-normal text-ink-2"> · {r.link.memo}</span> : null}
                </span>
                <span className="mt-0.5 block text-[12px] text-ink-mut" style={{ fontFamily: 'var(--font-mono)' }}>
                  {r.address.slice(0, 6)}…{r.address.slice(-4)}
                  {r.usdc > 0n ? ` · ${formatUnits(r.usdc, 6).replace(/\.?0+$/, '')} USDC here` : ''}
                </span>
              </span>
              <span className="flex items-center gap-3">
                {r.link && (
                  <Link href={`/p/${r.link.linkId}`} className="signage text-ink-mut hover:text-ink">
                    Link <ArrowRight size={11} />
                  </Link>
                )}
                {r.state === 'paid' && shielding === null ? (
                  <button onClick={() => void shield(r.index)} className="btn-aqua h-8 px-3 text-[13px]">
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
          <p className="board-foot" style={{ color: 'var(--color-alarm-deep)' }}>
            {error}
          </p>
        )}
      </Board>

      {log.length > 0 && (
        <div className="pane p-4">
          <pre className="relative z-10 max-h-56 overflow-auto whitespace-pre-wrap text-[11px] text-ink-2" style={{ fontFamily: 'var(--font-mono)' }}>
            {log.join('\n')}
          </pre>
        </div>
      )}

      <p className="on-sky-2 max-w-lg text-xs leading-relaxed">
        What stays public: each payment&apos;s amount and the payer&apos;s source transaction, and that a one-time
        address moved its USDC into Cloak&apos;s pool. What stays private: that the address is yours, and everything
        after. Withdraw a different amount at a different time, or the two can be matched.
      </p>
    </div>
  );
}
