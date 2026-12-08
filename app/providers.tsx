'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SodaxWalletProvider, type SodaxWalletConfig } from '@sodax/wallet-sdk-react';
import { ChainKeys } from '@sodax/types';
import { RPC_URLS } from '@/lib/rpc';
import { EVM_CHAINS } from '@/lib/chains';
import { useEffect, useState } from 'react';
import { ReceiverSessionProvider } from '@/components/ReceiverSession';

/** Every EVM network SODAX lists, each on its RPC from lib/rpc.ts (the viem chain default otherwise). */
const evmChains = Object.fromEntries(
  EVM_CHAINS.map(c => [c.key, RPC_URLS[c.key] ? { rpcUrl: RPC_URLS[c.key] } : {}]),
) as NonNullable<NonNullable<SodaxWalletConfig['EVM']>['chains']>;

/**
 * One slot per wallet family CloakPay can sign for (SodaxChainType in
 * lib/chains.ts). A slot's presence is what mounts that family's adapter.
 */
const walletConfig: SodaxWalletConfig = {
  EVM: {
    ssr: true,
    chains: evmChains,
    ...(process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID
      ? { walletConnect: { projectId: process.env.NEXT_PUBLIC_WALLETCONNECT_PROJECT_ID } }
      : {}),
  },
  SOLANA: {
    chains: {
      [ChainKeys.SOLANA_MAINNET]: { rpcUrl: RPC_URLS[ChainKeys.SOLANA_MAINNET]! },
    },
  },
  SUI: {},
  STELLAR: {},
  ICON: {
    chains: { [ChainKeys.ICON_MAINNET]: { rpcUrl: RPC_URLS[ChainKeys.ICON_MAINNET]! } },
  },
  INJECTIVE: {},
  NEAR: {
    chains: { [ChainKeys.NEAR_MAINNET]: { rpcUrl: RPC_URLS[ChainKeys.NEAR_MAINNET]! } },
  },
  STACKS: {
    chains: { [ChainKeys.STACKS_MAINNET]: 'mainnet' },
  },
  XRP: {
    chains: { [ChainKeys.XRP_MAINNET]: { rpcUrl: RPC_URLS[ChainKeys.XRP_MAINNET]! } },
  },
  TRON: {
    chains: { [ChainKeys.TRON_MAINNET]: { rpcUrl: RPC_URLS[ChainKeys.TRON_MAINNET]! } },
  },
};

/**
 * SodaxWalletProvider mounts wallet adapters (wagmi, @solana/wallet-adapter-react,
 * @mysten/dapp-kit, …) that initialize against `window` / `localStorage` at module
 * load. On Vercel's server runtime that throws. We gate the provider behind a
 * client-mount check so SSR renders an inert shell and hydration installs the
 * real provider.
 */
export function Providers({ children }: { children: React.ReactNode }) {
  const [queryClient] = useState(() => new QueryClient());
  const [mounted, setMounted] = useState(false);

  useEffect(() => { setMounted(true); }, []);

  if (!mounted) {
    return <QueryClientProvider client={queryClient}>{children}</QueryClientProvider>;
  }

  return (
    <QueryClientProvider client={queryClient}>
      <SodaxWalletProvider config={walletConfig}>
        <ReceiverSessionProvider>{children}</ReceiverSessionProvider>
      </SodaxWalletProvider>
    </QueryClientProvider>
  );
}
