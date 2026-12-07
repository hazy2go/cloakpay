'use client';

import { useEffect, useMemo, useRef, useState } from 'react';
import {
  RANGES,
  fetchCandles,
  resolveSymbol,
  type Candle,
  type CandleResult,
} from '@/lib/oracle';

/**
 * A candlestick chart, drawn as inline SVG.
 *
 * No charting library on purpose: nothing to install, no bundle weight, and —
 * the real reason — a third-party canvas widget would sit on this page looking
 * like an embedded iframe. Drawn here, the chart inherits the board's own
 * glazing, ruling and lamp vocabulary, so it reads as another panel of the
 * departures board rather than a bolted-on quote terminal.
 *
 * Geometry is measured in real pixels via ResizeObserver rather than a scaled
 * viewBox, because `preserveAspectRatio="none"` would stretch every stroke
 * with the container and the hairlines are the whole material.
 */

const PAD = { top: 12, bottom: 20, left: 10 };
/** Floor for the price gutter; the real width is measured from the labels. */
const GUTTER_MIN = 46;

export function PriceChart({
  tokenSymbol,
  markets,
  height = 190,
  className = '',
}: {
  tokenSymbol: string;
  markets: string[];
  height?: number;
  className?: string;
}) {
  const match = useMemo(() => resolveSymbol(tokenSymbol, markets), [tokenSymbol, markets]);
  const [rangeKey, setRangeKey] = useState(RANGES[1].key);
  const range = RANGES.find(r => r.key === rangeKey) ?? RANGES[1];

  const [result, setResult] = useState<CandleResult | null>(null);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!match) { setResult(null); return; }
    const ctrl = new AbortController();
    let cancelled = false;
    setLoading(true);
    fetchCandles(match.symbol, range.interval, range.seconds, ctrl.signal).then(r => {
      if (cancelled) return;
      setResult(r);
      setLoading(false);
    });
    return () => { cancelled = true; ctrl.abort(); };
  }, [match, range.interval, range.seconds]);

  if (!match) {
    return (
      <div className={`chart-shell ${className}`}>
        <div className="chart-note" style={{ height }}>
          <span className="lamp lamp-idle" aria-hidden="true" />
          No price feed for {tokenSymbol}
        </div>
      </div>
    );
  }

  const candles = result?.status === 'ok' ? result.candles : [];
  const first = candles[0];
  const last = candles[candles.length - 1];
  const change = first && last ? (last.c - first.o) / first.o : null;

  return (
    <div className={`chart-shell ${className}`}>
      <header className="chart-head">
        <div className="min-w-0">
          <div className="flex items-baseline gap-2">
            <span className="chart-symbol">{match.symbol}</span>
            <span className="signage text-ink-mut">USD</span>
          </div>
          {/* The wrapper caveat is load-bearing, not fine print: a wrapped
              token can depeg from the asset this feed prices, and claiming
              otherwise in front of a crypto-literate room would get called
              out. Stated on the chart, next to the symbol it is not. */}
          {match.proxied && (
            <div className="mt-0.5 text-[11px] leading-tight text-ink-mut">
              {tokenSymbol} tracks {match.symbol} — showing the underlying&apos;s price
            </div>
          )}
        </div>

        <div className="ml-auto flex items-center gap-3">
          {last && (
            <div className="text-right">
              <div className="chart-price tabular">{formatPrice(last.c)}</div>
              {change !== null && (
                <div
                  className="tabular text-[11px] font-semibold"
                  style={{ color: change >= 0 ? 'var(--color-grass-deep)' : 'var(--color-alarm-deep)' }}
                >
                  {change >= 0 ? '▲' : '▼'} {Math.abs(change * 100).toFixed(2)}%
                </div>
              )}
            </div>
          )}
          <div className="chart-ranges" role="group" aria-label="Chart range">
            {RANGES.map(r => (
              <button
                key={r.key}
                type="button"
                onClick={() => setRangeKey(r.key)}
                className="chart-range"
                data-active={r.key === rangeKey ? 'true' : undefined}
                aria-pressed={r.key === rangeKey}
              >
                {r.label}
              </button>
            ))}
          </div>
        </div>
      </header>

      {result?.status === 'ok' ? (
        <Candles candles={result.candles} height={height} />
      ) : (
        <div className="chart-note" style={{ height }}>
          {loading || result === null ? (
            <>
              <span className="lamp lamp-live" aria-hidden="true" />
              Loading {match.symbol} price…
            </>
          ) : result.status === 'empty' ? (
            <>
              <span className="lamp lamp-idle" aria-hidden="true" />
              No data for this range — try a wider one
            </>
          ) : (
            <>
              <span className="lamp lamp-failed" aria-hidden="true" />
              {result.message}
            </>
          )}
        </div>
      )}
    </div>
  );
}

function Candles({ candles, height }: { candles: Candle[]; height: number }) {
  const wrap = useRef<HTMLDivElement>(null);
  const [width, setWidth] = useState(0);
  const [hover, setHover] = useState<number | null>(null);

  useEffect(() => {
    const el = wrap.current;
    if (!el) return;
    setWidth(el.clientWidth);
    const ro = new ResizeObserver(entries => {
      for (const e of entries) setWidth(e.contentRect.width);
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const plotH = Math.max(0, height - PAD.top - PAD.bottom);

  const { lo, hi } = useMemo(() => {
    let lo = Infinity;
    let hi = -Infinity;
    for (const c of candles) {
      if (c.l < lo) lo = c.l;
      if (c.h > hi) hi = c.h;
    }
    // A dead-flat feed (a stablecoin over an hour) would divide by zero and
    // collapse to a line on the baseline. Give it a nominal band instead.
    if (!Number.isFinite(lo) || !Number.isFinite(hi)) return { lo: 0, hi: 1 };
    if (hi - lo < 1e-12) return { lo: lo * 0.999, hi: hi * 1.001 || 1 };
    const padBand = (hi - lo) * 0.08;
    return { lo: lo - padBand, hi: hi + padBand };
  }, [candles]);

  const ticks = useMemo(() => [0, 0.25, 0.5, 0.75, 1].map(f => hi - f * (hi - lo)), [hi, lo]);

  /**
   * Precision has to come from the band, not the price. A stablecoin's whole
   * range lives inside the fourth decimal, so magnitude-derived rounding
   * printed the same "$0.9998" against four different gridlines — an axis that
   * says nothing, on the chart most likely to be opened first.
   */
  const decimals = useMemo(() => decimalsFor(hi - lo, hi), [hi, lo]);

  /* And once precision is dynamic the gutter has to be too: a fixed 52px held
     "$1,920" fine and clipped "$0.023434" off the right edge on a phone. Sized
     from the widest label at the mono face's ~6px advance at 10px. */
  const gutter = useMemo(() => {
    const widest = Math.max(...ticks.map(v => formatPrice(v, decimals).length));
    return Math.max(GUTTER_MIN, widest * 6 + 14);
  }, [ticks, decimals]);

  const plotW = Math.max(0, width - PAD.left - gutter);
  const y = (v: number) => PAD.top + ((hi - v) / (hi - lo)) * plotH;
  const step = candles.length ? plotW / candles.length : 0;
  const body = Math.max(1, Math.min(9, step * 0.62));

  const active = hover !== null ? candles[hover] : null;

  function onMove(e: React.PointerEvent<SVGSVGElement>) {
    if (!step) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left - PAD.left;
    const i = Math.floor(x / step);
    setHover(i >= 0 && i < candles.length ? i : null);
  }

  return (
    <div ref={wrap} className="chart-plot" style={{ height }}>
      {width > 0 && (
        <svg
          width={width}
          height={height}
          onPointerMove={onMove}
          onPointerLeave={() => setHover(null)}
          style={{ display: 'block', touchAction: 'pan-y' }}
        >
          {/* Ruling, in the board's own hairline rather than a chart grid. */}
          {ticks.map((v, i) => (
            <g key={i}>
              <line
                x1={PAD.left}
                x2={PAD.left + plotW}
                y1={y(v)}
                y2={y(v)}
                stroke="rgba(6,38,79,0.08)"
                strokeWidth={1}
                shapeRendering="crispEdges"
              />
              <text
                x={PAD.left + plotW + 8}
                y={y(v) + 3.5}
                fontSize={10}
                fill="var(--color-ink-mut)"
                fontFamily="var(--font-mono)"
              >
                {formatPrice(v, decimals)}
              </text>
            </g>
          ))}

          {candles.map((c, i) => {
            const cx = PAD.left + i * step + step / 2;
            const up = c.c >= c.o;
            const tint = up ? 'var(--color-grass-deep)' : 'var(--color-alarm-deep)';
            const yO = y(c.o);
            const yC = y(c.c);
            const top = Math.min(yO, yC);
            const h = Math.max(1, Math.abs(yC - yO));
            return (
              <g key={c.t} opacity={hover === null || hover === i ? 1 : 0.55}>
                <line x1={cx} x2={cx} y1={y(c.h)} y2={y(c.l)} stroke={tint} strokeWidth={1} />
                <rect
                  x={cx - body / 2}
                  y={top}
                  width={body}
                  height={h}
                  fill={up ? 'var(--color-leaf)' : 'var(--color-alarm)'}
                  stroke={tint}
                  strokeWidth={0.75}
                  rx={0.5}
                />
              </g>
            );
          })}

          {active && (
            <line
              x1={PAD.left + hover! * step + step / 2}
              x2={PAD.left + hover! * step + step / 2}
              y1={PAD.top}
              y2={PAD.top + plotH}
              stroke="rgba(8,42,92,0.35)"
              strokeWidth={1}
              strokeDasharray="3 3"
            />
          )}

          {/* Time gutter: the two ends, which is all a fixed window needs. */}
          {candles.length > 1 && (
            <>
              <text x={PAD.left} y={height - 6} fontSize={10} fill="var(--color-ink-mut)" fontFamily="var(--font-mono)">
                {formatTime(candles[0].t)}
              </text>
              <text
                x={PAD.left + plotW}
                y={height - 6}
                fontSize={10}
                textAnchor="end"
                fill="var(--color-ink-mut)"
                fontFamily="var(--font-mono)"
              >
                {formatTime(candles[candles.length - 1].t)}
              </text>
            </>
          )}
        </svg>
      )}

      {active && (
        <div className="chart-readout tabular">
          <span className="text-ink-mut">{formatTime(active.t, true)}</span>
          <span>O {formatPrice(active.o, decimals)}</span>
          <span>H {formatPrice(active.h, decimals)}</span>
          <span>L {formatPrice(active.l, decimals)}</span>
          <span className="font-semibold text-ink">C {formatPrice(active.c, decimals)}</span>
        </div>
      )}
    </div>
  );
}

/** Crypto prices span BTC to a sub-cent memecoin, so precision has to scale. */
function formatPrice(v: number, digits = magnitudeDigits(v)): string {
  return `$${v.toLocaleString('en-US', { minimumFractionDigits: digits, maximumFractionDigits: digits })}`;
}

function magnitudeDigits(v: number): number {
  const a = Math.abs(v);
  return a >= 1000 ? 0 : a >= 100 ? 1 : a >= 1 ? 2 : a >= 0.01 ? 4 : 6;
}

/** Enough decimals that adjacent gridlines can never print the same number. */
function decimalsFor(span: number, magnitude: number): number {
  const base = magnitudeDigits(magnitude);
  if (!(span > 0)) return base;
  const needed = Math.ceil(-Math.log10(span / 4)) + 1;
  return Math.min(8, Math.max(base, needed, 0));
}

function formatTime(unixSeconds: number, withTime = false): string {
  const d = new Date(unixSeconds * 1000);
  return d.toLocaleString('en-US', {
    month: 'short',
    day: 'numeric',
    ...(withTime ? { hour: 'numeric', minute: '2-digit' } : {}),
  });
}
