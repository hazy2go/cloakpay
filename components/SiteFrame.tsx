import Link from 'next/link';
import { Wordmark } from './Wordmark';

export function SiteFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex min-h-screen flex-col">
      <header className="border-b border-line bg-paper/90 backdrop-blur supports-[backdrop-filter]:bg-paper/75 sticky top-0 z-30">
        <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-3 px-5 sm:px-6">
          <Wordmark />
          <nav className="flex items-center gap-1 sm:gap-2">
            <Link href="/dashboard" className="rounded-lg px-3 py-2 text-[14px] font-medium text-ink-2 hover:text-ink">
              Your links
            </Link>
            <Link href="/create" className="btn-aqua h-9 px-4 text-[14px]">
              Create a link
            </Link>
          </nav>
        </div>
      </header>

      <main className="flex-1">{children}</main>

      <footer className="mt-24 border-t border-line">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-5 py-8 text-[13px] text-ink-mut sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <span>
            Self-custodial. CloakPay never holds funds or learns your wallet.
          </span>
          <span className="flex flex-wrap items-center gap-x-4 gap-y-1">
            <span>
              Payments routed by{' '}
              <a href="https://docs.sodax.com" target="_blank" rel="noreferrer" className="font-medium text-ink-2 hover:text-ink">SODAX</a>
            </span>
            <span>
              Privacy by{' '}
              <a href="https://cloak.ag" target="_blank" rel="noreferrer" className="font-medium text-ink-2 hover:text-ink">Cloak</a>
            </span>
          </span>
        </div>
      </footer>
    </div>
  );
}
