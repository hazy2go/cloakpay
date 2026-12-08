import { ShieldCheck } from 'lucide-react';
import { Lamp, type BoardStatus } from './Board';

/**
 * Static pictures of what sits behind the account gate, shown blurred under
 * it, so a visitor sees what they are about to open. Sample data only.
 */

const ROWS: { amount: string; memo: string; addr: string; status: BoardStatus; label: string }[] = [
  { amount: '250 USDC', memo: 'Logo design, final files', addr: '7Hq2xV…CkMt', status: 'live', label: 'Shield' },
  { amount: '1,200 USDC', memo: 'Brand retainer, December', addr: '3pZr8W…QwEh', status: 'settled', label: 'Private' },
  { amount: '80 USDC', memo: 'Icon set', addr: 'B4kN9q…QbMv', status: 'idle', label: 'Waiting' },
];

export function DashboardPreview() {
  return (
    <div className="space-y-7">
      <h1 className="display" style={{ fontSize: 'clamp(2rem, 6vw, 2.75rem)' }}>Your links</h1>
      <div className="board">
        <div className="board-rail tint">
          <span className="seal-tag"><ShieldCheck size={12} strokeWidth={2.4} /> Private balance</span>
        </div>
        <div className="p-6">
          <span className="display tabular" style={{ fontSize: '2.5rem' }}>1,840.00</span>{' '}
          <span className="text-sm font-semibold text-ink-2">USDC</span>
        </div>
      </div>
      <div className="board">
        <div className="board-rail"><span className="rail-label">1 ready to shield</span></div>
        {ROWS.map(r => (
          <div key={r.addr} className="board-row" style={{ gridTemplateColumns: 'auto 1fr auto' }}>
            <Lamp status={r.status} />
            <span>
              <span className="block text-[15px] font-semibold text-ink">
                {r.amount} <span className="font-normal text-ink-2">· {r.memo}</span>
              </span>
              <span className="mt-0.5 block text-[12px] text-ink-mut" style={{ fontFamily: 'var(--font-mono)' }}>{r.addr}</span>
            </span>
            <span className="signage text-ink-mut">{r.label}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

export function CreatePreview() {
  return (
    <div className="space-y-7">
      <h1 className="display" style={{ fontSize: 'clamp(2rem, 6vw, 2.75rem)' }}>New payment link</h1>
      <div className="board">
        <div className="space-y-2.5 border-b border-line-2 px-6 py-5">
          <span className="signage text-ink-mut">Amount</span>
          <div className="field-shell">
            <span className="display tabular text-3xl">250.00</span> <span className="text-sm text-ink-mut">USDC</span>
          </div>
        </div>
        <div className="space-y-2.5 px-6 py-5">
          <span className="signage text-ink-mut">What it’s for</span>
          <div className="field-shell text-ink-2">Logo design, final files</div>
        </div>
      </div>
      <div className="flex justify-end"><span className="btn-aqua">Create link</span></div>
    </div>
  );
}
