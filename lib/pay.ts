/**
 * Payment orchestration against the SODAX Swaps API, over HTTP.
 *
 * No `@sodax/sdk`. The browser calls the same-origin proxy (/api/sodax/*), which
 * adds the API key and forwards to https://api.sodax.com/v1/swaps. The flow is
 * the API's "submit-tx" path:
 *
 *   1. POST /quote                exact_input probes until the output lands on the invoice
 *   2. POST /allowance/check      EVM ERC-20 and Stellar only
 *      POST /approve              { tx, resetTx? } when the allowance is short
 *   3. POST /intents              { tx, intent, relayData }: tx is unsigned
 *   4. the payer's wallet signs and broadcasts tx on the source network
 *   5. POST /submit-tx            hand the broadcast tx to the backend, which relays,
 *                                 posts execution and notifies the solver itself
 *   6. GET  /submit-tx/status     poll until solved | failed
 *
 * Step 4 is the only one that needs a wallet library. We use the SODAX wallet
 * kit's providers purely as signers for the raw transaction the API built.
 */

import { SOLANA_CHAIN_KEY, SOLANA_USDC } from './constants';
import type { SodaxChainType } from './chains';
import { ChainKeys } from '@sodax/types';
import { RPC_URLS } from './rpc';

const XRP_RPC = RPC_URLS[ChainKeys.XRP_MAINNET] ?? 'https://xrplcluster.com';

// ---------------------------------------------------------------------------
// Transport
// ---------------------------------------------------------------------------

export class ApiError extends Error {
  constructor(public status: number, public body: unknown) {
    super(apiMessage(body) ?? `SODAX API error ${status}`);
    this.name = 'ApiError';
  }
}

function apiMessage(body: unknown): string | undefined {
  if (!body || typeof body !== 'object') return typeof body === 'string' ? body : undefined;
  const o = body as Record<string, unknown>;
  const m = o.message ?? o.error ?? (o.detail as Record<string, unknown> | undefined)?.message;
  if (Array.isArray(m)) return m.join('; ');
  return typeof m === 'string' ? m : undefined;
}

async function api<T>(
  path: string,
  init?: { method?: 'GET' | 'POST'; body?: unknown; search?: Record<string, string> },
): Promise<T> {
  const qs = init?.search ? `?${new URLSearchParams(init.search)}` : '';
  const res = await fetch(`/api/sodax/${path}${qs}`, {
    method: init?.method ?? 'GET',
    headers: init?.body ? { 'content-type': 'application/json' } : undefined,
    body: init?.body ? JSON.stringify(init.body) : undefined,
  });
  const text = await res.text();
  let body: unknown = text;
  try { body = JSON.parse(text); } catch { /* text */ }
  if (!res.ok) throw new ApiError(res.status, body);
  return body as T;
}

/** Retries 429 and 5xx with backoff. Only for idempotent calls (submit-tx is). */
async function apiRetry<T>(path: string, init: Parameters<typeof api>[1], attempts = 5): Promise<T> {
  let delay = 1_000;
  for (let i = 0; ; i++) {
    try {
      return await api<T>(path, init);
    } catch (e) {
      const retryable = e instanceof ApiError ? e.status === 429 || e.status >= 500 : true;
      if (!retryable || i >= attempts - 1) throw e;
      await sleep(delay);
      delay = Math.min(delay * 2, 8_000);
    }
  }
}

const sleep = (ms: number) => new Promise(r => setTimeout(r, ms));

// ---------------------------------------------------------------------------
// Tokens
// ---------------------------------------------------------------------------

export type ApiToken = { symbol: string; name: string; decimals: number; address: string; chainKey: string };

/**
 * Routable token count per chain key, from `GET /tokens`. A chain with zero is
 * listed by SODAX but not routable yet, so the checkout hides it.
 */
export async function fetchRoutableChains(): Promise<Record<string, number>> {
  const raw = await api<Record<string, unknown[]> | { data: Record<string, unknown[]> }>('tokens');
  const all = (raw && typeof raw === 'object' && 'data' in raw && !Array.isArray(raw.data) ? raw.data : raw) as Record<string, unknown[]>;
  return Object.fromEntries(Object.entries(all).map(([k, v]) => [k, Array.isArray(v) ? v.length : 0]));
}

export async function fetchTokens(chainKey: string): Promise<ApiToken[]> {
  const list = await api<ApiToken[] | { data: ApiToken[] }>(`tokens/${encodeURIComponent(chainKey)}`);
  const tokens = Array.isArray(list) ? list : list.data;
  // Paying Solana USDC into Solana USDC is a plain transfer, not a trade.
  return tokens.filter(t => !(t.chainKey === SOLANA_CHAIN_KEY && t.address === SOLANA_USDC));
}

// ---------------------------------------------------------------------------
// Quoting
// ---------------------------------------------------------------------------

export type PaymentQuote = {
  /** Input amount to send, including the slippage buffer. */
  inputAmount: bigint;
  /** Exactly the invoice amount: the receiving address must not get less. */
  minOutputAmount: bigint;
  fetchedAt: number;
  /** Output units per input unit, in display terms. */
  rate: number;
};

/** Slippage buffer applied to the solved input amount, in basis points. */
const BUFFER_BPS = 50n;
/** Stop iterating once two successive estimates agree to within this many bps. */
const CONVERGENCE_BPS = 10n;
const MAX_PROBES = 3;

const ceilDiv = (a: bigint, b: bigint) => (a + b - 1n) / b;

/**
 * The API quotes `exact_input` only (`exact_output` is a 400), but an invoice
 * fixes the output. So we probe with a trial input, rescale from the answer and
 * re-probe until the estimate stops moving: SodaxPay's loop, over HTTP.
 */
export async function fetchPaymentQuote({
  srcToken,
  targetOutput,
}: {
  srcToken: ApiToken;
  targetOutput: bigint;
}): Promise<{ ok: true; quote: PaymentQuote } | { ok: false; error: string }> {
  let input = scaleDecimals(targetOutput, 6, srcToken.decimals);
  if (input <= 0n) return { ok: false, error: 'Amount too small to route.' };

  let quoted = 0n;
  for (let probe = 0; probe < MAX_PROBES; probe++) {
    let res: { quotedAmount: string };
    try {
      res = await api('quote', {
        method: 'POST',
        body: {
          tokenSrc: srcToken.address,
          tokenSrcChainKey: srcToken.chainKey,
          tokenDst: SOLANA_USDC,
          tokenDstChainKey: SOLANA_CHAIN_KEY,
          amount: input.toString(),
          quoteType: 'exact_input',
        },
      });
    } catch (e) {
      return { ok: false, error: humanQuoteError(e) };
    }
    quoted = BigInt(res.quotedAmount);
    if (quoted <= 0n) return { ok: false, error: 'No liquidity for this pair.' };

    const next = ceilDiv(input * targetOutput, quoted);
    const converged = withinBps(next, input, CONVERGENCE_BPS);
    input = next;
    if (converged) break;
  }

  const inputAmount = ceilDiv(input * (10_000n + BUFFER_BPS), 10_000n);
  const rate = Number(quoted) / 1e6 / (Number(input) / 10 ** srcToken.decimals);
  return { ok: true, quote: { inputAmount, minOutputAmount: targetOutput, fetchedAt: Date.now(), rate } };
}

function humanQuoteError(e: unknown): string {
  const msg = e instanceof Error ? e.message : '';
  if (/liquidity/i.test(msg)) return 'No solver liquidity for this pair.';
  if (/amount/i.test(msg) && /small|minimum/i.test(msg)) return 'Amount too small for cross-network routing.';
  if (/pair|not supported|not found/i.test(msg)) return 'This token pair is not supported.';
  return msg ? `Quote unavailable (${msg})` : 'Quote unavailable.';
}

// ---------------------------------------------------------------------------
// Execution
// ---------------------------------------------------------------------------

export type PayPhase =
  | 'allowance'
  | 'approving'
  | 'building'
  | 'signing'
  | 'submitting'
  | 'relaying'
  | 'filling'
  | 'settled';

export type ApiIntent = Record<string, string | boolean>;

export type PayState = {
  phase: PayPhase;
  approvalTxHash?: string;
  srcTxHash?: string;
  hubTxHash?: string;
  fillTxHash?: string;
  /** Kept so a failed payment can be cancelled (POST /intents/cancel). */
  intent?: ApiIntent;
};

export type PayResult = { ok: true; state: PayState } | { ok: false; state: PayState; error: string };

type BuiltTx = { from?: string; to?: string; value?: string; data?: unknown } & Record<string, unknown>;
type CreatedIntent = { tx: BuiltTx; intent: ApiIntent; relayData: { address: string; payload: string } };

const APPROVAL_FAMILIES: ReadonlySet<SodaxChainType> = new Set(['EVM', 'STELLAR'] as const);
const NATIVE_SENTINELS = new Set([
  '0x0000000000000000000000000000000000000000',
  '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
]);

export function needsApproval(chainType: SodaxChainType, tokenAddress: string): boolean {
  if (!APPROVAL_FAMILIES.has(chainType)) return false;
  if (chainType === 'EVM' && NATIVE_SENTINELS.has(tokenAddress.toLowerCase())) return false;
  return true;
}

/** How long to watch for `solved` before handing the wait back to the payer. */
const SOLVE_TIMEOUT_MS = 10 * 60_000;
const STATUS_POLL_MS = 3_000;

/**
 * Runs a payment end to end, reporting each phase through `onProgress` as it starts.
 * Resolves once the solver has filled the intent, or the flow has failed.
 */
export async function executePayment({
  srcChainType,
  srcChainKey,
  srcAddress,
  receivingAddress,
  inputToken,
  quote,
  walletProvider,
  srcPublicKey,
  onProgress,
  signal,
}: {
  srcChainType: SodaxChainType;
  srcChainKey: string;
  srcAddress: string;
  /** The signer's public key, hex. Stacks only: /intents needs it to build the unsigned tx. */
  srcPublicKey?: string;
  receivingAddress: string;
  inputToken: string;
  quote: PaymentQuote;
  walletProvider: unknown;
  onProgress?: (state: PayState) => void;
  signal?: AbortSignal;
}): Promise<PayResult> {
  const state: PayState = { phase: 'allowance' };
  const emit = (next: Partial<PayState>) => {
    Object.assign(state, next);
    onProgress?.({ ...state });
  };
  const fail = (error: string): PayResult => ({ ok: false, state: { ...state }, error });

  let deadline: string;
  try {
    // Ten minutes on the hub clock: long enough for a slow wallet, short enough that a
    // stalled intent expires instead of sitting open.
    deadline = (await api<{ deadline: string }>('deadline', { search: { offsetSeconds: '600' } })).deadline;
  } catch (e) {
    return fail(`Could not reach the SODAX API (${errText(e)}).`);
  }

  const params = {
    srcChainKey,
    dstChainKey: SOLANA_CHAIN_KEY,
    inputToken,
    outputToken: SOLANA_USDC,
    inputAmount: quote.inputAmount.toString(),
    minOutputAmount: quote.minOutputAmount.toString(),
    deadline,
    allowPartialFill: false,
    srcAddress,
    dstAddress: receivingAddress,
  };

  // 1. Allowance and approval, where the token family has one. The check also
  //    confirms both ends can receive (trustlines and the like).
  try {
    emit({ phase: 'allowance' });
    const check = await api<{ valid: boolean; reason?: string; message?: string }>('allowance/check', {
      method: 'POST',
      body: params,
    });
    if (!check.valid) {
      if (check.reason !== 'allowance-insufficient') {
        return fail(check.message ?? `This payment cannot be delivered as built (${check.reason ?? 'unknown reason'}).`);
      }
      emit({ phase: 'approving' });
      const approval = await api<{ tx: BuiltTx; resetTx?: BuiltTx }>('approve', { method: 'POST', body: params });
      if (approval.resetTx) await signAndBroadcast(srcChainType, walletProvider, approval.resetTx);
      emit({ approvalTxHash: await signAndBroadcast(srcChainType, walletProvider, approval.tx) });
    }
  } catch (e) {
    return fail(walletOrApiError(e, 'Token approval failed.'));
  }

  // 2. Build the intent transaction.
  emit({ phase: 'building' });
  let created: CreatedIntent;
  try {
    let intentBody: Record<string, unknown> = params;
    if (srcChainType === 'STACKS') {
      // The API builds the Stacks tx unsigned and needs the signer's key to do it;
      // it checks the key derives srcAddress.
      const key = srcPublicKey ?? (await stacksPublicKey(walletProvider));
      if (!key) return fail('This Stacks wallet did not share its public key. Reconnect it and try again.');
      intentBody = { ...params, srcPublicKey: key };
    }
    created = await api<CreatedIntent>('intents', { method: 'POST', body: intentBody });
  } catch (e) {
    return fail(`Could not build the payment (${errText(e)}).`);
  }
  emit({ intent: created.intent });

  // 3. The payer signs and broadcasts it on the source network.
  emit({ phase: 'signing' });
  let srcTxHash: string;
  try {
    srcTxHash = await signAndBroadcast(srcChainType, walletProvider, created.tx);
  } catch (e) {
    return fail(walletOrApiError(e, 'The transaction was not sent.'));
  }
  emit({ srcTxHash });
  const submit = {
    txHash: srcTxHash,
    srcChainKey,
    walletAddress: srcAddress, // the source signer, not the destination
    intent: created.intent,
    relayData: created.relayData.payload, // the hex string, not the { address, payload } object
  };
  rememberPending(submit);

  // 4. Hand it to the backend. Idempotent on (txHash, srcChainKey), so retries are safe.
  emit({ phase: 'submitting' });
  try {
    await apiRetry('submit-tx', { method: 'POST', body: submit });
  } catch (e) {
    return fail(
      `The payment was sent but could not be handed to SODAX (${errText(e)}). ` +
        'Your funds are safe: reopen this page to retry, or cancel the intent below.',
    );
  }

  // 5. Poll the pipeline.
  emit({ phase: 'relaying' });
  const until = Date.now() + SOLVE_TIMEOUT_MS;
  while (Date.now() < until) {
    if (signal?.aborted) return fail('Stopped watching. The payment keeps going without this page.');
    try {
      const st = await trackPayment(srcTxHash, srcChainKey);
      if (st.hubTxHash && st.hubTxHash !== state.hubTxHash) emit({ hubTxHash: st.hubTxHash });
      if ((st.status === 'posting_execution' || st.status === 'posted_execution') && state.phase !== 'filling') {
        emit({ phase: 'filling' });
      }
      if (st.status === 'solved') {
        forgetPending(srcTxHash);
        emit({ phase: 'settled', fillTxHash: st.fillTxHash });
        return { ok: true, state: { ...state } };
      }
      if (st.status === 'failed') {
        return fail(st.userMessage ?? 'The solver could not fill this payment. Cancel the intent below to get your funds back.');
      }
    } catch {
      // A blip while polling is not a failed payment.
    }
    await sleep(STATUS_POLL_MS);
  }
  return fail('This is taking longer than usual. The payment keeps going; check back on this page.');
}

export type TrackedStatus = {
  status: string;
  hubTxHash?: string;
  fillTxHash?: string;
  userMessage?: string;
  intentCancelled?: boolean;
};

export async function trackPayment(txHash: string, srcChainKey: string): Promise<TrackedStatus> {
  const raw = await api<{ data?: Record<string, unknown> } & Record<string, unknown>>('submit-tx/status', {
    search: { txHash, srcChainKey },
  });
  const row = (raw.data ?? raw) as {
    status: string;
    userMessage?: string;
    intentCancelled?: boolean;
    result?: { dstIntentTxHash?: string; fillTxHash?: string };
  };
  return {
    status: row.status,
    hubTxHash: row.result?.dstIntentTxHash,
    fillTxHash: row.result?.fillTxHash,
    userMessage: row.userMessage,
    intentCancelled: row.intentCancelled,
  };
}

/** Builds the cancel transaction for an open intent and has the payer sign it. */
export async function cancelIntent({
  srcChainType,
  srcChainKey,
  intent,
  walletProvider,
}: {
  srcChainType: SodaxChainType;
  srcChainKey: string;
  intent: ApiIntent;
  walletProvider: unknown;
}): Promise<string> {
  const { tx } = await api<{ tx: BuiltTx }>('intents/cancel', { method: 'POST', body: { srcChainKey, intent } });
  return signAndBroadcast(srcChainType, walletProvider, tx);
}

// ---------------------------------------------------------------------------
// Signing: the one place a wallet library is used
// ---------------------------------------------------------------------------

type EvmProvider = {
  sendTransaction(tx: { from: string; to: string; value: bigint; data: string }): Promise<string>;
  waitForTransactionReceipt(hash: string): Promise<{ status?: string }>;
};
type SolanaProvider = {
  signAndSendTransaction(params: { data: string }): Promise<string>;
  waitForConfirmation(sig: string, commitment: string): Promise<{ value?: { err?: unknown } }>;
};
type SuiProvider = { signAndExecuteTxn(txn: { toJSON: () => Promise<string> }): Promise<string> };
type StellarProvider = {
  signAndSendTransaction(params: { data: string }): Promise<string>;
  waitForTransactionReceipt?(hash: string): Promise<unknown>;
};
type IconProvider = {
  sendTransaction(tx: unknown): Promise<string>;
  waitForTransactionReceipt?(hash: string): Promise<unknown>;
};
type InjectiveProvider = { signAndSendTransaction(tx: unknown): Promise<string> };
type NearProvider = { signAndSubmitTxn(tx: unknown): Promise<string> };
type StacksProvider = {
  signAndSendTransaction(tx: { payload: string }): Promise<string>;
  getPublicKey?(): Promise<string>;
};
type XrpProvider = {
  signTransaction(tx: unknown): Promise<{ tx_blob: string; hash?: string }>;
  waitForTransactionReceipt(hash: string): Promise<{ validated?: boolean; meta?: { TransactionResult?: string } }>;
};
type TronProvider = {
  signAndSendTransaction(tx: unknown): Promise<string>;
  waitForTransactionReceipt?(hash: string): Promise<{ receipt?: { result?: string } }>;
};

async function stacksPublicKey(provider: unknown): Promise<string | undefined> {
  try {
    return await (provider as StacksProvider | undefined)?.getPublicKey?.();
  } catch {
    return undefined; // browser wallets expose the key on the connected account, not the provider
  }
}

/**
 * The API returns byte fields (Injective's SignDoc) as JSON-serialised
 * Uint8Arrays: `{ "0": 10, "1": 139, … }`. Turn them back into bytes.
 */
function toBytes(v: unknown): Uint8Array {
  if (v instanceof Uint8Array) return v;
  if (Array.isArray(v)) return Uint8Array.from(v as number[]);
  if (typeof v === 'string') {
    const hex = v.replace(/^0x/, '');
    if (/^[0-9a-fA-F]*$/.test(hex) && hex.length % 2 === 0) {
      return Uint8Array.from(hex.match(/../g) ?? [], b => parseInt(b, 16));
    }
    return Uint8Array.from(atob(v), c => c.charCodeAt(0));
  }
  if (v && typeof v === 'object') {
    const o = v as Record<string, number>;
    if (o.type === ('Buffer' as unknown) && Array.isArray((o as unknown as { data: number[] }).data)) {
      return Uint8Array.from((o as unknown as { data: number[] }).data);
    }
    const n = Object.keys(o).length;
    const out = new Uint8Array(n);
    for (let i = 0; i < n; i++) out[i] = o[String(i)];
    return out;
  }
  throw new Error('Unexpected byte field in the built transaction.');
}

/** XRPL submit for a signed blob, used only if the wallet signed without submitting. */
async function xrpSubmit(blob: string): Promise<void> {
  const res = await fetch(XRP_RPC, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ method: 'submit', params: [{ tx_blob: blob }] }),
  });
  const json = (await res.json()) as { result?: { engine_result?: string; engine_result_message?: string } };
  const code = json.result?.engine_result ?? '';
  if (!/^(tes|terQUEUED)/.test(code)) {
    throw new Error(`XRPL rejected the payment (${code || res.status}: ${json.result?.engine_result_message ?? ''})`);
  }
}

/**
 * Signs and broadcasts an unsigned transaction exactly as the API built it,
 * waits for it to land, and returns its hash in the source chain's own format
 * (what /submit-tx expects).
 */
async function signAndBroadcast(family: SodaxChainType, provider: unknown, tx: BuiltTx): Promise<string> {
  if (!provider) throw new Error('Connect a wallet first.');

  switch (family) {
    case 'EVM': {
      const p = provider as EvmProvider;
      const hash = await p.sendTransaction({
        from: String(tx.from),
        to: String(tx.to),
        value: BigInt(String(tx.value ?? '0')),
        data: String(tx.data ?? '0x'),
      });
      const receipt = await p.waitForTransactionReceipt(hash);
      if (receipt?.status && receipt.status !== 'success') throw new Error(`Transaction ${hash} reverted.`);
      return hash;
    }
    case 'SOLANA': {
      // tx.data is a base64 transaction with an empty signature slot.
      const p = provider as SolanaProvider;
      const sig = await p.signAndSendTransaction({ data: String(tx.data) });
      const res = await p.waitForConfirmation(sig, 'confirmed');
      if (res?.value?.err) throw new Error(`Transaction ${sig} failed on Solana.`);
      return sig;
    }
    case 'SUI': {
      // tx.data is a serialized Sui transaction block; the provider dry-runs, signs and executes it.
      const p = provider as SuiProvider;
      const json = typeof tx.data === 'string' ? tx.data : JSON.stringify(tx.data);
      return p.signAndExecuteTxn({ toJSON: async () => json });
    }
    case 'STELLAR': {
      const p = provider as StellarProvider;
      const hash = await p.signAndSendTransaction({ data: String(tx.data) });
      if (p.waitForTransactionReceipt) await p.waitForTransactionReceipt(hash);
      return hash;
    }
    case 'ICON': {
      const p = provider as IconProvider;
      const hash = await p.sendTransaction(tx);
      if (p.waitForTransactionReceipt) await p.waitForTransactionReceipt(hash);
      return hash;
    }
    case 'INJECTIVE': {
      // tx is { from, to, signedDoc: { bodyBytes, authInfoBytes, chainId, accountNumber } }.
      // Browser wallets re-broadcast the decoded MsgExecuteContract with their own fee.
      const doc = (tx.signedDoc ?? {}) as Record<string, unknown>;
      return (provider as InjectiveProvider).signAndSendTransaction({
        ...tx,
        signedDoc: {
          ...doc,
          bodyBytes: toBytes(doc.bodyBytes),
          authInfoBytes: toBytes(doc.authInfoBytes),
        },
      });
    }
    case 'NEAR': {
      // tx is { signerId, params: { contractId, method, args, deposit, gas } }; resolves on FINAL.
      return (provider as NearProvider).signAndSubmitTxn(tx);
    }
    case 'STACKS': {
      // tx is { payload }: a hex contract-call payload the wallet signs and broadcasts.
      return (provider as StacksProvider).signAndSendTransaction({ payload: String(tx.payload) });
    }
    case 'XRP': {
      // tx.transaction is an unsigned Payment with the intent hash as its memo. GemWallet
      // autofills, signs and submits it, returning the hash with an empty blob.
      const p = provider as XrpProvider;
      const signed = await p.signTransaction(tx.transaction);
      if (signed.tx_blob) await xrpSubmit(signed.tx_blob);
      if (!signed.hash) throw new Error('The XRPL wallet returned no transaction hash.');
      const receipt = await p.waitForTransactionReceipt(signed.hash);
      const result = receipt?.meta?.TransactionResult;
      if (result && result !== 'tesSUCCESS') throw new Error(`XRPL payment failed (${result}).`);
      return signed.hash;
    }
    case 'TRON': {
      // tx is { txID, raw_data, raw_data_hex }. Not yet probed against a live route (no Tron tokens listed).
      const p = provider as TronProvider;
      const hash = await p.signAndSendTransaction(tx);
      if (p.waitForTransactionReceipt) {
        const r = await p.waitForTransactionReceipt(hash);
        if (r?.receipt?.result && r.receipt.result !== 'SUCCESS') throw new Error(`Tron transaction failed (${r.receipt.result}).`);
      }
      return hash;
    }
    default:
      throw new Error(`Paying from ${family} is not supported yet.`);
  }
}

function errText(e: unknown): string {
  return e instanceof Error ? e.message : String(e);
}

function walletOrApiError(e: unknown, fallback: string): string {
  const m = errText(e);
  if (/reject|denied|cancel/i.test(m)) return 'The wallet declined the request. Nothing was sent.';
  if (/insufficient|balance/i.test(m)) return 'Not enough balance to cover the amount plus network fees.';
  return m ? `${fallback} (${m})` : fallback;
}

// ---------------------------------------------------------------------------
// Pending payments survive a reload
// ---------------------------------------------------------------------------

/**
 * The submit-tx request is persisted before it is sent, as the API guide asks:
 * if the tab closes after the broadcast, this record is what picks the payment
 * back up. Solana commits only a hash of the relay payload on-chain, so the
 * exact bytes have to be kept.
 */
export type PendingSubmit = {
  txHash: string;
  srcChainKey: string;
  walletAddress: string;
  intent: ApiIntent;
  relayData: string;
};
const PENDING_KEY = 'cloakpay:pending';

function rememberPending(p: PendingSubmit) {
  try {
    const all = JSON.parse(localStorage.getItem(PENDING_KEY) ?? '{}') as Record<string, PendingSubmit>;
    all[p.txHash] = p;
    localStorage.setItem(PENDING_KEY, JSON.stringify(all));
  } catch { /* storage full or blocked: the payment still proceeds */ }
}

function forgetPending(txHash: string) {
  try {
    const all = JSON.parse(localStorage.getItem(PENDING_KEY) ?? '{}') as Record<string, PendingSubmit>;
    delete all[txHash];
    localStorage.setItem(PENDING_KEY, JSON.stringify(all));
  } catch { /* ignore */ }
}

// ---------------------------------------------------------------------------
// Units
// ---------------------------------------------------------------------------

function withinBps(a: bigint, b: bigint, bps: bigint): boolean {
  if (b === 0n) return a === 0n;
  const diff = a > b ? a - b : b - a;
  return diff * 10_000n <= b * bps;
}

function scaleDecimals(value: bigint, from: number, to: number): bigint {
  if (to === from) return value;
  return to > from ? value * 10n ** BigInt(to - from) : value / 10n ** BigInt(from - to);
}

export function parseUnits(amount: string, decimals: number): bigint {
  const [whole, frac = ''] = amount.split('.');
  const fracPadded = (frac + '0'.repeat(decimals)).slice(0, decimals);
  return BigInt(whole || '0') * 10n ** BigInt(decimals) + BigInt(fracPadded || '0');
}

export function formatUnits(value: bigint, decimals: number): string {
  if (decimals === 0) return value.toString();
  const s = value.toString().padStart(decimals + 1, '0');
  return `${s.slice(0, -decimals)}.${s.slice(-decimals)}`;
}
