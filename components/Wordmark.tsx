import Link from 'next/link';
import Image from 'next/image';

export function Wordmark({ className = '' }: { className?: string }) {
  return (
    <Link
      href="/"
      className={`inline-flex items-center gap-2.5 group ${className}`}
    >
      <Image
        src="/icon-64.png"
        alt="CloakPay"
        width={28}
        height={28}
        priority
        className="block h-6 w-6 rounded-[6px] shadow-[0_2px_6px_rgba(8,42,92,0.32)] sm:h-7 sm:w-7"
      />
      {/* White on the sky: the header sits on the darkened upper plate, where
          ink-on-glass would be invisible. */}
      <span
        className="text-[17px] font-semibold leading-none tracking-tight sm:text-[20px]"
        style={{
          fontFamily: 'var(--font-ui)',
          color: '#ffffff',
          textShadow: '0 1px 2px rgba(3,26,56,0.55)',
        }}
      >
        Cloak<span style={{ color: '#8fe3ff' }}>pay</span>
      </span>
    </Link>
  );
}
