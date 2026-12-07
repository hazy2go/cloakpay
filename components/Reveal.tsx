'use client';

import { useEffect, useRef } from 'react';
import { animate, createScope, type Scope } from 'animejs';

/**
 * Entrance for a block that has just become relevant — a panel appearing, a
 * stage advancing, an error arriving.
 *
 * The element is rendered visible and animated from an already-legible state,
 * so nothing depends on JS to be readable and reduced-motion simply skips the
 * movement rather than hiding content.
 */
export function Reveal({
  children,
  y = 8,
  delay = 0,
  duration = 520,
  className = '',
}: {
  children: React.ReactNode;
  y?: number;
  delay?: number;
  duration?: number;
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const scope = useRef<Scope | null>(null);

  useEffect(() => {
    if (!root.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    scope.current = createScope({ root: root.current }).add(() => {
      animate(root.current!, {
        opacity: [0, 1],
        y: [y, 0],
        duration,
        delay,
        ease: 'out(4)',
      });
    });

    return () => scope.current?.revert();
  }, [y, delay, duration]);

  return (
    <div ref={root} className={className}>
      {children}
    </div>
  );
}
