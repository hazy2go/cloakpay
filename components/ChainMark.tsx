/**
 * Chain marks.
 *
 * A departures board whose every row shows the same lamp is a board where every
 * service has the same status — the form's skin without its information. Each
 * network gets its own drawn mark instead, so the rows differentiate at a
 * glance and the lamp goes back to meaning "this feed is live" on the rail.
 *
 * Authored SVG in one stroke weight rather than fetched brand assets: the marks
 * stay a consistent family, need no third-party requests, and carry the world's
 * own glazing — a lit rim and a specular cap, like every other surface here.
 */

type Mark = { d: string; tint: string; deep: string };

/** Simplified glyphs, one 24-unit grid, one visual weight. */
const MARKS: Record<string, Mark> = {
  // Ethereum — the octahedron.
  'ethereum':        { d: 'M12 3 5.5 12.6 12 16.4l6.5-3.8L12 3Zm0 15.1-6.5-3.9L12 21l6.5-6.8-6.5 3.9Z', tint: '#9db2f2', deep: '#4a5fa8' },
  // Sonic — the hub. Drawn as a ring with a core, since everything transfers here.
  'sonic':           { d: 'M12 2.6a9.4 9.4 0 1 0 0 18.8 9.4 9.4 0 0 0 0-18.8Zm0 3.2a6.2 6.2 0 1 1 0 12.4 6.2 6.2 0 0 1 0-12.4Zm0 3.4a2.8 2.8 0 1 0 0 5.6 2.8 2.8 0 0 0 0-5.6Z', tint: '#ffd98a', deep: '#b57d12' },
  // Solana — three stacked slanted bars.
  'solana':          { d: 'M6.6 7.1h12l-2.6 2.6h-12l2.6-2.6Zm0 4.2h12l-2.6 2.6h-12l2.6-2.6Zm0 4.2h12L16 18.1H4l2.6-2.6Z', tint: '#a5f3d0', deep: '#1f8f6b' },
  'bsc':             { d: 'M12 3.4 8.9 6.5 12 9.6l3.1-3.1L12 3.4ZM6.6 8.7 3.5 11.8l3.1 3.1 3.1-3.1-3.1-3.1Zm10.8 0-3.1 3.1 3.1 3.1 3.1-3.1-3.1-3.1ZM12 12.4l-3.1 3.1L12 18.6l3.1-3.1L12 12.4Z', tint: '#ffe07a', deep: '#a67c05' },
  'arbitrum':        { d: 'M12 2.8 3.6 7.6v8.8L12 21.2l8.4-4.8V7.6L12 2.8Zm0 3 5.8 3.3v6.6L12 18.2 6.2 14.9V8.3L12 5.8Z', tint: '#a9d4f5', deep: '#2f6f9e' },
  'base':            { d: 'M12 2.6a9.4 9.4 0 1 0 0 18.8 9.4 9.4 0 0 0 0-18.8Zm0 3a6.4 6.4 0 0 1 6.3 5.2H8.4v2.4h9.9A6.4 6.4 0 1 1 12 5.6Z', tint: '#8fb6ff', deep: '#1c4fd8' },
  'optimism':        { d: 'M8.4 7.6a4.4 4.4 0 1 0 0 8.8 4.4 4.4 0 0 0 0-8.8Zm0 2.6a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6Zm7.2-2.6a4.4 4.4 0 1 0 0 8.8 4.4 4.4 0 0 0 0-8.8Zm0 2.6a1.8 1.8 0 1 1 0 3.6 1.8 1.8 0 0 1 0-3.6Z', tint: '#ff9d9d', deep: '#c2352f' },
  'polygon':         { d: 'M15.9 8.4 12 6.2 8.1 8.4v4.4L12 15l3.9-2.2V8.4Zm3.6 1.4v6L12 20l-7.5-4.2v-6L12 5.6l7.5 4.2Z', tint: '#c9a8f5', deep: '#6b3fb0' },
  'avalanche':       { d: 'M12 3.2 2.9 19.4h5.2l2.4-4.3h5.2l-2.6-4.5h-1.9L12 3.2Zm3.2 9.5 3.9 6.7h-5.2l-2.3-4 1.7-2.9 1.9.2Z', tint: '#ff9b93', deep: '#c02b21' },
  'sui':             { d: 'M12 2.8c3.4 4 5.6 6.6 5.6 9.6a5.6 5.6 0 1 1-11.2 0c0-3 2.2-5.6 5.6-9.6Zm0 4.3c-1.9 2.3-3 3.9-3 5.3a3 3 0 0 0 6 0c0-1.4-1.1-3-3-5.3Z', tint: '#8fd9ff', deep: '#1a6fa8' },
  'stellar':         { d: 'M20 6.2 4 13.9v2.6l16-7.7V6.2ZM4 7.5v2.6l16 7.7v-2.6L4 7.5Z', tint: '#c6d2de', deep: '#4a5a6a' },
  'icon':            { d: 'M12 2.6a9.4 9.4 0 1 0 0 18.8 9.4 9.4 0 0 0 0-18.8Zm0 3.6a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8Zm0 7a2.4 2.4 0 1 1 0 4.8 2.4 2.4 0 0 1 0-4.8Z', tint: '#8fd0e8', deep: '#1c6b86' },
};

const FALLBACK: Mark = { d: 'M12 3.6 4.8 7.8v8.4L12 20.4l7.2-4.2V7.8L12 3.6Z', tint: '#bcd6ec', deep: '#3f6288' };

function keyFor(name: string): string {
  return name.toLowerCase().replace(/[^a-z]/g, '');
}

export function ChainMark({ name, size = 26 }: { name: string; size?: number }) {
  const mark = MARKS[keyFor(name)] ?? FALLBACK;
  const id = `cm-${keyFor(name)}`;

  return (
    <span
      className="relative inline-flex shrink-0 items-center justify-center rounded-[7px]"
      style={{
        width: size,
        height: size,
        background: `linear-gradient(180deg, ${mark.tint} 0%, ${mark.deep} 100%)`,
        boxShadow:
          'inset 0 1px 0 rgba(255,255,255,0.85), inset 0 -1px 2px rgba(6,38,79,0.35), 0 1px 2px rgba(6,38,79,0.30)',
      }}
      aria-hidden="true"
    >
      {/* Specular cap — the same gel treatment the buttons carry. */}
      <span
        className="pointer-events-none absolute inset-x-[2px] top-[2px] h-[42%] rounded-[5px]"
        style={{
          background: 'linear-gradient(180deg, rgba(255,255,255,0.72) 0%, rgba(255,255,255,0.06) 100%)',
        }}
      />
      <svg
        viewBox="0 0 24 24"
        width={size * 0.62}
        height={size * 0.62}
        className="relative"
        role="presentation"
      >
        <path d={mark.d} fill="#ffffff" fillOpacity="0.95" />
        <title>{id}</title>
      </svg>
    </span>
  );
}
