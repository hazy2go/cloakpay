/** Every CloakPay link settles here: USDC on Solana, the only asset path into Cloak's pool. */
export const SOLANA_CHAIN_KEY = 'solana';
export const SOLANA_USDC = 'EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v';
export const USDC_DECIMALS = 6;
export const USDC_SYMBOL = 'USDC';

/**
 * Cloak's pool minimum is 1 USDC. Links start at 2 so a payment that lands a
 * hair under its face value can never strand below the minimum.
 */
export const MIN_LINK_USDC = 2;
export const MAX_LINK_USDC = 50_000;
