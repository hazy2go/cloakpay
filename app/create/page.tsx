'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Reveal } from '@/components/Reveal';
import { Lamp } from '@/components/Board';
import { ArrowLeft, ArrowRight, Check, Copy } from 'lucide-react';
import { SiteFrame } from '@/components/SiteFrame';
import { ReceiverGate } from '@/components/ReceiverSession';
import { loadIssued, nextIndex, receiverAddress, saveIssued } from '@/lib/cloakKeys';
import { MAX_LINK_USDC, MIN_LINK_USDC, USDC_SYMBOL } from '@/lib/constants';

export default function CreatePage() {
  return (
    <SiteFrame>
      <section className="relative">
        <div className="relative mx-auto max-w-xl px-5 py-6 sm:px-6 sm:py-16">
          <ReceiverGate>{s => <CreateForm spendKey={s.spendKey} />}</ReceiverGate>
        </div>
      </section>
    </SiteFrame>
  );
}

/** How many already-taken indices to step over before giving up. */
const MAX_INDEX_SKIPS = 50;

function CreateForm({ spendKey }: { spendKey: Uint8Array }) {
  const [amount, setAmount] = useState('');
  const [memo, setMemo] = useState('');
  const [created, setCreated] = useState<{ id: string; url: string } | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  async function handleCreate() {
    setError(null);
    const n = Number(amount);
    if (!amount || !Number.isFinite(n) || n < MIN_LINK_USDC || n > MAX_LINK_USDC) {
      return setError(`Enter an amount between ${MIN_LINK_USDC} and ${MAX_LINK_USDC.toLocaleString()} USDC.`);
    }
    if ((amount.split('.')[1]?.length ?? 0) > 6) return setError('USDC has at most 6 decimals.');

    setSubmitting(true);
    try {
      const issued = await loadIssued(spendKey);
      // The local list is a cache. If this browser lost it, the server answers 409
      // for an index another link already uses, and we step to the next one.
      let index = nextIndex(issued);
      for (let skips = 0; skips <= MAX_INDEX_SKIPS; skips++, index++) {
        const receivingAddress = receiverAddress(spendKey, index);
        const res = await fetch('/api/links', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ amount, memo: memo.trim() || undefined, receivingAddress }),
        });
        if (res.status === 409) continue;
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error ?? `could not create the link (${res.status})`);
        await saveIssued(spendKey, [
          ...issued,
          { index, linkId: data.id, amount, memo: memo.trim() || undefined, createdAt: Date.now() },
        ]);
        setCreated({ id: data.id, url: `${window.location.origin}/p/${data.id}` });
        return;
      }
      throw new Error('Too many receiving addresses already in use. Open your links page to rescan.');
    } catch (e) {
      setError(e instanceof Error ? e.message : 'could not create the link');
    } finally {
      setSubmitting(false);
    }
  }

  function copyLink() {
    if (!created) return;
    navigator.clipboard.writeText(created.url);
    setCopied(true);
    setTimeout(() => setCopied(false), 1500);
  }

  function another() {
    setCreated(null);
    setAmount('');
    setMemo('');
  }

  if (created) {
    return <SuccessCard url={created.url} id={created.id} copied={copied} onCopy={copyLink} onAnother={another} />;
  }

  return (
    <Reveal>
      <header className="mb-5 space-y-3 sm:mb-7">
        <h1 className="display on-sky" style={{ fontSize: 'clamp(1.9rem, 7vw, 3rem)' }}>
          A private payment link
        </h1>
        <p className="on-sky-2 max-w-md text-[15px] leading-relaxed">
          Anyone can pay it from any network SODAX routes, with whatever they hold. You get exactly the amount in
          USDC, and it goes into your private Cloak balance.
        </p>
      </header>

      <Reveal delay={120} className="board">
        <div className="relative z-10">
          <Step n="1" label="Amount">
            <div className="field-shell">
              <div className="flex items-baseline gap-3">
                <input
                  inputMode="decimal"
                  value={amount}
                  onChange={e => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                  placeholder="25.00"
                  className="field-input tabular text-3xl text-ink sm:text-4xl"
                  style={{ fontFamily: 'var(--font-ui)', fontWeight: 700, letterSpacing: '-0.02em' }}
                />
                <span className="text-sm font-medium text-ink-mut">{USDC_SYMBOL}</span>
              </div>
            </div>
            <p className="text-xs text-ink-mut">At least {MIN_LINK_USDC} USDC. Cloak&apos;s pool takes deposits from 1.</p>
          </Step>

          <Step n="2" label="Memo (optional)" last>
            <div className="field-shell">
              <input
                value={memo}
                onChange={e => setMemo(e.target.value)}
                maxLength={280}
                placeholder="Design invoice"
                className="field-input text-base"
              />
            </div>
            <p className="text-xs text-ink-mut">
              Anyone with the link can read the memo, and it is stored with the link. Keep private details out of it.
            </p>
          </Step>
        </div>
      </Reveal>

      {error && (
        <Reveal className="mt-4">
          <p className="pane px-4 py-3 text-sm" style={{ borderColor: 'rgba(168,106,8,0.55)', color: 'var(--color-sun-deep)' }}>
            <span className="relative z-10 block">{error}</span>
          </p>
        </Reveal>
      )}

      <div className="mt-7 flex items-center justify-between gap-4">
        <Link href="/dashboard" className="on-sky-2 signage transition-opacity hover:opacity-75">
          Your links
        </Link>
        <button onClick={handleCreate} disabled={submitting} className="btn-aqua">
          {submitting ? (
            <>
              <span className="inline-block h-3 w-3 rounded-full border-2 border-white/40 border-t-white spin-slow" />
              Generating
            </>
          ) : (
            <>
              Generate link
              <ArrowRight size={15} strokeWidth={2.6} />
            </>
          )}
        </button>
      </div>
    </Reveal>
  );
}

function Step({
  n, label, children, last = false,
}: { n: string; label: string; children: React.ReactNode; last?: boolean }) {
  return (
    <div
      className="grid grid-cols-[1.75rem_1fr] gap-3 px-4 py-4 sm:grid-cols-[2.25rem_1fr] sm:gap-4 sm:px-5 sm:py-5"
      style={{ borderBottom: last ? undefined : '1px solid rgba(8, 42, 92, 0.08)' }}
    >
      <div className="pt-0.5">
        <span
          className="inline-flex h-6 w-6 items-center justify-center rounded-full text-[11px] font-bold text-aqua-deep"
          style={{
            background: 'linear-gradient(180deg, rgba(255,255,255,0.95) 0%, rgba(220,236,248,0.65) 100%)',
            border: '1px solid rgba(255,255,255,0.8)',
            boxShadow: 'inset 0 1px 0 rgba(255,255,255,1), inset 0 -1px 2px rgba(8,42,92,0.15), 0 2px 4px rgba(8,42,92,0.18)',
            fontFamily: 'var(--font-ui)',
          }}
        >
          {n}
        </span>
      </div>
      <div className="space-y-2.5">
        <div className="text-[13px] font-semibold text-ink" style={{ fontFamily: 'var(--font-ui)' }}>{label}</div>
        {children}
      </div>
    </div>
  );
}

function SuccessCard({ url, id, copied, onCopy, onAnother }: { url: string; id: string; copied: boolean; onCopy: () => void; onAnother: () => void }) {
  return (
    <Reveal className="space-y-7">
      <header className="space-y-3">
        <div className="on-sky flex items-center gap-2 text-sm font-medium">
          <Lamp status="settled" />
          Link is live
        </div>
        <h1 className="display on-sky" style={{ fontSize: 'clamp(2rem, 5vw, 3rem)' }}>
          Share it anywhere.
        </h1>
        <p className="on-sky-2 max-w-md text-[15px] leading-relaxed">
          Drop it into a DM, an invoice, a bio. Anyone can pay it from any network SODAX routes. It pays a one-time address, so your wallet stays out of it.
        </p>
      </header>

      <Reveal delay={140} className="board">
        <div className="relative z-10 p-6">
          <div className="break-all text-base text-ink" style={{ fontFamily: 'var(--font-mono)' }}>{url}</div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button onClick={onCopy} className="btn-aqua">
              {copied ? (<><Check size={15} strokeWidth={2.8} /> Copied</>) : (<><Copy size={15} strokeWidth={2.4} /> Copy link</>)}
            </button>
            <a
              href={`https://twitter.com/intent/tweet?text=${encodeURIComponent('Pay me from any network')}&url=${encodeURIComponent(url)}`}
              target="_blank" rel="noreferrer" className="btn-pearl"
            >
              Share on X
            </a>
            <Link href={`/p/${id}`} className="btn-pearl">Open as payer</Link>
          </div>
        </div>
      </Reveal>

      <div className="flex flex-wrap gap-5">
        <button onClick={onAnother} className="on-sky-2 signage inline-flex items-center gap-1.5 transition-opacity hover:opacity-75"><ArrowLeft size={13} strokeWidth={2.6} /> Create another</button>
        <Link href="/dashboard" className="on-sky-2 signage inline-flex items-center gap-1.5 transition-opacity hover:opacity-75">Your links <ArrowRight size={13} strokeWidth={2.6} /></Link>
      </div>
    </Reveal>
  );
}
