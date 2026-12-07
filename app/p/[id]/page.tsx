import { getLink } from '@/lib/storage';
import { notFound } from 'next/navigation';
import { Checkout } from './Checkout';
import { USDC_SYMBOL } from '@/lib/constants';
import { SiteFrame } from '@/components/SiteFrame';
import { Lamp } from '@/components/Board';
import { ArrowLeft, Check } from 'lucide-react';
import Link from 'next/link';
import { fetchMarkets } from '@/lib/oracle';

export default async function PaymentLinkPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const link = await getLink(id);
  if (!link) notFound();

  // Which symbols the oracle prices, resolved once on the server. Candles
  // themselves are fetched in the browser, on demand, as the payer switches
  // tokens — this is only the list that says which switches are live.
  const markets = await fetchMarkets();

  return (
    <SiteFrame>
      <section className="relative">
        <div className="relative mx-auto max-w-xl px-6 py-10 sm:py-14">
          {/* On the sky, so white — ink-on-glass is invisible up here. */}
          <div className="mb-5 flex items-center justify-between">
            <span
              className="signage flex items-center gap-2"
              style={{ color: 'rgba(255,255,255,0.94)', textShadow: '0 1px 2px rgba(3,26,56,0.55)' }}
            >
              <Lamp status="live" />
              Private payment request
            </span>
            <Link
              href="/"
              className="signage transition-opacity hover:opacity-75"
              style={{ color: 'rgba(255,255,255,0.88)', textShadow: '0 1px 2px rgba(3,26,56,0.55)' }}
            >
              <ArrowLeft size={13} strokeWidth={2.6} /> Home
            </Link>
          </div>

          <div className="board">
            <div className="relative z-10 grid gap-px sm:grid-cols-[1fr_auto]">
              <div className="p-8 sm:p-10">
                <div className="signage text-ink-mut">Amount due</div>
                <div
                  className="tabular mt-3 flex items-baseline gap-3 text-ink"
                  style={{
                    fontFamily: 'var(--font-ui)',
                    fontWeight: 700,
                    fontSize: 'clamp(3.5rem, 9vw, 6rem)',
                    letterSpacing: '-0.025em',
                    lineHeight: 0.95,
                  }}
                >
                  {link.amount}
                  <span className="text-sm font-semibold text-ink-2" style={{ textShadow: 'none' }}>
                    {USDC_SYMBOL}
                  </span>
                </div>
                {link.memo && (
                  <p className="mt-5 max-w-md text-ink-2" style={{ fontFamily: 'var(--font-ui)', fontSize: '15px', lineHeight: 1.55 }}>
                    &ldquo;{link.memo}&rdquo;
                  </p>
                )}
              </div>
              <div className="border-t border-[rgba(8,42,92,0.10)] p-8 sm:min-w-[14rem] sm:border-t-0 sm:p-10">
                <Meta label="Settles on" value="Solana" />
                <Meta
                  label="Pays to"
                  value={`${link.receivingAddress.slice(0, 6)}…${link.receivingAddress.slice(-4)}`}
                  mono
                />
                <Meta label="Then" value="Private, in Cloak" />
              </div>
            </div>

            <div className="relative z-10 p-6 sm:p-9" style={{ borderTop: '1px solid rgba(8,42,92,0.08)' }}>
              {link.settlement ? (
                <AlreadyPaid settledAt={link.settlement.settledAt} />
              ) : (
                <Checkout
                  link={{ id: link.id, amount: link.amount, receivingAddress: link.receivingAddress }}
                  markets={markets.symbols}
                />
              )}
            </div>
          </div>
        </div>
      </section>
    </SiteFrame>
  );
}

/**
 * Settlement is verified server-side against the solver before it is recorded, so a
 * link that reaches this state has genuinely been paid and must not be payable again.
 */
function AlreadyPaid({ settledAt }: { settledAt: number }) {
  return (
    <div className="flex items-center gap-4">
      <span
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold text-white"
        style={{
          background: 'linear-gradient(180deg, var(--color-grass) 0%, var(--color-grass-deep) 100%)',
          boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.5), 0 2px 8px rgba(45,122,58,0.4)',
        }}
      >
        <Check size={16} strokeWidth={3} />
      </span>
      <div>
        <div className="text-sm font-semibold text-grass-deep">This request has been paid</div>
        <p className="mt-0.5 text-sm text-ink-2">
          Settled {new Date(settledAt).toLocaleString()}. Nothing further is owed.
        </p>
      </div>
    </div>
  );
}

function Meta({ label, value, mono = false }: { label: string; value: string; mono?: boolean }) {
  return (
    <div className="mb-5 last:mb-0">
      <div className="signage text-ink-mut">{label}</div>
      <div
        className={`mt-1 text-ink ${mono ? 'text-sm' : 'text-base'}`}
        style={mono ? { fontFamily: 'var(--font-mono)' } : { fontFamily: 'var(--font-ui)' }}
      >
        {value}
      </div>
    </div>
  );
}
