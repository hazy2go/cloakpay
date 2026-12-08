/**
 * Pre-flight balance check.
 *
 * An exact-output invoice always costs the payer more than its face value: a
 * 1 USDC invoice from Solana needs about 1.0088 USDC once routing and the
 * slippage buffer are counted. Without this check the app lets someone sign a
 * payment their wallet cannot cover, and the only feedback is a source-chain
 * creation failure that names no cause.
 *
 * Read over plain JSON-RPC rather than through the SDK's per-chain services,
 * which each need their own client constructed. Coverage is deliberately
 * partial — EVM, Solana, NEAR and native XRP — and
 * the result is advisory: an unsupported family returns `unknown` and never
 * blocks a payment we simply could not verify.
 */

import { ChainKeys, type SpokeChainKey } from '@sodax/types';
import { RPC_URLS } from './rpc';
import { isEvmChain } from './chains';

export type BalanceResult =
  | { status: 'ok'; balance: bigint }
  | { status: 'unknown'; reason: string };

const EVM_NATIVE = new Set([
  '0x0000000000000000000000000000000000000000',
  '0xeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeeee',
]);

async function rpc<T>(url: string, method: string, params: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ jsonrpc: '2.0', id: 1, method, params }),
  });
  if (!res.ok) throw new Error(`rpc ${method} http ${res.status}`);
  const json = await res.json();
  if (json.error) throw new Error(`rpc ${method}: ${json.error.message ?? 'failed'}`);
  return json.result as T;
}

async function evmBalance(url: string, token: string, owner: string): Promise<bigint> {
  if (EVM_NATIVE.has(token.toLowerCase())) {
    return BigInt(await rpc<string>(url, 'eth_getBalance', [owner, 'latest']));
  }
  // balanceOf(address) — selector 0x70a08231, address left-padded to 32 bytes.
  const data = `0x70a08231${owner.replace(/^0x/, '').toLowerCase().padStart(64, '0')}`;
  const hex = await rpc<string>(url, 'eth_call', [{ to: token, data }, 'latest']);
  return hex && hex !== '0x' ? BigInt(hex) : 0n;
}

type SolanaAccounts = {
  value: { account: { data: { parsed: { info: { tokenAmount: { amount: string } } } } } }[];
};

async function solanaBalance(url: string, mint: string, owner: string): Promise<bigint> {
  // Native SOL is tracked on the account itself, not in a token account.
  if (mint === 'So11111111111111111111111111111111111111112' || mint === '11111111111111111111111111111111') {
    const res = await rpc<{ value: number }>(url, 'getBalance', [owner]);
    return BigInt(res.value ?? 0);
  }

  const res = await rpc<SolanaAccounts>(url, 'getTokenAccountsByOwner', [
    owner,
    { mint },
    { encoding: 'jsonParsed' },
  ]);

  // A mint can have more than one token account per owner; sum them.
  return (res.value ?? []).reduce((total, entry) => {
    const raw = entry?.account?.data?.parsed?.info?.tokenAmount?.amount;
    return total + (raw ? BigInt(raw) : 0n);
  }, 0n);
}

/** NEAR: native via view_account (yoctoNEAR, includes the storage reserve), NEP-141 via ft_balance_of. */
async function nearBalance(url: string, token: string, owner: string): Promise<bigint> {
  if (token === 'NEAR') {
    const res = await rpc<{ amount: string }>(url, 'query', {
      request_type: 'view_account',
      finality: 'final',
      account_id: owner,
    });
    return BigInt(res.amount ?? '0');
  }
  const args = btoa(JSON.stringify({ account_id: owner }));
  const res = await rpc<{ result: number[] }>(url, 'query', {
    request_type: 'call_function',
    finality: 'final',
    account_id: token,
    method_name: 'ft_balance_of',
    args_base64: args,
  });
  const text = new TextDecoder().decode(Uint8Array.from(res.result ?? []));
  return BigInt(JSON.parse(text || '"0"') as string);
}

/** XRPL native balance in drops. Includes the account reserve, so it can overstate what is spendable. */
async function xrpNativeBalance(url: string, owner: string): Promise<bigint> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ method: 'account_info', params: [{ account: owner, ledger_index: 'validated' }] }),
  });
  if (!res.ok) throw new Error(`rpc account_info http ${res.status}`);
  const json = (await res.json()) as { result?: { account_data?: { Balance?: string }; error?: string } };
  if (json.result?.error === 'actNotFound') return 0n;
  if (!json.result?.account_data) throw new Error(`rpc account_info: ${json.result?.error ?? 'failed'}`);
  return BigInt(json.result.account_data.Balance ?? '0');
}

export async function fetchBalance({
  chainKey,
  tokenAddress,
  ownerAddress,
}: {
  chainKey: SpokeChainKey;
  tokenAddress: string;
  ownerAddress: string;
}): Promise<BalanceResult> {
  const url = RPC_URLS[chainKey];
  if (!url) return { status: 'unknown', reason: 'no RPC configured for this chain' };

  try {
    if (isEvmChain(chainKey)) {
      let balance = await evmBalance(url, tokenAddress, ownerAddress);
      // Hedera's relay reports native HBAR in weibars (18 decimals); SODAX lists HBAR at 8 (tinybars).
      if (chainKey === ChainKeys.HEDERA_MAINNET && EVM_NATIVE.has(tokenAddress.toLowerCase())) {
        balance /= 10n ** 10n;
      }
      return { status: 'ok', balance };
    }
    if (chainKey === ChainKeys.SOLANA_MAINNET) {
      return { status: 'ok', balance: await solanaBalance(url, tokenAddress, ownerAddress) };
    }
    if (chainKey === ChainKeys.NEAR_MAINNET) {
      return { status: 'ok', balance: await nearBalance(url, tokenAddress, ownerAddress) };
    }
    if (chainKey === ChainKeys.XRP_MAINNET && EVM_NATIVE.has(tokenAddress.toLowerCase())) {
      return { status: 'ok', balance: await xrpNativeBalance(url, ownerAddress) };
    }
    return { status: 'unknown', reason: 'balance check not supported on this chain yet' };
  } catch (e) {
    // Never let a failed balance read block a payment that might be fine.
    console.warn('[balance] read failed', e);
    return { status: 'unknown', reason: e instanceof Error ? e.message : 'read failed' };
  }
}
