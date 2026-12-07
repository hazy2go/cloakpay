import Link from 'next/link';
import { SiteFrame } from '@/components/SiteFrame';
import { Lamp } from '@/components/Board';
import { ScrollReveal } from '@/components/ScrollReveal';
import { DestinationsBoard } from '@/components/DestinationsBoard';
import { getRegistryFacts } from '@/lib/registry';
import { fetchMarkets } from '@/lib/oracle';

/**
 * Persuade. A stranger has to understand the mechanism and see the action
 * inside one viewport, in the board's own vocabulary.
 *
 * Registry rows are read server-side from the live SODAX config, so every
 * number on this page is a fact the product can stand behind. The claims this
 * replaced could not: "18 networks" (the registry says 21 settled, 12 wired),
 * "~8s median settle" (never measured), and "Open source" (repo is private).
 */

export const revalidate = 3600;

export default async function Home() {
  // Both read server-side so the page stays static: the registry says what
  // CloakPay takes payment from, the oracle says which of it has a price feed. Candles
  // themselves are fetched in the browser only once a row is opened.
  const [facts, markets] = await Promise.all([getRegistryFacts(), fetchMarkets()]);

  return (
    <SiteFrame>
      {/* ── The concourse ─────────────────────────────────────────────── */}
      <section className="relative mx-auto max-w-6xl px-5 pb-4 pt-8 sm:px-6 sm:pt-16">
        <div className="hero-veil" aria-hidden="true" />
        <div className="relative z-10 grid gap-10 lg:grid-cols-12 lg:gap-12">
          <div className="lg:col-span-6">
            <h1
              className="display display-sky"
              style={{ fontSize: 'clamp(2.6rem, 8.5vw, 5rem)' }}
            >
              Get paid from anywhere.
              <br />
              Privately.
            </h1>

            <p className="lede mt-6">
              Share one link. Whoever pays uses whatever they hold, on any network the
              SODAX API routes. You receive exact USDC into your private Cloak balance
              on Solana, and your wallet never appears in the link or on-chain.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <Link href="/create" className="btn-gel">
                Create a payment link
              </Link>
              <a
                href="https://docs.sodax.com"
                target="_blank"
                rel="noreferrer"
                className="btn-pearl"
              >
                The SODAX API
              </a>
            </div>

            {/* Given its own glazed ground rather than left on the photograph,
                where the bright cloud band destroys white small print. */}
            <p className="pane mt-6 px-4 py-3 text-[13px] leading-relaxed text-ink-2">
              <span className="relative z-10 block">
                Self-custodial: every transaction is signed in your own wallet.
                CloakPay never holds funds. The payer needs no Cloak account, no Solana
                wallet and no SOL.
              </span>
            </p>

            {/* The route, as an itinerary. Three stops reading top to bottom
                fills the column the board would otherwise tower over, and says
                the mechanism in the form the direction is built on. */}
            <ScrollReveal selector="li" stagger={110}>
              <ol className="mt-10 space-y-3">
              <Leg
                stop="Origin"
                title="You name the amount"
                body="Sign once to open your Cloak account, set a USDC amount and a memo. The link pays a one-time address only you can tie to yourself."
              />
              <Leg
                stop="Transfer"
                title="They pay with what they hold"
                body="Your payer connects any supported wallet and signs one transaction. The SODAX API quotes the trade and a permissioned solver fills it in USDC on Solana."
              />
              <Leg
                stop="Arrival"
                title="It goes private"
                body="From your dashboard, the USDC is shielded into Cloak's pool. Nothing on-chain links it to your wallet."
              />
              </ol>
            </ScrollReveal>
          </div>

          {/* ── The board. The thesis, at architectural scale. ─────────── */}
          <div className="lg:col-span-6">
            <DestinationsBoard facts={facts} markets={markets.symbols} />
          </div>
        </div>
      </section>

      {/* ── The close ─────────────────────────────────────────────────── */}
      <section className="mx-auto mt-20 max-w-6xl px-5 sm:mt-28 sm:px-6">
        <div className="pane pane-strong pane-gloss sheen overflow-hidden">
          <div className="relative z-10 flex flex-col items-start justify-between gap-6 p-7 sm:flex-row sm:items-center sm:p-10">
            <div className="max-w-lg">
              <h3
                className="display text-ink"
                style={{ fontSize: 'clamp(1.6rem, 4.5vw, 2.2rem)' }}
              >
                Stop publishing your wallet.
              </h3>
              <p className="mt-3 text-[15px] leading-relaxed text-ink-2">
                No custody and no fee from us. The payer covers network and solver
                costs, shielding is free, and CloakPay takes nothing on top.
              </p>
            </div>
            <Link href="/create" className="btn-gel shrink-0">
              Create a payment link
            </Link>
          </div>
        </div>
      </section>
    </SiteFrame>
  );
}

function Leg({ stop, title, body }: { stop: string; title: string; body: string }) {
  return (
    <li className="pane px-5 py-4">
      <div className="relative z-10 flex gap-3">
        <Lamp status="idle" className="mt-1.5" />
        <div className="min-w-0">
          <span className="signage text-aqua-deep">{stop}</span>
          <h3 className="mt-1.5 text-[16px] font-semibold leading-snug text-ink">{title}</h3>
          <p className="mt-1 text-[14px] leading-relaxed text-ink-2">{body}</p>
        </div>
      </div>
    </li>
  );
}
