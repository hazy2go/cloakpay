'use client';

import { useEffect, useRef, useState } from 'react';
import { animate, createScope, type Scope } from 'animejs';
import { Clock, Copy, Check, ArrowRight } from 'lucide-react';
import type { PayState } from '@/lib/pay';
import type { SodaxChainType } from '@/lib/chains';
import { chainLabel } from '@/lib/chains';
import { Board, Lamp, type BoardStatus } from './Board';
import { RecoveryPanel } from './RecoveryPanel';

/**
 * Settlement, as a departures board.
 *
 * The wait here is tens of seconds and cannot be shortened, so it is made
 * legible instead of hidden — the same structure the visitor read on the way
 * in now tracks their own payment through it.
 *
 * The orchestrator in `lib/pay.ts` owns the lifecycle (driven by the SODAX
 * API's `GET /submit-tx/status`) and reports each phase, so this renders what
 * it is told.
 */

type StopKey = 'submitted' | 'relaying' | 'settled';

const STOPS: { key: StopKey; label: string; sub: string }[] = [
  { key: 'submitted', label: 'Departed',  sub: 'Signed and broadcast on the source chain' },
  { key: 'relaying',  label: 'In transit', sub: 'Through the SODAX hub, filled by the permissioned solver' },
  { key: 'settled',   label: 'Arrived',    sub: 'USDC delivered to the one-time receiving address' },
];

function reachedIndex(state: PayState, failed: boolean): number {
  if (failed) return 0;
  switch (state.phase) {
    case 'settled': return 2;
    case 'submitting':
    case 'relaying':
    case 'filling': return 1;
    default: return 0;
  }
}

function lampFor(i: number, current: number, failed: boolean): BoardStatus {
  if (failed && i === current) return 'failed';
  if (i < current) return 'settled';
  if (i === current) return current === 2 ? 'settled' : 'transit';
  return 'idle';
}

export function IntentStatus({
  state,
  error = null,
  srcChainKey,
  dstChainKey,
  srcChainType,
  walletProvider,
}: {
  state: PayState;
  error?: string | null;
  srcChainKey: string;
  dstChainKey: string;
  srcChainType: SodaxChainType;
  walletProvider?: unknown;
}) {
  const failed = Boolean(error);
  const current = reachedIndex(state, failed);
  const done = current === 2 && !failed;

  const [startedAt] = useState(() => Date.now());
  const [elapsed, setElapsed] = useState(0);

  useEffect(() => {
    if (done || failed) return;
    const t = setInterval(() => setElapsed(Math.floor((Date.now() - startedAt) / 1000)), 1000);
    return () => clearInterval(t);
  }, [startedAt, done, failed]);

  /* The arrival moment: the one place this surface is allowed to celebrate.
     A single orchestrated beat on the board, not a scatter of effects. */
  const root = useRef<HTMLDivElement>(null);
  const scope = useRef<Scope | null>(null);
  useEffect(() => {
    if (!done || !root.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    scope.current = createScope({ root: root.current }).add(() => {
      animate('.arrival-mark', {
        scale: [0.6, 1],
        opacity: [0, 1],
        duration: 620,
        ease: 'out(5)',
      });
      animate('.board-rail', {
        backgroundColor: ['rgba(134,226,107,0.42)', 'rgba(255,255,255,0)'],
        duration: 1400,
        ease: 'out(3)',
      });
    });
    return () => scope.current?.revert();
  }, [done]);

  const railStatus: BoardStatus = failed ? 'failed' : done ? 'settled' : 'transit';

  return (
    <div ref={root} className="mt-4 space-y-5">
      <Board
        rail={failed ? 'Payment · not settled' : done ? 'Payment · arrived' : 'Payment · in transit'}
        railStatus={railStatus}
        meta={
          <span className="signage tabular flex items-center gap-1.5 text-ink-mut">
            <Clock size={11} strokeWidth={2.4} />
            {String(Math.floor(elapsed / 60)).padStart(2, '0')}:{String(elapsed % 60).padStart(2, '0')}
          </span>
        }
      >
        {/* Route header — origin and destination, the way a board states a service. */}
        <div className="board-row" style={{ gridTemplateColumns: '1fr auto 1fr' }}>
          <span className="min-w-0">
            <span className="signage block text-ink-mut">From</span>
            <span className="mt-0.5 block truncate text-[15px] font-semibold text-ink">
              {chainLabel(srcChainKey)}
            </span>
          </span>
          <ArrowRight size={18} strokeWidth={2.4} className="text-aqua-deep" aria-hidden />
          <span className="min-w-0 text-right">
            <span className="signage block text-ink-mut">To</span>
            <span className="mt-0.5 block truncate text-[15px] font-semibold text-ink">
              {chainLabel(dstChainKey)}
            </span>
          </span>
        </div>

        {STOPS.map((s, i) => (
          <div key={s.key} className="board-row" style={{ gridTemplateColumns: 'auto 1fr auto' }}>
            <Lamp status={lampFor(i, current, failed)} />
            <span className="min-w-0">
              <span
                className={`block text-[15px] font-semibold ${i <= current ? 'text-ink' : 'text-ink-mut'}`}
              >
                {s.label}
              </span>
              <span className="mt-0.5 block text-[12px] text-ink-mut">{s.sub}</span>
            </span>
            {i < current || (i === current && done) ? (
              <Check size={15} strokeWidth={3} className="arrival-mark text-grass-deep" aria-hidden />
            ) : i === current && !failed ? (
              <span className="signage text-aqua-deep">Now</span>
            ) : null}
          </div>
        ))}

        {failed && (
          <p className="board-foot" style={{ color: 'var(--color-alarm-deep)' }}>
            {error}
          </p>
        )}
        {done && (
          <p className="board-foot">
            Settled. The receiver has been paid on {chainLabel(dstChainKey)}, to an address only they can link to themselves.
          </p>
        )}
      </Board>

      <div className="grid gap-3 sm:grid-cols-2">
        {state.approvalTxHash && (
          <HashCell label="Approval" hash={state.approvalTxHash} chain={chainLabel(srcChainKey)} />
        )}
        {state.srcTxHash && (
          <HashCell label="Source transaction" hash={state.srcTxHash} chain={chainLabel(srcChainKey)} />
        )}
        {state.hubTxHash && state.hubTxHash !== state.srcTxHash && (
          <HashCell label="Hub transaction" hash={state.hubTxHash} chain="Sonic" />
        )}
        {state.fillTxHash ? (
          <HashCell label="Settlement" hash={state.fillTxHash} chain={chainLabel(dstChainKey)} />
        ) : (
          <div className="pane p-4">
            <div className="relative z-10">
              <div className="signage text-ink-mut">Settlement</div>
              <div className="mt-2 flex items-center gap-2 text-[13px] text-ink-2">
                <Lamp status={failed ? 'failed' : 'transit'} />
                {failed ? 'Not filled' : 'Waiting for the solver'}
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Failures are reported for real now, so recovery appears only when
          something actually went wrong — not on a settlement running long. */}
      {state.intent && state.srcTxHash && !!walletProvider && failed ? (
        <RecoveryPanel
          srcChainKey={srcChainKey}
          srcChainType={srcChainType}
          srcTxHash={state.srcTxHash}
          intent={state.intent}
          walletProvider={walletProvider}
        />
      ) : null}
    </div>
  );
}

function HashCell({ label, hash, chain }: { label: string; hash: string; chain: string }) {
  const [copied, setCopied] = useState(false);

  function copy() {
    navigator.clipboard.writeText(hash);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  return (
    <div className="pane group p-4">
      <div className="relative z-10">
        <div className="flex items-baseline justify-between gap-2">
          <span className="signage text-ink-mut">{label}</span>
          <span className="flex items-center gap-2">
            <span className="signage text-ink-dim">{chain}</span>
            <button
              onClick={copy}
              className="text-ink-mut transition-colors hover:text-ink"
              aria-label={`Copy ${label} hash`}
            >
              {copied ? <Check size={13} className="text-grass-deep" /> : <Copy size={13} />}
            </button>
          </span>
        </div>
        <div
          className="mt-2 text-[12px] text-ink"
          style={{ fontFamily: 'var(--font-mono)', wordBreak: 'break-all' }}
        >
          {hash}
        </div>
      </div>
    </div>
  );
}
