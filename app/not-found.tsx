import Link from 'next/link';
import { SiteFrame } from '@/components/SiteFrame';
import { ArrowRight } from 'lucide-react';

export default function NotFound() {
  return (
    <SiteFrame>
      <section className="relative">
        <div className="relative mx-auto max-w-xl px-6 py-24 text-center">
          <div className="pane pane-strong pane-gloss p-12">
            <div className="relative z-10">
              <p className="text-sm font-semibold text-ink-mut">404 — not found</p>
              <h1
                className="mt-5 text-ink"
                style={{
                  fontFamily: 'var(--font-ui)',
                  fontWeight: 600,
                  fontSize: 'clamp(2.25rem, 5vw, 3.25rem)',
                  letterSpacing: '-0.02em',
                  lineHeight: 1.05,
                }}
              >
                This link doesn&apos;t <span className="mark-aqua">exist</span>.
              </h1>
              <p
                className="mx-auto mt-5 max-w-md text-ink-2"
                style={{ fontFamily: 'var(--font-ui)', fontSize: '15px', lineHeight: 1.55 }}
              >
                It may have been mistyped, or it expired — payment links stop being payable after 30 days. You can create a fresh one in seconds.
              </p>
              <div className="mt-9 flex items-center justify-center gap-3">
                <Link href="/create" className="btn-aqua">
                  Create a payment link
                  <ArrowRight size={15} strokeWidth={2.6} />
                </Link>
                <Link href="/" className="btn-pearl">Back to home</Link>
              </div>
            </div>
          </div>
        </div>
      </section>
    </SiteFrame>
  );
}
