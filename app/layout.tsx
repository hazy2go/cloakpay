import type { Metadata } from "next";
import { DM_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";
import { Ambient } from "@/components/Ambient";

/* Selawik carries display and UI; it is declared as @font-face in globals.css
   and self-hosted from /public/fonts. DM Mono stays for hashes, addresses and
   amounts — real measurement, not a technical costume. */
const dmMono = DM_Mono({
  variable: "--font-dm-mono",
  subsets: ["latin"],
  weight: ["400", "500"],
});

const TITLE = "CloakPay — Private payment links";
const DESCRIPTION =
  "A payment link anyone can pay from any network SODAX routes, with whatever they hold. You receive exact USDC into your private Cloak balance on Solana.";
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  applicationName: "CloakPay",
  authors: [{ name: "CloakPay" }],
  keywords: ["SODAX", "Cloak", "private payments", "payment links", "USDC", "Solana"],
  icons: {
    // Sized set, not one 2.2 MB plate served as favicon, shortcut, apple-touch
    // icon and a 28px wordmark all at once.
    icon: [
      { url: "/icon-64.png", type: "image/png", sizes: "64x64" },
      { url: "/icon-512.png", type: "image/png", sizes: "512x512" },
    ],
    shortcut: ["/icon-64.png"],
    apple: [{ url: "/apple-icon.png", sizes: "180x180", type: "image/png" }],
  },
  openGraph: {
    type: "website",
    siteName: "CloakPay",
    title: TITLE,
    description: DESCRIPTION,
    url: SITE_URL,
  },
  twitter: {
    card: "summary_large_image",
    title: TITLE,
    description: DESCRIPTION,
  },
};

const DIRECTION_CONTRACT = `
THESIS: A cross-chain payment is an itinerary — origin, transfer at the Sonic hub,
destination, and a wait nobody can shorten. This surface is a transit information
system, refusing the category default of a centred hero over a gradient.
OWN-WORLD: Frutiger Aero, wayfinding register. Self-hosted photographic sky; glazed
panes with lit top edge and shaded underside; brushed-aluminium rails; gel lozenge
buttons with specular caps; status lamps in live cyan, transit amber, settled green.
Selawik (Segoe UI metric-compatible, SIL OFL) — the actual Aero-era face.
STORY: A stranger arrives from someone else's link, reads the board, understands the
route in seconds, and pays with what they already hold.
FIRST VIEWPORT: Sky full-bleed, darkened across the top third where display type
sits. Headline upper-left in white. A glazed departures board floats over the
waterline carrying live SODAX registry rows. Gel CTA docked at the board's foot.
FORM: Departures, Aero-glazed. Candidate 5 of 7 renditions derived inside the pinned
world. Seed key dd32f173.
FINISH: unreviewed and undocumented is unfinished; this build ends with the finish
review, the verdict, and DESIGN.md
`;

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${dmMono.variable} h-full`}>
      <body className="min-h-full">
        <div dangerouslySetInnerHTML={{ __html: `<!--${DIRECTION_CONTRACT}-->` }} />
        <div className="sky-plate" aria-hidden="true" />
        <Ambient />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
