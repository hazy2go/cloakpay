import { ChainKeys, type SpokeChainKey } from '@sodax/types';

export type EvmChainKey =
  | typeof ChainKeys.SONIC_MAINNET
  | typeof ChainKeys.ETHEREUM_MAINNET
  | typeof ChainKeys.ARBITRUM_MAINNET
  | typeof ChainKeys.BASE_MAINNET
  | typeof ChainKeys.OPTIMISM_MAINNET
  | typeof ChainKeys.POLYGON_MAINNET
  | typeof ChainKeys.BSC_MAINNET
  | typeof ChainKeys.AVALANCHE_MAINNET;

export const EVM_CHAINS: { key: EvmChainKey; name: string }[] = [
  { key: ChainKeys.SONIC_MAINNET, name: 'Sonic' },
  { key: ChainKeys.ETHEREUM_MAINNET, name: 'Ethereum' },
  { key: ChainKeys.ARBITRUM_MAINNET, name: 'Arbitrum' },
  { key: ChainKeys.BASE_MAINNET, name: 'Base' },
  { key: ChainKeys.OPTIMISM_MAINNET, name: 'Optimism' },
  { key: ChainKeys.POLYGON_MAINNET, name: 'Polygon' },
  { key: ChainKeys.BSC_MAINNET, name: 'BSC' },
  { key: ChainKeys.AVALANCHE_MAINNET, name: 'Avalanche' },
];

export type SodaxChainType = 'EVM' | 'SOLANA' | 'SUI' | 'STELLAR' | 'ICON';

export const CHAIN_FAMILIES: { type: SodaxChainType; label: string; defaultChain: SpokeChainKey }[] = [
  { type: 'EVM', label: 'EVM', defaultChain: ChainKeys.BASE_MAINNET },
  { type: 'SOLANA', label: 'Solana', defaultChain: ChainKeys.SOLANA_MAINNET },
  { type: 'SUI', label: 'Sui', defaultChain: ChainKeys.SUI_MAINNET },
  { type: 'STELLAR', label: 'Stellar', defaultChain: ChainKeys.STELLAR_MAINNET },
  { type: 'ICON', label: 'ICON', defaultChain: ChainKeys.ICON_MAINNET },
];

const CHAIN_LABELS: Record<string, string> = {
  ...Object.fromEntries(EVM_CHAINS.map(c => [c.key, c.name])),
  [ChainKeys.SOLANA_MAINNET]: 'Solana',
  [ChainKeys.SUI_MAINNET]: 'Sui',
  [ChainKeys.STELLAR_MAINNET]: 'Stellar',
  [ChainKeys.ICON_MAINNET]: 'ICON',
};

/** The networks CloakPay can take payment from today: wallet adapters wired. */
export const WIRED_CHAINS: SpokeChainKey[] = [
  ...EVM_CHAINS.map(c => c.key),
  ChainKeys.SOLANA_MAINNET,
  ChainKeys.SUI_MAINNET,
  ChainKeys.STELLAR_MAINNET,
  ChainKeys.ICON_MAINNET,
];

export function chainLabel(key: SpokeChainKey | string): string {
  return CHAIN_LABELS[key] ?? key;
}

export function isEvmChain(key: string): key is EvmChainKey {
  return EVM_CHAINS.some(c => c.key === key);
}

export function chainsForFamily(type: SodaxChainType): { key: SpokeChainKey; name: string }[] {
  if (type === 'EVM') return EVM_CHAINS;
  const fam = CHAIN_FAMILIES.find(f => f.type === type);
  if (!fam) return [];
  return [{ key: fam.defaultChain, name: chainLabel(fam.defaultChain) }];
}

/**
 * Validates an address against the chain family's expected format.
 * Used server-side to accept non-EVM recipient addresses safely.
 */
export function isValidAddressForChain(addr: string, chainKey: string): boolean {
  if (isEvmChain(chainKey)) return /^0x[0-9a-fA-F]{40}$/.test(addr);
  if (chainKey === ChainKeys.SOLANA_MAINNET) return /^[1-9A-HJ-NP-Za-km-z]{32,44}$/.test(addr);
  if (chainKey === ChainKeys.SUI_MAINNET) return /^0x[0-9a-fA-F]{1,64}$/.test(addr);
  if (chainKey === ChainKeys.STELLAR_MAINNET) return /^G[A-Z2-7]{55}$/.test(addr);
  if (chainKey === ChainKeys.ICON_MAINNET) return /^hx[0-9a-fA-F]{40}$/.test(addr);
  return false;
}
