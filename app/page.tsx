import Link from 'next/link';
import { ArrowRight, Lock } from 'lucide-react';
import { SiteFrame } from '@/components/SiteFrame';
import { getRegistryFacts } from '@/lib/registry';
import { shieldFee } from '@/lib/shieldFee';
import { Guilloche } from '@/components/Guilloche';

/** The network list is read from the SODAX API every ten minutes. */
export const revalidate = 600;

export default async function Home() {
  const [facts, fee] = await Promise.all([getRegistryFacts(), shieldFee().catch(() => null)]);
  const count = facts.destinations.length || 12;
  const feeUsdc = fee ? formatFee(fee.usdc) : null;
  const solPrice = fee ? (Number(fee.usdcPerSol) / 1e6).toFixed(2) : null;

  return (
    <SiteFrame tone="night">
      {/* ── Hero: the inside of the envelope ───────────────────────────── */}
      <section className="night -mt-px">
        <div className="relative mx-auto grid max-w-6xl items-center gap-14 px-5 pb-16 pt-14 sm:px-6 sm:pt-20 lg:grid-cols-[1.1fr_1fr] lg:gap-12 lg:pb-24">
          <div>
            <span className="signage night-signage">Private payment links · USDC on Solana</span>
            <h1 className="display mt-5" style={{ fontSize: 'clamp(2.7rem, 6.6vw, 4.9rem)' }}>
              Get paid. Keep your wallet to yourself.
            </h1>
            <p className="mt-6 max-w-[34rem] text-[17px] leading-relaxed text-night-ink/85">
              Send one link. Your payer pays with whatever they hold, on any of {count} networks. You get exact USDC in
              your private Cloak balance, and nothing on-chain ties the payment to you.
            </p>
            <div className="mt-9 flex flex-wrap items-center gap-3">
              <Link href="/create" className="btn-paper">
                Create a link <ArrowRight size={16} strokeWidth={2.4} />
              </Link>
              <a href="#how" className="btn-ghost-night">How it works</a>
            </div>
          </div>

          <div className="relative lg:pl-6">
            <Guilloche
              id="g-hero"
              className="absolute left-1/2 top-1/2 -translate-x-1/2 -translate-y-1/2 opacity-45"
              size={980}
            />
            <div className="relative">
              <Slip networks={count} />
            </div>
          </div>
        </div>

        <div className="relative border-t border-night-line/70">
          <dl className="mx-auto grid max-w-6xl grid-cols-2 gap-y-5 px-5 py-6 sm:px-6 md:grid-cols-4">
            <Fact label="Networks" value={String(count)} />
            <Fact label="Payable tokens" value={facts.tokens ? facts.tokens.toLocaleString() : '—'} />
            <Fact label="CloakPay fee" value="0" />
            <Fact label="Privacy fee now" value={feeUsdc ? `${feeUsdc} USDC` : '—'} />
          </dl>
        </div>
      </section>

      {/* ── The envelope, cut open ─────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-5 py-24 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.35fr] lg:gap-16">
          <div>
            <h2 className="display" style={{ fontSize: 'clamp(2rem, 4vw, 2.9rem)' }}>
              The payment is public. Who it paid is not.
            </h2>
            <p className="mt-5 text-[16px] leading-relaxed text-ink-2">
              Blockchains show everything, so CloakPay changes what &ldquo;everything&rdquo; is. Each link pays a fresh
              address that only you can tie to yourself, and that address moves the money into Cloak&apos;s shielded
              pool.
            </p>
            <p className="mt-5 text-[14px] leading-relaxed text-ink-mut">
              One habit keeps it that way: withdraw a different amount at a different time. A 250 USDC deposit followed
              by a 250 USDC withdrawal an hour later is easy to match.
            </p>
          </div>

          <div className="grid overflow-hidden rounded-[16px] border border-line shadow-[var(--shadow-2)] sm:grid-cols-2">
            <Ledger
              title="Printed on the outside"
              items={[
                'The payer’s transaction, on their network',
                'The amount, in USDC',
                'A one-time Solana address receiving it',
                'That address depositing into Cloak’s pool',
              ]}
            />
            <Ledger
              sealed
              title="Sealed inside"
              items={[
                'That the one-time address is yours',
                'Your wallet and everything it holds',
                'Your private balance',
                'Where the money goes next',
              ]}
            />
          </div>
        </div>
      </section>

      {/* ── How it works: a real sequence ──────────────────────────────── */}
      <section id="how" className="scroll-mt-20 border-y border-line bg-sheet">
        <div className="mx-auto max-w-6xl px-5 py-24 sm:px-6">
          <h2 className="display" style={{ fontSize: 'clamp(2rem, 4vw, 2.9rem)' }}>How it works</h2>
          <ol className="relative mt-14 grid gap-12 md:grid-cols-3 md:gap-8">
            <span aria-hidden="true" className="absolute left-0 right-0 top-[15px] hidden border-t border-dashed border-line md:block" />
            <Step
              n={1}
              who="You"
              title="Create a link"
              body="Connect the Solana wallet you use with Cloak and sign one message. Set an amount and a note. Your browser makes a one-time address for the link; your wallet never leaves your device."
            />
            <Step
              n={2}
              who="Your payer"
              title="Pay with anything"
              body="They open the link, connect any supported wallet and sign one transaction. The SODAX API quotes the trade, and a solver delivers your exact amount in USDC on Solana."
            />
            <Step
              n={3}
              who="You"
              title="Shield it"
              body="Open Your links and press Shield. The USDC moves into your private Cloak balance. The payer already covered the Solana gas, so your wallet never touches the address."
            />
          </ol>
        </div>
      </section>

      {/* ── What it costs ──────────────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-5 py-24 sm:px-6">
        <div className="grid gap-10 lg:grid-cols-[1fr_1.35fr] lg:gap-16">
          <div>
            <h2 className="display" style={{ fontSize: 'clamp(2rem, 4vw, 2.9rem)' }}>What it costs</h2>
            <p className="mt-5 text-[16px] leading-relaxed text-ink-2">
              CloakPay takes nothing. The payer covers the Solana gas that shields the payment, at cost, so you receive
              the full amount you asked for.
            </p>
          </div>
          <div className="board">
            <dl>
              <CostRow who="Payer" label="Their own network’s gas" value="Set by their network" />
              <CostRow
                who="Payer"
                label="Privacy fee"
                value={feeUsdc ? `${feeUsdc} USDC right now` : 'Priced at checkout'}
                note={
                  fee
                    ? `${(Number(fee.lamports) / 1e9).toFixed(4)} SOL of Solana gas and rent, at ${solPrice} USDC per SOL from the SODAX API. It moves with the SOL price.`
                    : 'The Solana gas and rent that shield the payment, at the live SOL price.'
                }
              />
              <CostRow who="You" label="Receiving and shielding" value="Free" />
              <CostRow who="You" label="Withdrawing from Cloak" value="0.45 USDC + 0.30%" note="Cloak’s fee, when you move money out of your private balance." />
              <CostRow who="Us" label="CloakPay" value="0" last />
            </dl>
          </div>
        </div>
      </section>

      {/* ── Networks ───────────────────────────────────────────────────── */}
      <section className="mx-auto max-w-6xl px-5 sm:px-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <h2 className="display" style={{ fontSize: 'clamp(2rem, 4vw, 2.9rem)' }}>Pay from {count} networks</h2>
          <p className="max-w-sm text-[14px] leading-relaxed text-ink-mut">
            Read live from the SODAX API. Your payer needs gas on their own network and nothing else: no Solana wallet,
            no SOL.
          </p>
        </div>
        <ul className="mt-10 grid grid-cols-2 gap-px overflow-hidden rounded-[14px] border border-line bg-line sm:grid-cols-3 lg:grid-cols-4">
          {facts.destinations.map(d => (
            <li key={d.key} className="flex items-baseline justify-between gap-3 bg-sheet px-5 py-4">
              <span className="text-[15px] font-semibold text-ink">{d.name}</span>
              <span className="tabular text-[12px] text-ink-mut" style={{ fontFamily: 'var(--font-mono)' }}>
                {d.tokens} tokens
              </span>
            </li>
          ))}
          {/* Blank cells so the last row of each grid width ends flush. */}
          {gridFillers(facts.destinations.length).map(f => (
            <li key={f.key} aria-hidden="true" className={`bg-sheet ${f.className}`} />
          ))}
        </ul>
      </section>

      {/* ── Close ──────────────────────────────────────────────────────── */}
      <section className="mx-auto mt-24 max-w-6xl px-5 sm:px-6">
        <div className="night flex flex-col items-start justify-between gap-8 rounded-[20px] px-7 py-12 sm:px-12 md:flex-row md:items-center">
          <Guilloche id="g-close" className="absolute -right-32 top-1/2 -translate-y-1/2 opacity-40" size={520} />
          <div className="relative">
            <h2 className="display" style={{ fontSize: 'clamp(1.8rem, 3.6vw, 2.6rem)' }}>
              Your next invoice, without your address on it.
            </h2>
            <p className="mt-3 text-[15px] text-night-mut">From 2 USDC. Takes about a minute.</p>
          </div>
          <Link href="/create" className="btn-paper relative shrink-0">
            Create a link <ArrowRight size={16} strokeWidth={2.4} />
          </Link>
        </div>
      </section>
    </SiteFrame>
  );
}

/** Empty cells to finish the last row at 2, 3 and 4 columns (base, sm, lg). */
function gridFillers(n: number): { key: string; className: string }[] {
  const out: { key: string; className: string }[] = [];
  const add = (cols: number, className: string) => {
    for (let i = 0; i < (cols - (n % cols)) % cols; i++) out.push({ key: `${cols}-${i}`, className });
  };
  add(2, 'sm:hidden');
  add(3, 'hidden sm:block lg:hidden');
  add(4, 'hidden lg:block');
  return out;
}

function formatFee(units: bigint): string {
  const v = Number(units) / 1e6;
  return v < 0.01 ? '<0.01' : v.toFixed(2);
}

function Fact({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <dt className="signage night-signage">{label}</dt>
      <dd className="m-0 mt-1.5 text-[22px] font-extrabold tracking-[-0.02em] text-white tabular" style={{ fontFamily: 'var(--font-display)', fontStretch: '112%' }}>
        {value}
      </dd>
    </div>
  );
}

function CostRow({ who, label, value, note, last = false }: { who: string; label: string; value: string; note?: string; last?: boolean }) {
  return (
    <div className={`grid grid-cols-[4.5rem_1fr] gap-x-4 gap-y-1 px-6 py-4 sm:grid-cols-[5rem_1fr_auto] ${last ? '' : 'border-b border-line-2'}`}>
      <dt className="signage pt-0.5 text-ink-mut">{who}</dt>
      <dd className="m-0">
        <span className="text-[15px] font-medium text-ink">{label}</span>
        {note && <span className="mt-1 block text-[13px] leading-relaxed text-ink-mut">{note}</span>}
      </dd>
      <dd className="col-start-2 m-0 text-[15px] font-semibold text-ink tabular sm:col-start-3 sm:text-right" style={{ fontFamily: 'var(--font-mono)', fontSize: 13.5 }}>
        {value}
      </dd>
    </div>
  );
}

/**
 * The signature: a payment request as the payer sees it. Everything is printed
 * plainly except the recipient, which the tint seals as the page loads.
 */
function Slip({ networks }: { networks: number }) {
  return (
    <div className="board slip" role="img" aria-label="Example payment request: 250 USDC for a logo design, payable from any network, recipient private">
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
    <div className={sealed ? 'night' : 'bg-sheet'}>
      <div className={`flex items-center gap-2 px-6 py-4 sm:px-7 ${sealed ? 'border-b border-night-line' : 'border-b border-line-2'}`}>
        {sealed && <Lock size={13} strokeWidth={2.6} className="text-night-mut" />}
        <span className={`signage ${sealed ? 'night-signage' : 'text-ink-mut'}`}>{title}</span>
      </div>
      <ul className="px-6 py-2 sm:px-7">
        {items.map(i => (
          <li
            key={i}
            className={`border-b py-3.5 text-[15px] last:border-0 ${sealed ? 'border-night-line/60 text-night-ink' : 'border-line-2 text-ink-2'}`}
          >
            {i}
          </li>
        ))}
      </ul>
    </div>
  );
}

function Step({ n, who, title, body }: { n: number; who: string; title: string; body: string }) {
  return (
    <li className="relative">
      <div className="flex items-center gap-3">
        <span className="step-no relative" style={{ width: 31, height: 31, fontSize: 12, color: '#fff', background: 'var(--color-ink)', borderColor: 'var(--color-ink)' }}>{n}</span>
        <span className="signage bg-sheet pr-2 text-ink-mut">{who}</span>
      </div>
      <h3 className="mt-6 text-[22px] font-extrabold tracking-[-0.02em] text-ink" style={{ fontFamily: 'var(--font-display)', fontStretch: '108%' }}>{title}</h3>
      <p className="mt-2.5 text-[15px] leading-relaxed text-ink-2">{body}</p>
    </li>
  );
}
