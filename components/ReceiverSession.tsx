'use client';

import { createContext, useContext, useState } from 'react';
import { useXAccount, useXConnect, useXConnectors, useXSignMessage } from '@sodax/wallet-sdk-react';
import { Lock } from 'lucide-react';
import { CLOAK_ACCOUNT_MESSAGE_TEXT, openAccount } from '@/lib/cloakKeys';

/**
 * The receiver's open Cloak account, in memory only.
 *
 * The spend key never touches localStorage, a cookie or the server: it lives in
 * this React state and is gone when the tab closes. Client-side navigation
 * between /create and /dashboard keeps it; a reload asks for one signature again.
 */

type Session = { spendKey: Uint8Array; wallet: string } | null;
const Ctx = createContext<{ session: Session; setSession: (s: Session) => void }>({
  session: null,
  setSession: () => {},
});

export function ReceiverSessionProvider({ children }: { children: React.ReactNode }) {
  const [session, setSession] = useState<Session>(null);
  return <Ctx.Provider value={{ session, setSession }}>{children}</Ctx.Provider>;
}

export function useReceiverSession() {
  return useContext(Ctx);
}

/** Renders `children(session)` once a Solana wallet is connected and the Cloak account is open. */
export function ReceiverGate({ children }: { children: (s: NonNullable<Session>) => React.ReactNode }) {
  const { session, setSession } = useReceiverSession();
  const account = useXAccount({ xChainType: 'SOLANA' });
  const connectors = useXConnectors({ xChainType: 'SOLANA' });
  const { mutateAsync: connect } = useXConnect();
  const { mutateAsync: signMessage } = useXSignMessage();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (session && account.address === session.wallet) return <>{children(session)}</>;

  async function open() {
    if (!account.address) return;
    setBusy(true);
    setError(null);
    try {
      const sign = async (_bytes: Uint8Array) => {
        const sig = await signMessage({ xChainType: 'SOLANA', message: CLOAK_ACCOUNT_MESSAGE_TEXT });
        if (!(sig instanceof Uint8Array) || sig.length !== 64) {
          throw new Error('This wallet did not return a standard Solana signature.');
        }
        return sig;
      };
      const spendKey = await openAccount(sign, account.address);
      setSession({ spendKey, wallet: account.address });
    } catch (e) {
      const m = e instanceof Error ? e.message : String(e);
      setError(/reject|denied|cancel/i.test(m) ? 'The wallet declined to sign. Nothing was opened.' : m);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="board">
      <div className="board-rail tint">
        <span className="seal-tag"><Lock size={11} strokeWidth={2.6} /> Private account</span>
      </div>
      <div className="space-y-4 p-6 sm:p-8">
        <h1 className="display" style={{ fontSize: '1.6rem' }}>Open your private balance</h1>
        {!account.address ? (
          <>
            <p className="text-sm leading-relaxed text-ink-2">
              Connect the Solana wallet you use with Cloak. You&apos;ll sign one message to unlock your private
              account. Your wallet address never appears in a link or reaches our server.
            </p>
            <div className="flex flex-wrap gap-2">
              {connectors.length === 0 && (
                <span className="text-xs text-ink-mut">No Solana wallet found in this browser.</span>
              )}
              {connectors.map(c => (
                <button key={c.id} onClick={() => connect(c)} className="btn-pearl">
                  {c.icon ? <img src={c.icon} alt="" width={16} height={16} /> : null}
                  {c.name}
                </button>
              ))}
            </div>
          </>
        ) : (
          <>
            <p className="text-sm leading-relaxed text-ink-2">
              Sign Cloak&apos;s account message to unlock the same private account the Cloak app uses. It isn&apos;t a
              transaction and costs nothing. The first time on this device your wallet asks twice, to confirm it signs
              the same way each time.
            </p>
            <button onClick={open} disabled={busy} className="btn-aqua">
              {busy ? 'Waiting for your wallet…' : 'Sign message'}
            </button>
          </>
        )}
        {error && <p className="text-sm" style={{ color: 'var(--color-alarm-deep)' }}>{error}</p>}
      </div>
    </div>
  );
}
