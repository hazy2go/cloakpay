/**
 * The receiver's keys. Browser only; nothing here is ever sent to the server.
 *
 * One Solana signature over Cloak's own account message gives the spend key, by
 * Cloak's rule (`spendKeyFromSignature("solana", sig)` = SHA-512(sig)[0..32]).
 * That is the same account the Cloak app and cloak.ag open for the wallet, so
 * shielded money lands where the receiver already looks.
 *
 * Receiving addresses are CloakPay's own, derived from that spend key:
 *
 *     seed_i = HMAC-SHA512(key = spendKey, "cloakpay_receiver_v1:" + i)[0..32]
 *     R_i    = ed25519 keypair from seed_i
 *
 * Deliberately NOT `deriveBridgeReceiver`: since @cloak.dev/sdk 0.2.23 Cloak
 * screens its bridge receivers and refuses (or burns) money that its own bridge
 * did not deliver, and those indices are shared with the receiver's cloak.ag
 * deposits. See SPEC.md §4.
 *
 * R_i is deterministic, so a cleared browser loses nothing: rescan 0..N.
 */

import { hmac } from '@noble/hashes/hmac';
import { sha512 } from '@noble/hashes/sha2';
import { Keypair } from '@solana/web3.js';

export const RECEIVER_LABEL = 'cloakpay_receiver_v1:';

/** Must match @cloak.dev/sdk's CLOAK_ACCOUNT_MESSAGE byte for byte (checked at runtime in openAccount). */
export const CLOAK_ACCOUNT_MESSAGE_TEXT =
  'Cloak shielded transfer key v1\n\nSigning this message derives your private Cloak receive address on this device. It does not approve a transaction and moves no funds.';

export type SignMessage = (message: Uint8Array) => Promise<Uint8Array>;

export class NonDeterministicWalletError extends Error {
  constructor() {
    super(
      'This wallet signed the same message two different ways, so it cannot open a Cloak account. ' +
        'Use a standard Solana wallet such as Phantom, Solflare or Backpack.',
    );
  }
}

/**
 * Opens the receiver's Cloak account. Asks the wallet to sign twice the first
 * time on this device, to prove it signs deterministically (a wallet that does
 * not would strand every note under a key it can never produce again).
 */
export async function openAccount(signMessage: SignMessage, walletAddress: string): Promise<Uint8Array> {
  const cloak = await import('@cloak.dev/sdk');
  if (cloak.CLOAK_ACCOUNT_MESSAGE !== CLOAK_ACCOUNT_MESSAGE_TEXT) {
    throw new Error('Cloak changed its account message. Update CloakPay before signing.');
  }
  const message = new TextEncoder().encode(cloak.CLOAK_ACCOUNT_MESSAGE);
  const first = await signMessage(message);
  const checkedKey = `cloakpay:deterministic:${walletAddress}`;
  if (!localStorage.getItem(checkedKey)) {
    const second = await signMessage(message);
    if (!equalBytes(first, second)) throw new NonDeterministicWalletError();
    localStorage.setItem(checkedKey, '1');
  }
  return cloak.spendKeyFromSignature('solana', first);
}

/** The 32-byte seed for receiving address `index`. */
export function receiverSeed(spendKey: Uint8Array, index: number): Uint8Array {
  if (!Number.isInteger(index) || index < 0 || index > 100_000) throw new Error('bad receiver index');
  return hmac(sha512, spendKey, new TextEncoder().encode(`${RECEIVER_LABEL}${index}`)).slice(0, 32);
}

/** Base58 receiving address for `index`. */
export function receiverAddress(spendKey: Uint8Array, index: number): string {
  return Keypair.fromSeed(receiverSeed(spendKey, index)).publicKey.toBase58();
}

/** A Cloak (kit) signer for `index`, for depositFromDerivedKey. */
export async function receiverSigner(spendKey: Uint8Array, index: number) {
  const { signerFromSecretKey } = await import('@cloak.dev/sdk');
  return signerFromSecretKey(receiverSeed(spendKey, index));
}

function equalBytes(a: Uint8Array, b: Uint8Array): boolean {
  if (a.length !== b.length) return false;
  let d = 0;
  for (let i = 0; i < a.length; i++) d |= a[i] ^ b[i];
  return d === 0;
}

// ---------------------------------------------------------------------------
// The index list: a cache, not a store you must keep
// ---------------------------------------------------------------------------

/**
 * Which indices this browser has handed out, and the link id each one went to.
 * Encrypted with a key derived from the spend key, so a stranger reading
 * localStorage learns nothing, and keyed by a hash of the spend key so two
 * Cloak accounts on one browser keep separate lists.
 */
export type IssuedLink = { index: number; linkId: string; amount: string; memo?: string; createdAt: number };

async function storeKey(spendKey: Uint8Array): Promise<{ name: string; key: CryptoKey }> {
  const material = hmac(sha512, spendKey, new TextEncoder().encode('cloakpay_local_store_v1'));
  const name = `cloakpay:links:${toHex(material.slice(32, 40))}`;
  const key = await crypto.subtle.importKey('raw', material.slice(0, 32), 'AES-GCM', false, ['encrypt', 'decrypt']);
  return { name, key };
}

export async function loadIssued(spendKey: Uint8Array): Promise<IssuedLink[]> {
  const { name, key } = await storeKey(spendKey);
  const raw = localStorage.getItem(name);
  if (!raw) return [];
  try {
    const [ivHex, ctHex] = raw.split('.');
    const pt = await crypto.subtle.decrypt({ name: 'AES-GCM', iv: fromHex(ivHex) }, key, fromHex(ctHex));
    return JSON.parse(new TextDecoder().decode(pt)) as IssuedLink[];
  } catch {
    return [];
  }
}

export async function saveIssued(spendKey: Uint8Array, links: IssuedLink[]): Promise<void> {
  const { name, key } = await storeKey(spendKey);
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const ct = new Uint8Array(
    await crypto.subtle.encrypt({ name: 'AES-GCM', iv }, key, new TextEncoder().encode(JSON.stringify(links))),
  );
  localStorage.setItem(name, `${toHex(iv)}.${toHex(ct)}`);
}

export function nextIndex(issued: IssuedLink[]): number {
  return issued.reduce((m, l) => Math.max(m, l.index + 1), 0);
}

function toHex(b: Uint8Array): string {
  return Array.from(b, x => x.toString(16).padStart(2, '0')).join('');
}

function fromHex(h: string): Uint8Array<ArrayBuffer> {
  const out = new Uint8Array(new ArrayBuffer(h.length / 2));
  for (let i = 0; i < out.length; i++) out[i] = parseInt(h.slice(i * 2, i * 2 + 2), 16);
  return out;
}
