/**
 * Hand-rolled input validators. No external deps.
 * Throws on invalid input — caller catches and returns 400.
 */

import { isValidAddressForChain } from './chains';

export class ValidationError extends Error {
  constructor(public field: string, message: string) {
    super(`${field}: ${message}`);
    this.name = 'ValidationError';
  }
}

export function assertString(field: string, v: unknown, opts: { min?: number; max: number }): string {
  if (typeof v !== 'string') throw new ValidationError(field, 'must be a string');
  if (opts.min !== undefined && v.length < opts.min) throw new ValidationError(field, `too short (min ${opts.min})`);
  if (v.length > opts.max) throw new ValidationError(field, `too long (max ${opts.max})`);
  return v;
}

export function assertEvmAddress(field: string, v: unknown): `0x${string}` {
  const s = assertString(field, v, { max: 42, min: 42 });
  if (!/^0x[0-9a-fA-F]{40}$/.test(s)) throw new ValidationError(field, 'invalid EVM address');
  return s.toLowerCase() as `0x${string}`;
}

/**
 * Validate an address against the family for the given chain key. Each chain
 * type has its own address format. Catches address-format-confusion attacks
 * (e.g. submitting an EVM address but claiming the chain is Solana).
 */
export function assertAddressForChain(field: string, v: unknown, chainKey: string): string {
  const s = assertString(field, v, { max: 128 });
  if (!isValidAddressForChain(s, chainKey)) {
    throw new ValidationError(field, `invalid address for ${chainKey}`);
  }
  return s;
}

export function assertOneOf<T extends readonly string[]>(field: string, v: unknown, allowed: T): T[number] {
  const s = assertString(field, v, { max: 64 });
  if (!allowed.includes(s)) throw new ValidationError(field, `must be one of ${allowed.join(', ')}`);
  return s as T[number];
}

const DECIMAL_RE = /^(0|[1-9]\d{0,17})(\.\d{1,18})?$/;
export function assertDecimal(field: string, v: unknown, opts: { maxDecimals: number }): string {
  const s = assertString(field, v, { max: 40 });
  if (!DECIMAL_RE.test(s)) throw new ValidationError(field, 'not a positive decimal');
  if (Number(s) <= 0) throw new ValidationError(field, 'must be greater than zero');
  const dec = s.split('.')[1]?.length ?? 0;
  if (dec > opts.maxDecimals) throw new ValidationError(field, `too many decimals (max ${opts.maxDecimals})`);
  return s;
}

export function assertNonNegInt(field: string, v: unknown, max: number): number {
  const n = typeof v === 'number' ? v : Number(v);
  if (!Number.isInteger(n) || n < 0 || n > max) throw new ValidationError(field, `must be integer in [0, ${max}]`);
  return n;
}

export function optional<T>(v: unknown, parse: (val: unknown) => T): T | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  return parse(v);
}
