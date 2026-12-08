import { ChainKeys, type SpokeChainKey } from '@sodax/types';

/**
 * Public RPC endpoints, in one place so the wallet provider and the balance
 * check cannot drift apart. Override any of them with env vars in production —
 * these public endpoints rate-limit.
 */
/**
 * Absolute, because Solana's `Connection` rejects a relative URL. Resolved
 * against the current origin in the browser and against the deployment URL on
 * the server, so the proxy works in both.
 */
const SOLANA_PROXY =
  typeof window !== 'undefined'
    ? `${window.location.origin}/api/rpc/solana`
    : `${process.env.NEXT_PUBLIC_SITE_URL ?? 'http://localhost:3000'}/api/rpc/solana`;

export const RPC_URLS: Partial<Record<SpokeChainKey, string>> = {
  [ChainKeys.SONIC_MAINNET]: 'https://rpc.soniclabs.com',
  [ChainKeys.ETHEREUM_MAINNET]: 'https://ethereum-rpc.publicnode.com',
  [ChainKeys.ARBITRUM_MAINNET]: 'https://arb1.arbitrum.io/rpc',
  [ChainKeys.BASE_MAINNET]: 'https://mainnet.base.org',
  [ChainKeys.OPTIMISM_MAINNET]: 'https://mainnet.optimism.io',
  [ChainKeys.POLYGON_MAINNET]: 'https://polygon-rpc.com',
  [ChainKeys.BSC_MAINNET]: 'https://bsc-dataseed.binance.org',
  [ChainKeys.AVALANCHE_MAINNET]: 'https://api.avax.network/ext/bc/C/rpc',
  [ChainKeys.HYPEREVM_MAINNET]: 'https://rpc.hyperliquid.xyz/evm',
  [ChainKeys.LIGHTLINK_MAINNET]: 'https://replicator.phoenix.lightlink.io/rpc/v1',
  [ChainKeys.REDBELLY_MAINNET]: 'https://governors.mainnet.redbelly.network',
  [ChainKeys.KAIA_MAINNET]: 'https://public-en.node.kaia.io',
  // Hedera's JSON-RPC relay. Native balances come back in weibars (18 decimals), not tinybars.
  [ChainKeys.HEDERA_MAINNET]: 'https://mainnet.hashio.io/api',
  [ChainKeys.ROBINHOOD_MAINNET]: 'https://rpc.mainnet.chain.robinhood.com',
  [ChainKeys.MONAD_MAINNET]: 'https://rpc.monad.xyz',
  /**
   * Same-origin proxy, not a public endpoint. Solana's public RPC answers a
   * server and returns 403 to a browser, and a keyed provider URL shipped to
   * the client is a published key. The proxy solves both; point SOLANA_RPC_URL
   * at the real provider server-side.
   */
  [ChainKeys.SOLANA_MAINNET]: process.env.NEXT_PUBLIC_SOLANA_RPC || SOLANA_PROXY,
  [ChainKeys.ICON_MAINNET]: 'https://ctz.solidwallet.io/api/v3',
  [ChainKeys.NEAR_MAINNET]: 'https://free.rpc.fastnear.com',
  [ChainKeys.XRP_MAINNET]: 'https://xrplcluster.com',
  [ChainKeys.TRON_MAINNET]: 'https://api.trongrid.io',
};
