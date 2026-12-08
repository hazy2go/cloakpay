import Link from 'next/link';

/** The mark is an envelope printed with the security tint. */
export function Mark({ size = 26 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true" className="shrink-0">
      <defs>
        <pattern id="cp-w" width="9" height="4.5" patternUnits="userSpaceOnUse">
          <path d="M0 2.25 Q2.25 0 4.5 2.25 T9 2.25" fill="none" stroke="#fff" strokeOpacity=".55" strokeWidth=".7" />
        </pattern>
      </defs>
      <rect width="64" height="64" rx="14" fill="#2a39c8" />
      <rect x="12" y="18" width="40" height="28" rx="4" fill="url(#cp-w)" stroke="#fff" strokeWidth="3.5" />
      <path d="M12 22 L32 36 L52 22" fill="none" stroke="#fff" strokeWidth="3.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}

export function Wordmark({ className = '', tone = 'paper' }: { className?: string; tone?: 'paper' | 'night' }) {
  return (
    <Link href="/" className={`inline-flex items-center gap-2.5 ${className}`} aria-label="CloakPay home">
      <Mark />
      <span
        className={`text-[18px] font-extrabold tracking-[-0.02em] ${tone === 'night' ? 'text-white' : 'text-ink'}`}
        style={{ fontFamily: 'var(--font-display)', fontStretch: '112%' }}
      >
        CloakPay
      </span>
    </Link>
  );
}
