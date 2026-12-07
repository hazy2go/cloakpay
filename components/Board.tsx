'use client';

import { useEffect, useRef } from 'react';
import { animate, stagger, createScope, type Scope } from 'animejs';

/**
 * The departures board.
 *
 * One structure, two jobs: on the landing page it carries live registry rows,
 * at checkout it carries the payment's own route. Deliberately the same
 * component — the thing a visitor watches on the way in is the thing that
 * pays them.
 */

export type BoardStatus = 'live' | 'transit' | 'settled' | 'failed' | 'idle';

export function Board({
  rail,
  railStatus = 'live',
  meta,
  children,
  className = '',
}: {
  rail: string;
  railStatus?: BoardStatus;
  meta?: React.ReactNode;
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <section className={`board ${className}`}>
      <header className="board-rail">
        <Lamp status={railStatus} />
        <span className="rail-label">{rail}</span>
        {meta ? <span className="ml-auto flex items-center gap-3">{meta}</span> : null}
      </header>
      {children}
    </section>
  );
}

export function Lamp({ status, className = '' }: { status: BoardStatus; className?: string }) {
  return <span className={`lamp lamp-${status} ${className}`} aria-hidden="true" />;
}

/**
 * Rows resolve on arrival the way a real board settles: each row drops in
 * behind a wet gloss sweep, staggered down the stack. One authored moment,
 * not a per-element hover trick.
 *
 * Rows are fully visible before the script runs; anime.js only replays them
 * from an already-legible state, so nothing depends on JS to be readable.
 */
export function BoardRows({
  children,
  stagger: step = 55,
  className = '',
}: {
  children: React.ReactNode;
  stagger?: number;
  className?: string;
}) {
  const root = useRef<HTMLDivElement>(null);
  const scope = useRef<Scope | null>(null);

  useEffect(() => {
    if (!root.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    scope.current = createScope({ root: root.current }).add(() => {
      animate('.board-row', {
        opacity: [0, 1],
        y: [-6, 0],
        filter: ['blur(5px)', 'blur(0px)'],
        duration: 620,
        delay: stagger(step),
        ease: 'out(4)',
      });
    });

    return () => scope.current?.revert();
  }, [step]);

  return <div ref={root} className={className}>{children}</div>;
}
