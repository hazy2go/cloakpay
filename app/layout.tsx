import type { Metadata } from "next";
import { Schibsted_Grotesk, Hanken_Grotesk, IBM_Plex_Mono } from "next/font/google";
import "./globals.css";
import { Providers } from "./providers";

/* Schibsted for headings, Hanken for reading, Plex Mono for every amount,
   address and form label, the way a cheque prints its fields. */
const heading = Schibsted_Grotesk({ variable: "--font-heading", subsets: ["latin"], weight: ["500", "600", "700"] });
const body = Hanken_Grotesk({ variable: "--font-body", subsets: ["latin"], weight: ["400", "500", "600"] });
const plex = IBM_Plex_Mono({ variable: "--font-plex", subsets: ["latin"], weight: ["400", "500"] });

const TITLE = "CloakPay: payment links that keep your wallet private";
const DESCRIPTION =
  "Get paid in USDC from any network the SODAX API routes, without publishing your wallet. Every payment lands at a one-time address and is shielded into your private Cloak balance.";
const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

export const metadata: Metadata = {
  metadataBase: new URL(SITE_URL),
  title: TITLE,
  description: DESCRIPTION,
  applicationName: "CloakPay",
  keywords: ["private payments", "payment links", "USDC", "Solana", "Cloak", "SODAX"],
  openGraph: { type: "website", siteName: "CloakPay", title: TITLE, description: DESCRIPTION, url: SITE_URL },
  twitter: { card: "summary", title: TITLE, description: DESCRIPTION },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className={`${heading.variable} ${body.variable} ${plex.variable} h-full`}>
      <body className="min-h-full">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
