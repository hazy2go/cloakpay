'use client';

import { useEffect, useRef } from 'react';
import { animate, utils } from 'animejs';

/**
 * Scroll-driven entrance for a group of children.
 *
 * Triggered with an IntersectionObserver rather than anime's `onScroll`, which
 * scrubs animation progress against scroll position — leaving elements parked
 * part-way through (measured at 0.05 and 0.49 opacity) when the reader had
 * already scrolled past them. This plays each reveal once, on entry, to
 * completion.
 *
 * Children are rendered visible in markup; the start state is applied in the
 * effect, so with JS disabled or broken nothing is ever hidden.
 */
export function ScrollReveal({
  children,
  selector = ':scope > *',
  stagger = 90,
  y = 22,
  className = '',
}: {
  children: React.ReactNode;
  selector?: string;
  stagger?: number;
  y?: number;
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const host = root.current;
    if (!host) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const els = Array.from(host.querySelectorAll<HTMLElement>(selector));
    if (els.length === 0) return;

    utils.set(els, { opacity: 0, translateY: y, filter: 'blur(8px)' });

    let index = 0;
    const seen = new WeakSet<HTMLElement>();

    const reveal = (el: HTMLElement) => {
      if (seen.has(el)) return;
      seen.add(el);
      animate(el, {
        opacity: 1,
        translateY: 0,
        filter: 'blur(0px)',
        duration: 720,
        delay: (index++ % 4) * stagger,
        ease: 'out(4)',
      });
    };

    const io = new IntersectionObserver(
      entries => {
        for (const entry of entries) {
          if (!entry.isIntersecting) continue;
          reveal(entry.target as HTMLElement);
          io.unobserve(entry.target);
        }
      },
      { rootMargin: '0px 0px -12% 0px', threshold: 0.05 },
    );

    els.forEach(el => io.observe(el));

    // A safety net: anything still hidden after a moment is revealed outright.
    // An entrance effect must never be the reason content cannot be read.
    const failsafe = window.setTimeout(() => {
      els.forEach(el => {
        if (!seen.has(el)) {
          seen.add(el);
          utils.set(el, { opacity: 1, translateY: 0, filter: 'blur(0px)' });
        }
      });
    }, 4000);

    return () => {
      io.disconnect();
      window.clearTimeout(failsafe);
    };
  }, [selector, stagger, y]);

  return (
    <div ref={root} className={className}>
      {children}
    </div>
  );
}
