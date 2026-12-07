import Link from 'next/link';
import { SiteFrame } from '@/components/SiteFrame';

export default function NotFound() {
  return (
    <SiteFrame>
      <section className="mx-auto max-w-xl px-5 py-24 sm:px-6">
        <span className="signage text-ink-mut">Not found</span>
        <h1 className="display mt-4" style={{ fontSize: 'clamp(2rem, 6vw, 2.75rem)' }}>
          There&apos;s no payment request at this address.
        </h1>
        <p className="mt-4 text-[15px] leading-relaxed text-ink-2">
          Check the link with the person who sent it. Requests expire after 30 days, so they may need to send a new one.
        </p>
        <div className="mt-8 flex flex-wrap gap-3">
          <Link href="/" className="btn-pearl">Go to CloakPay</Link>
          <Link href="/create" className="btn-aqua">Create a link</Link>
        </div>
      </section>
    </SiteFrame>
  );
}
