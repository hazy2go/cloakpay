'use client';

/**
 * Showcase mode: the whole flow with no wallet and no money, for demos.
 *
 * Turned on with `?showcase=1` on any page and off with `?showcase=0`; it lasts
 * for the tab (sessionStorage). Nothing here talks to a wallet, writes to the
 * database or signs anything. Quotes on the demo checkout are real reads from
 * the SODAX API; the payment itself is simulated.
 */

import { useEffect, useState } from 'react';

const FLAG = 'cloakpay:showcase';
const LINKS = 'cloakpay:showcase-links';

export function useShowcase(): boolean {
  const [on, setOn] = useState(false);
  useEffect(() => {
    const q = new URLSearchParams(window.location.search).get('showcase');
    if (q === '1') sessionStorage.setItem(FLAG, '1');
    if (q === '0') sessionStorage.removeItem(FLAG);
    setOn(sessionStorage.getItem(FLAG) === '1');
  }, []);
  return on;
}

/** A spend key that is never used for anything on-chain. */
export const SHOWCASE_SPEND_KEY = new Uint8Array(32).fill(7);
export const SHOWCASE_WALLET = 'showcase';

export type ShowcaseLink = { id: string; amount: string; memo?: string; createdAt: number };

export function showcaseLinks(): ShowcaseLink[] {
  try {
    return JSON.parse(sessionStorage.getItem(LINKS) ?? '[]') as ShowcaseLink[];
  } catch {
    return [];
  }
}

export function addShowcaseLink(amount: string, memo?: string): ShowcaseLink {
  const link = { id: Math.random().toString(36).slice(2, 8), amount, memo, createdAt: Date.now() };
  sessionStorage.setItem(LINKS, JSON.stringify([link, ...showcaseLinks()]));
  return link;
}

export function showcaseLinkUrl(amount: string, memo?: string): string {
  const q = new URLSearchParams({ a: amount });
  if (memo) q.set('m', memo);
  return `/p/demo?${q}`;
}

export { DEMO_ADDRESSES } from './showcaseData';
