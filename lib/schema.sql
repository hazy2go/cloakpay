-- CloakPay schema. Idempotent; safe to re-run.
-- Apply with: pnpm db:push
--
-- What the server knows about a link, and nothing more: the one-time receiving
-- address, the amount, the memo, and whether it was paid. Never the receiver's
-- wallet, spend key or index; never the payer's address.

CREATE TABLE IF NOT EXISTS cloakpay_links (
  id                   TEXT PRIMARY KEY,
  receiving_address    TEXT        NOT NULL UNIQUE,  -- base58, one-time, derived in the receiver's browser
  amount               TEXT        NOT NULL,         -- USDC, decimal string; never a float
  memo                 TEXT,
  created_at           TIMESTAMPTZ NOT NULL DEFAULT now(),
  expires_at           TIMESTAMPTZ NOT NULL,

  -- Settlement, written only after the SODAX API reports the intent solved and
  -- the hub intent is checked to pay this address at least this amount.
  settled_at           TIMESTAMPTZ,
  settlement_src_tx    TEXT,
  settlement_src_chain TEXT,
  settlement_hub_tx    TEXT,
  settlement_fill_tx   TEXT,

  -- Gas station grants for shielding this link's receiving address.
  gas_grants           INTEGER     NOT NULL DEFAULT 0
);

CREATE INDEX IF NOT EXISTS cloakpay_links_expires_at_idx ON cloakpay_links (expires_at);

-- Fixed-window rate limiting. One row per (key, window).
CREATE TABLE IF NOT EXISTS rate_limits (
  key           TEXT        NOT NULL,
  window_start  TIMESTAMPTZ NOT NULL,
  count         INTEGER     NOT NULL DEFAULT 0,
  PRIMARY KEY (key, window_start)
);

CREATE INDEX IF NOT EXISTS rate_limits_window_start_idx ON rate_limits (window_start);
