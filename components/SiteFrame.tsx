import Link from 'next/link';
import { Wordmark } from './Wordmark';

/**
 * Concourse shell. The header is a glazed rail spanning the surface the way a
 * terminal's signage band does, rather than a floating pill: it belongs to the
 * building, not to the page.
 */
export function SiteFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative flex min-h-screen flex-col">
      <header className="relative z-30">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-4 sm:px-6 sm:py-5">
          <Wordmark />
          <nav className="flex items-center gap-2">
            <Link
              href="/dashboard"
              className="on-sky-2 signage px-2 transition-opacity hover:opacity-75"
            >
              Your links
            </Link>
            <Link href="/create" className="btn-pearl h-10 px-4 text-[14px]">
              Create a link
            </Link>
          </nav>
        </div>
      </header>

      <main className="relative z-10 flex-1">{children}</main>

      <footer className="relative z-10 mt-20">
        <div className="mx-auto max-w-6xl px-5 pb-10 sm:px-6">
          <div className="pane px-5 py-4">
            <div className="relative z-10 flex flex-col items-start justify-between gap-3 sm:flex-row sm:items-center">
              <span className="text-sm text-ink-2">
                Payments in through the{' '}
                <a
                  href="https://sodax.com"
                  target="_blank"
                  rel="noreferrer"
                  className="font-semibold text-ink transition-colors hover:text-aqua-deep"
                  style={{
                    textDecoration: 'underline',
                    textDecorationColor: 'var(--color-aqua)',
                    textUnderlineOffset: '4px',
                  }}
                >
                  SODAX API
                </a>
                , private on Solana through{' '}
                <a href="https://cloak.ag" target="_blank" rel="noreferrer" className="font-semibold text-ink hover:text-aqua-deep">Cloak</a>
              </span>
              <span className="signage text-ink-mut">
                <a href="https://docs.sodax.com" target="_blank" rel="noreferrer" className="hover:text-ink">Docs</a>
                <span className="mx-2 text-ink-dim">·</span>
                <a href="https://builders.sodax.com" target="_blank" rel="noreferrer" className="hover:text-ink">Builders</a>
                <span className="mx-2 text-ink-dim">·</span>
                <a href="https://sodax.com" target="_blank" rel="noreferrer" className="hover:text-ink">sodax.com</a>
              </span>
            </div>
          </div>
        </div>
      </footer>
    </div>
  );
}
