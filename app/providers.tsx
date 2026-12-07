'use client';

import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { SodaxWalletProvider, type SodaxWalletConfig } from '@sodax/wallet-sdk-react';
import { ChainKeys } from '@sodax/types';
import { RPC_URLS } from '@/lib/rpc';
import { useEffect, useState } from 'react';
import { ReceiverSessionProvider } from '@/components/ReceiverSession';

const walletConfig: SodaxWalletConfig = {
  EVM: {
    ssr: true,
    chains: {
      [ChainKeys.SONIC_MAINNET]: { rpcUrl: RPC_URLS[ChainKeys.SONIC_MAINNET]! },
      [ChainKeys.ETHEREUM_MAINNET]: { rpcUrl: RPC_URLS[ChainKeys.ETHEREUM_MAINNET]! },
      [ChainKeys.ARBITRUM_MAINNET]: { rpcUrl: RPC_URLS[ChainKeys.ARBITRUM_MAINNET]! },
      [ChainKeys.BASE_MAINNET]: { rpcUrl: RPC_URLS[ChainKeys.BASE_MAINNET]! },
      [ChainKeys.OPTIMISM_MAINNET]: { rpcUrl: RPC_URLS[ChainKeys.OPTIMISM_MAINNET]! },
      [ChainKeys.POLYGON_MAINNET]: { rpcUrl: RPC_URLS[ChainKeys.POLYGON_MAINNET]! },
      [ChainKeys.BSC_MAINNET]: { rpcUrl: RPC_URLS[ChainKeys.BSC_MAINNET]! },
      [ChainKeys.AVALANCHE_MAINNET]: { rpcUrl: RPC_URLS[ChainKeys.AVALANCHE_MAINNET]! },
    },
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
