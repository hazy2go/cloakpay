import {
  ChainKeys,
  baseChainInfo,
  type ChainType,
  type EvmChainKey as SodaxEvmChainKey,
  type SpokeChainKey,
} from '@sodax/types';

/**
 * Source networks, derived from `@sodax/types`' `baseChainInfo` rather than
 * listed by hand: every chain SODAX knows about is here, tagged with its wallet
 * family. Whether a payer actually sees a chain is decided at runtime by the
 * API's `GET /tokens` (a chain with no routable tokens is hidden), so a chain
 * the API starts routing lights up without a release, as long as its family is
 * in SIGNABLE_FAMILIES.
 */

export type EvmChainKey = SodaxEvmChainKey;

/**
 * Wallet families CloakPay can sign the API-built transaction for (see
 * `signAndBroadcast` in lib/pay.ts). Families SODAX supports that are left out:
 *  - BITCOIN: payments go through a Bound Exchange (Radfi) trading wallet that
 *    needs a sign-in session and an access token; /intents refuses without one.
 *  - TON: TonConnect's send returns no transaction hash to hand to /submit-tx.
 *  - ZCASH, CARDANO: browser wallets build their own transfer (Zcash) or need
 *    the witness assembled into the tx (Cardano); no raw-tx signer to reuse.
 */
export type SodaxChainType = Extract<
  ChainType,
  'EVM' | 'SOLANA' | 'SUI' | 'STELLAR' | 'ICON' | 'INJECTIVE' | 'NEAR' | 'STACKS' | 'XRP' | 'TRON'
>;

/** Display order of the family buttons, and their labels. */
const FAMILY_META: { type: SodaxChainType; label: string }[] = [
  { type: 'EVM', label: 'EVM' },
  { type: 'SOLANA', label: 'Solana' },
  { type: 'SUI', label: 'Sui' },
  { type: 'STELLAR', label: 'Stellar' },
  { type: 'XRP', label: 'XRP Ledger' },
  { type: 'NEAR', label: 'NEAR' },
  { type: 'STACKS', label: 'Stacks' },
  { type: 'INJECTIVE', label: 'Injective' },
  { type: 'ICON', label: 'ICON' },
  { type: 'TRON', label: 'Tron' },
];

const SIGNABLE_FAMILIES: ReadonlySet<string> = new Set(FAMILY_META.map(f => f.type));

/** Names where SODAX's own differ from what a payer would recognise. */
const NAME_OVERRIDES: Partial<Record<SpokeChainKey, string>> = {
  [ChainKeys.BSC_MAINNET]: 'BSC',
  [ChainKeys.SUI_MAINNET]: 'Sui',
  [ChainKeys.HYPEREVM_MAINNET]: 'HyperEVM',
  [ChainKeys.NEAR_MAINNET]: 'NEAR',
  [ChainKeys.ROBINHOOD_MAINNET]: 'Robinhood',
};

/** EVM networks in picker order: the established ones first, then everything else SODAX lists. */
const EVM_ORDER: SpokeChainKey[] = [
  ChainKeys.BASE_MAINNET,
  ChainKeys.ETHEREUM_MAINNET,
  ChainKeys.ARBITRUM_MAINNET,
  ChainKeys.OPTIMISM_MAINNET,
  ChainKeys.POLYGON_MAINNET,
  ChainKeys.BSC_MAINNET,
  ChainKeys.AVALANCHE_MAINNET,
  ChainKeys.SONIC_MAINNET,
];

type ChainInfo = { key: SpokeChainKey; name: string; type: ChainType };

const ALL_CHAINS: ChainInfo[] = (Object.values(baseChainInfo) as { key: string; name: string; type: ChainType; mainnet?: boolean }[])
  .filter(c => c.mainnet !== false)
  .map(c => ({ key: c.key as SpokeChainKey, name: NAME_OVERRIDES[c.key as SpokeChainKey] ?? c.name, type: c.type }));

const rank = (k: SpokeChainKey) => {
  const i = EVM_ORDER.indexOf(k);
  return i === -1 ? EVM_ORDER.length : i;
};

export const EVM_CHAINS: { key: EvmChainKey; name: string }[] = ALL_CHAINS
  .filter(c => c.type === 'EVM')
  .sort((a, b) => rank(a.key) - rank(b.key) || a.name.localeCompare(b.name))
  .map(c => ({ key: c.key as EvmChainKey, name: c.name }));

const CHAIN_LABELS: Record<string, string> = Object.fromEntries(ALL_CHAINS.map(c => [c.key, c.name]));
const CHAIN_TYPE: Record<string, ChainType> = Object.fromEntries(ALL_CHAINS.map(c => [c.key, c.type]));

/** Every family CloakPay can sign for, with its networks. Filter by `routable` before showing a payer. */
export const CHAIN_FAMILIES: { type: SodaxChainType; label: string; defaultChain: SpokeChainKey }[] = FAMILY_META
  .map(f => ({ ...f, chains: chainsForFamily(f.type) }))
  .filter(f => f.chains.length > 0)
  .map(f => ({ type: f.type, label: f.label, defaultChain: f.chains[0].key }));

/** The networks CloakPay can take payment from: a signer is wired for the family. */
export const WIRED_CHAINS: SpokeChainKey[] = ALL_CHAINS.filter(c => SIGNABLE_FAMILIES.has(c.type)).map(c => c.key);

export function chainLabel(key: SpokeChainKey | string): string {
  return CHAIN_LABELS[key] ?? key;
}

export function chainTypeOf(key: string): ChainType | undefined {
  return CHAIN_TYPE[key];
}

export function isEvmChain(key: string): key is EvmChainKey {
  return CHAIN_TYPE[key] === 'EVM';
}

export function chainsForFamily(type: SodaxChainType): { key: SpokeChainKey; name: string }[] {
  if (type === 'EVM') return EVM_CHAINS;
  return ALL_CHAINS.filter(c => c.type === type).map(c => ({ key: c.key, name: c.name }));
}

/**
 * Validates an address against the chain family's expected format.
 * Used server-side to accept non-EVM recipient addresses safely.
 */
export function isValidAddressForChain(addr: string, chainKey: string): boolean {
  switch (chainTypeOf(chainKey)) {
    case 'EVM':
      return /^0x[0-9a-fA-F]{40}$/.test(addr);
    case 'SOLANA':
      return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr);
    case 'SUI':
      return /^0x[0-9a-fA-F]{1,64}$/.test(addr);
    case 'STELLAR':
      return /^G[A-Z2-7]{55}$/.test(addr);
    case 'ICON':
      return /^hx[0-9a-fA-F]{40}$/.test(addr);
    case 'INJECTIVE':
      return /^inj1[02-9ac-hj-np-z]{38}$/.test(addr);
    case 'NEAR':
      // Named accounts (alice.near) or 64-hex implicit accounts; 2–64 chars.
      return (
        addr.length >= 2 &&
        addr.length <= 64 &&
        /^(([a-z\d]+[-_])*[a-z\d]+\.)*([a-z\d]+[-_])*[a-z\d]+$/.test(addr)
      );
    case 'STACKS':
      return /^S[PM][0-9A-HJKMNP-TV-Z]{38,40}$/.test(addr);
    case 'XRP':
      return /^r[1-9A-HJ-NP-Za-km-z]{24,34}$/.test(addr);
    case 'TRON':
      return /^T[1-9A-HJ-NP-Za-km-z]{33}$/.test(addr);
    case 'BITCOIN':
      return /^(bc1[02-9ac-hj-np-z]{11,71}|[13][1-9A-HJ-NP-Za-km-z]{25,34})$/.test(addr);
    default:
      return false;
  }
}
