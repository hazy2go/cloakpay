import Link from 'next/link';
import { ArrowRight, Lock } from 'lucide-react';
import { SiteFrame } from '@/components/SiteFrame';
import { getRegistryFacts } from '@/lib/registry';

/** The network list is read from the SODAX API every ten minutes. */
export const revalidate = 600;

export default async function Home() {
  const facts = await getRegistryFacts();
  const networks = facts.destinations.map(d => d.name);
  const count = networks.length || 12;

  return (
    <SiteFrame>
      {/* ── Hero: the request slip ─────────────────────────────────────── */}
      <section className="mx-auto grid max-w-6xl items-center gap-12 px-5 pb-20 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-[1.05fr_1fr] lg:gap-16">
        <div>
          <h1 className="display" style={{ fontSize: 'clamp(2.6rem, 6.4vw, 4.4rem)' }}>
            Get paid without publishing your wallet.
          </h1>
          <p className="lede mt-6">
            Send one link. Your payer uses whatever they hold, on any of {count} networks. You receive exact USDC
            in your private Cloak balance, and nothing on-chain connects the payment to you.
          </p>
          <div className="mt-8 flex flex-wrap items-center gap-3">
            <Link href="/create" className="btn-aqua">
              Create a link <ArrowRight size={16} strokeWidth={2.4} />
            </Link>
            <a href="#how" className="btn-pearl">How it works</a>
          </div>
          <p className="mt-6 flex items-center gap-2 text-[13px] text-ink-mut">
            <Lock size={13} strokeWidth={2.4} /> No account, no custody, no fee from us.
          </p>
        </div>

        <Slip networks={count} />
      </section>

      {/* ── What the chain sees ────────────────────────────────────────── */}
      <section className="border-y border-line bg-sheet">
        <div className="mx-auto max-w-6xl px-5 py-20 sm:px-6">
          <h2 className="display max-w-xl" style={{ fontSize: 'clamp(1.8rem, 3.6vw, 2.5rem)' }}>
            The payment is public. Who it paid is not.
          </h2>
          <p className="mt-4 max-w-2xl text-[16px] leading-relaxed text-ink-2">
            Blockchains show everything. CloakPay decides what &ldquo;everything&rdquo; includes: each link pays a fresh
            address that only you can tie to yourself, and that address moves the money into Cloak&apos;s shielded pool.
          </p>

          <div className="mt-12 grid gap-px overflow-hidden rounded-[14px] border border-line bg-line md:grid-cols-2">
            <Ledger
              title="Anyone can see"
              items={[
                'The payer’s transaction on their own network',
                'The amount, in USDC',
                'A one-time Solana address receiving it',
                'That address depositing into Cloak’s pool',
              ]}
            />
            <Ledger
              sealed
              title="Only you can see"
              items={[
                'That the one-time address belongs to you',
                'Your wallet, and everything else it holds',
                'Your private balance',
                'Where the money goes next',
              ]}
            />
          </div>
          <p className="mt-5 max-w-2xl text-[13px] leading-relaxed text-ink-mut">
            One habit keeps it that way: withdraw a different amount, at a different time. A 250 USDC deposit followed by
            a 250 USDC withdrawal an hour later is easy to match.
          </p>
        </div>
      </section>

      {/* ── How it works: a real sequence ──────────────────────────────── */}
      <section id="how" className="mx-auto max-w-6xl scroll-mt-20 px-5 py-20 sm:px-6">
        <h2 className="display" style={{ fontSize: 'clamp(1.8rem, 3.6vw, 2.5rem)' }}>How it works</h2>
        <ol className="mt-10 grid gap-5 md:grid-cols-3">
          <Step
            n={1}
            who="You"
            title="Create a link"
            body="Connect the Solana wallet you use with Cloak and sign one message. Set an amount and a note. Your browser makes a one-time address for the link; your wallet never leaves your device."
          />
          <Step
            n={2}
            who="Your payer"
            title="Pays with what they hold"
            body="They open the link, connect any supported wallet and sign one transaction. The SODAX API quotes the trade, and a solver delivers exactly your amount in USDC on Solana."
          />
          <Step
            n={3}
            who="You"
            title="Shield it"
            body="Open Your links and press Shield. The USDC moves into your private Cloak balance. The payer already covered the Solana gas at cost, so your wallet never touches the address."
          />
        </ol>
      </section>

      {/* ── Networks ───────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-5 sm:px-6">
        <div className="pane p-6 sm:p-8">
          <div className="flex flex-col gap-6 md:flex-row md:items-start md:justify-between">
            <div className="max-w-sm">
              <span className="signage text-ink-mut">Your payer can pay from</span>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-2">
                {facts.tokens > 0 ? `${facts.tokens.toLocaleString()} tokens across ${count} networks` : `${count} networks`}, read live from
                the SODAX API. They need gas on their own network, and nothing else: no Solana wallet, no SOL.
              </p>
            </div>
            <ul className="flex max-w-xl flex-wrap gap-2 md:justify-end">
              {networks.map(n => (
                <li key={n} className="rounded-lg border border-line px-3 py-1.5 text-[13px] text-ink-2">{n}</li>
              ))}
            </ul>
          </div>
        </div>

        <div className="mt-16 flex flex-col items-start justify-between gap-6 border-t border-line pt-12 sm:flex-row sm:items-center">
          <div>
            <h2 className="display" style={{ fontSize: 'clamp(1.6rem, 3vw, 2.1rem)' }}>Your next invoice, without your address on it.</h2>
            <p className="mt-2 text-[15px] text-ink-mut">From 2 USDC. Takes about a minute.</p>
          </div>
          <Link href="/create" className="btn-aqua shrink-0">
            Create a link <ArrowRight size={16} strokeWidth={2.4} />
          </Link>
        </div>
      </section>
    </SiteFrame>
  );
}

/**
 * The signature: a payment request as the payer sees it. Everything is printed
 * plainly except the recipient, which the tint seals as the page loads.
 */
function Slip({ networks }: { networks: number }) {
  return (
    <div className="board" role="img" aria-label="Example payment request: 250 USDC for a logo design, payable from any network, recipient private">
      <div className="board-rail">
        <span className="rail-label">Payment request</span>
        <span className="ml-auto font-mono text-[12px] text-ink-dim" style={{ fontFamily: 'var(--font-mono)' }}>
          cloakpay/p/7Hq2xV
        </span>
      </div>
      <div className="px-6 pb-2 pt-7 sm:px-8">
        <div className="signage text-ink-mut">Amount</div>
        <div className="mt-2 flex items-baseline gap-2.5">
          <span className="display" style={{ fontSize: 'clamp(2.8rem, 6vw, 3.8rem)', letterSpacing: '-0.04em' }}>250.00</span>
          <span className="text-[15px] font-semibold text-ink-mut">USDC</span>
        </div>
      </div>
      <dl className="px-6 pb-6 pt-3 sm:px-8">
        <SlipRow label="For">Logo design, final files</SlipRow>
        <SlipRow label="Pay with">{`Any token, any of ${networks} networks`}</SlipRow>
        <SlipRow label="Pay to">
          <span className="flex flex-wrap items-center gap-3">
            <span className="sealed">
              <span className="sealed-under">9xQeWv…PusVFin</span>
            </span>
            <span className="seal-tag"><Lock size={11} strokeWidth={2.6} /> Private</span>
          </span>
        </SlipRow>
        <SlipRow label="Lands in" last>Your private Cloak balance</SlipRow>
      </dl>
      <div className="board-dock">
        <span className="text-[13px] text-ink-mut">Exact amount, settled on Solana</span>
        <span className="btn-aqua pointer-events-none h-9 px-4 text-[14px]" aria-hidden="true">Pay 250 USDC</span>
      </div>
    </div>
  );
}

function SlipRow({ label, children, last = false }: { label: string; children: React.ReactNode; last?: boolean }) {
  return (
    <div className={`grid grid-cols-[5.25rem_1fr] items-center gap-3 sm:grid-cols-[6.5rem_1fr] py-3 ${last ? '' : 'border-b border-line-2'}`}>
      <dt className="signage text-ink-mut">{label}</dt>
      <dd className="m-0 text-[15px] text-ink">{children}</dd>
    </div>
  );
}

function Ledger({ title, items, sealed = false }: { title: string; items: string[]; sealed?: boolean }) {
  return (
    <div className="bg-sheet">
      <div className={`flex items-center gap-2 px-6 py-4 sm:px-8 ${sealed ? 'tint' : 'border-b border-line-2'}`}>
        {sealed && <Lock size={13} strokeWidth={2.6} className="text-aqua" />}
        <span className={`signage ${sealed ? 'text-aqua' : 'text-ink-mut'}`}>{title}</span>
      </div>
      <ul className="px-6 py-3 sm:px-8">
        {items.map(i => (
          <li key={i} className="border-b border-line-2 py-3 text-[15px] text-ink-2 last:border-0">{i}</li>
        ))}
      </ul>
    </div>
  );
}

function Step({ n, who, title, body }: { n: number; who: string; title: string; body: string }) {
  return (
    <li className="pane p-6">
      <div className="flex items-center gap-3">
        <span className="step-no">{n}</span>
        <span className="signage text-ink-mut">{who}</span>
      </div>
      <h3 className="mt-5 text-[19px] font-semibold tracking-[-0.015em] text-ink" style={{ fontFamily: 'var(--font-display)' }}>{title}</h3>
      <p className="mt-2 text-[15px] leading-relaxed text-ink-2">{body}</p>
    </li>
  );
}
