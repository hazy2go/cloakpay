import { getLink } from '@/lib/storage';
import { notFound } from 'next/navigation';
import { Check, Lock } from 'lucide-react';
import { Checkout } from './Checkout';
import { DemoCheckout, ShowcaseOnly } from './DemoCheckout';
import { DEMO_ADDRESSES } from '@/lib/showcaseData';
import { USDC_SYMBOL } from '@/lib/constants';
import { SiteFrame } from '@/components/SiteFrame';

export default async function PaymentLinkPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const { id } = await params;
  // Showcase mode's link: sample data, simulated payment (lib/showcase.ts).
  const demo = id === 'demo';
  const sp = demo ? await searchParams : {};
  const demoAmount = typeof sp.a === 'string' && /^\d+(\.\d{1,6})?$/.test(sp.a) ? sp.a : '250';
  const link = demo
    ? {
        id: 'demo',
        amount: demoAmount,
        memo: typeof sp.m === 'string' ? sp.m.slice(0, 280) : 'Logo design, final files',
        receivingAddress: DEMO_ADDRESSES[0],
        settlement: undefined,
      }
    : await getLink(id);
  if (!link) notFound();

  const page = (
      <section className="relative">
        {/* The inside of the envelope, behind the request slip. */}
        <div aria-hidden="true" className="absolute inset-x-0 top-0 h-[220px] sm:h-[280px]">
          <div className="night h-full" />
        </div>
        <div className="relative mx-auto max-w-xl px-5 py-10 sm:px-6 sm:py-16">
        <div className="board pane-strong">
          <div className="board-rail">
            <span className="rail-label">Payment request</span>
            <span className="seal-tag ml-auto"><Lock size={11} strokeWidth={2.6} /> Private recipient</span>
          </div>

          <div className="px-6 pt-7 sm:px-8">
            <div className="signage text-ink-mut">Amount</div>
            <div className="mt-2 flex items-baseline gap-2.5">
              <span className="display" style={{ fontSize: 'clamp(3rem, 10vw, 4.25rem)', letterSpacing: '-0.04em' }}>
                {link.amount}
              </span>
              <span className="text-[15px] font-semibold text-ink-mut">{USDC_SYMBOL}</span>
            </div>
          </div>

          <dl className="px-6 pb-2 pt-3 sm:px-8">
            {link.memo && <Field label="For">{link.memo}</Field>}
            <Field label="Pay to">
              <span className="flex flex-wrap items-center gap-3">
                <span className="sealed" title="A one-time address made for this request">
                  <span className="sealed-under">
                    {link.receivingAddress.slice(0, 6)}…{link.receivingAddress.slice(-6)}
                  </span>
                </span>
                <span className="text-[13px] text-ink-mut">One-time address</span>
              </span>
            </Field>
            <Field label="Settles as" last>USDC on Solana, then shielded in Cloak</Field>
          </dl>

          <div className="border-t border-line px-6 py-7 sm:px-8">
            {demo ? (
              <DemoCheckout amount={link.amount} />
            ) : link.settlement ? (
              <AlreadyPaid settledAt={link.settlement.settledAt} />
            ) : (
              <Checkout link={{ id: link.id, amount: link.amount, receivingAddress: link.receivingAddress }} />
            )}
          </div>
        </div>

        <p className="mt-5 text-center text-[13px] leading-relaxed text-ink-mut">
          You sign in your own wallet. CloakPay never holds the money.
        </p>
        </div>
      </section>
  );

  return <SiteFrame tone="night">{demo ? <ShowcaseOnly>{page}</ShowcaseOnly> : page}</SiteFrame>;
}

/** Settlement is verified server-side before it is recorded, so a paid link stays paid. */
function AlreadyPaid({ settledAt }: { settledAt: number }) {
  return (
    <div className="flex items-start gap-3">
      <span className="mt-0.5 inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-grass text-white">
        <Check size={15} strokeWidth={3} />
      </span>
      <div>
        <div className="text-[15px] font-semibold text-ink">This request is paid</div>
        <p className="mt-1 text-sm text-ink-2">
          Paid {new Date(settledAt).toLocaleString()}. Nothing more is owed.
        </p>
      </div>
    </div>
  );
}

function Field({ label, children, last = false }: { label: string; children: React.ReactNode; last?: boolean }) {
  return (
    <div className={`grid grid-cols-[5.25rem_1fr] items-center gap-3 sm:grid-cols-[6.5rem_1fr] py-3 ${last ? '' : 'border-b border-line-2'}`}>
      <dt className="signage text-ink-mut">{label}</dt>
      <dd className="m-0 text-[15px] text-ink">{children}</dd>
    </div>
  );
}
