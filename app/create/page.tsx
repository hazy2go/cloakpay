'use client';

import { useState } from 'react';
import Link from 'next/link';
import { Reveal } from '@/components/Reveal';
import { Lamp } from '@/components/Board';
import { ArrowLeft, ArrowRight, Check, Copy } from 'lucide-react';
import { SiteFrame } from '@/components/SiteFrame';
import { ReceiverGate } from '@/components/ReceiverSession';
import { CreatePreview } from '@/components/GatePreview';
import { loadIssued, nextIndex, receiverAddress, saveIssued } from '@/lib/cloakKeys';
import { MAX_LINK_USDC, MIN_LINK_USDC, USDC_SYMBOL } from '@/lib/constants';
import { SHOWCASE_SPEND_KEY, addShowcaseLink, showcaseLinkUrl } from '@/lib/showcase';

export default function CreatePage() {
  return (
    <SiteFrame>
      <section className="relative">
        <div className="mx-auto max-w-xl px-5 py-10 sm:px-6 sm:py-16">
          <ReceiverGate preview={<CreatePreview />}>{s => <CreateForm spendKey={s.spendKey} />}</ReceiverGate>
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
  const [created, setCreated] = useState<{ id: string; url: string; path: string } | null>(null);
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
    if (spendKey === SHOWCASE_SPEND_KEY) {
      await new Promise(r => setTimeout(r, 700));
      const m = memo.trim() || undefined;
      addShowcaseLink(amount, m);
      const path = showcaseLinkUrl(amount, m);
      setCreated({ id: 'demo', path, url: `${window.location.origin}/p/${Math.random().toString(36).slice(2, 8)}` });
      setSubmitting(false);
      return;
    }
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
        setCreated({ id: data.id, path: `/p/${data.id}`, url: `${window.location.origin}/p/${data.id}` });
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
    return <SuccessCard url={created.url} path={created.path} copied={copied} onCopy={copyLink} onAnother={another} />;
  }

  return (
    <Reveal>
      <header className="mb-5 space-y-3 sm:mb-7">
        <h1 className="display" style={{ fontSize: 'clamp(2rem, 6vw, 2.75rem)' }}>
          New payment link
        </h1>
        <p className="max-w-md text-[15px] leading-relaxed text-ink-2">
          Set the amount you want to receive. The link gets its own one-time address, so it never shows your wallet.
        </p>
      </header>

      <Reveal delay={120} className="board">
        <div className="relative z-10">
          <Step label="Amount">
            <div className="field-shell">
              <div className="flex items-baseline gap-3">
                <input
                  inputMode="decimal"
                  value={amount}
                  onChange={e => setAmount(e.target.value.replace(/[^0-9.]/g, ''))}
                  placeholder="25.00"
                  className="field-input tabular text-3xl text-ink sm:text-4xl"
                  style={{ fontFamily: 'var(--font-display)', fontWeight: 700, letterSpacing: '-0.03em' }}
                />
                <span className="text-sm font-medium text-ink-mut">{USDC_SYMBOL}</span>
              </div>
            </div>
            <p className="text-xs text-ink-mut">You receive exactly this, from {MIN_LINK_USDC} up to {MAX_LINK_USDC.toLocaleString()} USDC.</p>
          </Step>

          <Step label="What it’s for" hint="Optional" last>
            <div className="field-shell">
              <input
                value={memo}
                onChange={e => setMemo(e.target.value)}
                maxLength={280}
                placeholder="Logo design, final files"
                className="field-input text-base"
              />
            </div>
            <p className="text-xs text-ink-mut">
              Your payer sees this, and so does anyone they share the link with. Leave out names and anything private.
            </p>
          </Step>
        </div>
      </Reveal>

      {error && (
        <Reveal className="mt-4">
          <p className="rounded-xl border px-4 py-3 text-sm" style={{ borderColor: 'rgba(194,65,47,0.4)', background: '#fdf3f1', color: 'var(--color-alarm-deep)' }}>
            {error}
          </p>
        </Reveal>
      )}

      <div className="mt-7 flex items-center justify-between gap-4">
        <Link href="/dashboard" className="text-[14px] font-medium text-ink-2 hover:text-ink">
          Your links
        </Link>
        <button onClick={handleCreate} disabled={submitting} className="btn-aqua">
          {submitting ? (
            <>
              <span className="inline-block h-3 w-3 rounded-full border-2 border-white/40 border-t-white spin-slow" />
              Creating
            </>
          ) : (
            <>
              Create link
              <ArrowRight size={15} strokeWidth={2.4} />
            </>
          )}
        </button>
      </div>
    </Reveal>
  );
}

function Step({
  label, hint, children, last = false,
}: { label: string; hint?: string; children: React.ReactNode; last?: boolean }) {
  return (
    <div className={`space-y-2.5 px-5 py-5 sm:px-6 ${last ? '' : 'border-b border-line-2'}`}>
      <div className="flex items-baseline justify-between">
        <span className="signage text-ink-mut">{label}</span>
        {hint && <span className="text-xs text-ink-dim">{hint}</span>}
      </div>
      {children}
    </div>
  );
}

function SuccessCard({ url, path, copied, onCopy, onAnother }: { url: string; path: string; copied: boolean; onCopy: () => void; onAnother: () => void }) {
  return (
    <Reveal className="space-y-6">
      <header className="space-y-3">
        <div className="flex items-center gap-2 text-sm font-medium text-grass-deep">
          <Lamp status="settled" /> Link created
        </div>
        <h1 className="display" style={{ fontSize: 'clamp(2rem, 6vw, 2.75rem)' }}>
          Send it to your payer.
        </h1>
        <p className="max-w-md text-[15px] leading-relaxed text-ink-2">
          Paste it into a message or an invoice. When it&apos;s paid, the USDC waits at the link&apos;s one-time address
          until you shield it from Your links.
        </p>
      </header>

      <div className="board">
        <div className="board-rail"><span className="rail-label">Your link</span></div>
        <div className="p-6">
          <div className="break-all rounded-lg bg-paper px-4 py-3 text-[14px] text-ink" style={{ fontFamily: 'var(--font-mono)' }}>{url}</div>
          <div className="mt-5 flex flex-wrap items-center gap-3">
            <button onClick={onCopy} className="btn-aqua">
              {copied ? (<><Check size={15} strokeWidth={2.8} /> Copied</>) : (<><Copy size={15} strokeWidth={2.4} /> Copy link</>)}
            </button>
            <Link href={path} className="btn-pearl">See what your payer sees</Link>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-6 text-[14px] font-medium">
        <button onClick={onAnother} className="inline-flex items-center gap-1.5 text-ink-2 hover:text-ink"><ArrowLeft size={14} strokeWidth={2.4} /> Create another</button>
        <Link href="/dashboard" className="inline-flex items-center gap-1.5 text-ink-2 hover:text-ink">Your links <ArrowRight size={14} strokeWidth={2.4} /></Link>
      </div>
    </Reveal>
  );
}
