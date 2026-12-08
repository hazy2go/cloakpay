/**
 * A guilloche rosette: the engraved, interlaced line pattern printed on
 * banknotes and cheques so they can't be copied. Drawn from three bands of
 * curves, each a radius wobbling at two frequencies, repeated around the
 * centre. Pure SVG, computed once; each band is one path reused by <use>.
 */

type Band = { r: number; a: number; n: number; b: number; m: number; copies: number; width: number; opacity: number };

const BANDS: Band[] = [
  { r: 300, a: 46, n: 9, b: 14, m: 27, copies: 16, width: 0.8, opacity: 0.75 },
  { r: 205, a: 34, n: 12, b: 10, m: 36, copies: 14, width: 0.75, opacity: 0.6 },
  { r: 112, a: 26, n: 7, b: 8, m: 21, copies: 12, width: 0.7, opacity: 0.6 },
];

function bandPath({ r, a, n, b, m }: Band, steps = 720): string {
  let d = '';
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const rad = r + a * Math.sin(n * t) + b * Math.sin(m * t + Math.PI / 3);
    const x = rad * Math.cos(t);
    const y = rad * Math.sin(t);
    d += `${i ? 'L' : 'M'}${x.toFixed(1)} ${y.toFixed(1)}`;
  }
  return d + 'Z';
}

const PATHS = BANDS.map(b => bandPath(b));

export function Guilloche({ id, className = '', size = 720 }: { id: string; className?: string; size?: number }) {
  const half = 380;
  return (
    <svg
      className={`guilloche ${className}`}
      width={size}
      height={size}
      viewBox={`${-half} ${-half} ${half * 2} ${half * 2}`}
      fill="none"
      aria-hidden="true"
    >
      <defs>
        {PATHS.map((d, i) => (
          <path key={i} id={`${id}-${i}`} d={d} />
        ))}
      </defs>
      {BANDS.map((band, i) => (
        <g key={i}>
          <g className={i % 2 ? 'turn-rev' : 'turn'}>
          {Array.from({ length: band.copies }, (_, k) => (
            <use
              key={k}
              href={`#${id}-${i}`}
              transform={`rotate(${((360 / band.n) * k) / band.copies})`}
              stroke="currentColor"
              strokeWidth={band.width}
              strokeOpacity={band.opacity}
            />
          ))}
          </g>
        </g>
      ))}
      <circle r={half - 8} stroke="currentColor" strokeOpacity={0.25} strokeWidth={0.6} />
      <circle r={half - 14} stroke="currentColor" strokeOpacity={0.18} strokeWidth={0.6} strokeDasharray="2 4" />
    </svg>
  );
}
