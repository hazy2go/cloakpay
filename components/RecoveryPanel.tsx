'use client';

import { useEffect, useState } from 'react';
import { cancelIntent, trackPayment, type ApiIntent } from '@/lib/pay';
import type { SodaxChainType } from '@/lib/chains';

/**
 * Recovery after a failed payment, over the SODAX API.
 *
 * When `GET /submit-tx/status` says `failed` and the intent is still open, the
 * payer's funds sit in it until it is cancelled or expires. `POST /intents/cancel`
 * builds the cancel transaction; the payer signs it on the source network.
 */
export function RecoveryPanel({
  srcChainKey,
  srcChainType,
  srcTxHash,
  intent,
  walletProvider,
}: {
  srcChainKey: string;
  srcChainType: SodaxChainType;
  srcTxHash: string;
  intent: ApiIntent;
  walletProvider: unknown;
}) {
  const [cancelled, setCancelled] = useState<boolean | null>(null);
  const [busy, setBusy] = useState(false);
  const [cancelTx, setCancelTx] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    trackPayment(srcTxHash, srcChainKey)
      .then(st => live && setCancelled(Boolean(st.intentCancelled)))
      .catch(() => live && setCancelled(false));
    return () => { live = false; };
  }, [srcTxHash, srcChainKey]);

  async function handleCancel() {
    setBusy(true);
    setError(null);
    try {
      setCancelTx(await cancelIntent({ srcChainType, srcChainKey, intent, walletProvider }));
    } catch (e) {
      setError(e instanceof Error ? e.message : 'cancel failed');
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="pane mt-6 p-6" style={{ borderColor: 'rgba(168, 106, 8, 0.55)' }}>
      <div className="relative z-10">
        <div className="flex items-center gap-2 text-sm font-semibold text-sun-deep">
          <span
            className="inline-block h-2 w-2 rounded-full"
            style={{ background: 'var(--color-sun)', boxShadow: 'inset 0 1px 0 rgba(255,255,255,0.7), 0 0 8px rgba(255,213,107,0.55)' }}
          />
          Recovery
        </div>
        {cancelled ? (
          <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
            This intent has already been cancelled. Your funds are on their way back to the address that paid.
          </p>
        ) : cancelTx ? (
          <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
            Cancel sent: <span style={{ fontFamily: 'var(--font-mono)' }}>{cancelTx.slice(0, 10)}…{cancelTx.slice(-6)}</span>.
            Your funds return to the address that paid once it settles.
          </p>
        ) : (
          <>
            <p className="mt-1.5 text-sm leading-relaxed text-ink-2">
              The payment was not filled, so your funds are still in the intent you signed. Cancel it to get them back.
              It also expires on its own about ten minutes after signing.
            </p>
            <button onClick={handleCancel} disabled={busy || cancelled === null} className="btn-pearl mt-4 text-[13px]">
              {busy ? 'Sign the cancel in your wallet…' : 'Cancel the intent'}
            </button>
          </>
        )}
        {error && <div className="mt-3 text-xs" style={{ color: '#8b1f1f' }}>{error}</div>}
      </div>
    </div>
  );
}
