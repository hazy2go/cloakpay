'use client';

import { useEffect, useMemo, useRef } from 'react';
import { animate, createScope, utils, type Scope } from 'animejs';

/**
 * The drifting layer.
 *
 * These are photographed bubbles and droplets keyed out of a black plate, not
 * CSS circles — a radial-gradient sphere never reads as Aero, because the whole
 * aesthetic lives in thin-film iridescence and real specular refraction that a
 * gradient cannot fake.
 *
 * Everything is bounded: a fixed sprite count, transform-only animation, and a
 * hard stop under prefers-reduced-motion, so an ambient layer never costs the
 * page its scroll.
 */

type Sprite = {
  src: string;
  size: number;
  left: number;
  top: number;
  drift: number;
  rise: number;
  duration: number;
  delay: number;
  opacity: number;
  blur: number;
};

const BUBBLES = ['/img/bubble-1.webp', '/img/bubble-2.webp', '/img/bubble-3.webp', '/img/bubble-4.webp'];
const DROPS = ['/img/drop-1.webp', '/img/drop-2.webp', '/img/drop-3.webp'];

/** Deterministic so server and client agree; a random layout would hydrate-mismatch. */
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 1664525 + 1013904223) % 4294967296;
    return s / 4294967296;
  };
}

function buildSprites(count: number, seed: number): Sprite[] {
  const rand = seeded(seed);
  const pool = [...BUBBLES, ...DROPS];
  return Array.from({ length: count }, (_, i) => {
    const isBubble = rand() > 0.38;
    const src = isBubble
      ? BUBBLES[Math.floor(rand() * BUBBLES.length)]
      : DROPS[Math.floor(rand() * DROPS.length)];
    void pool;
    // Depth: small sprites sit far back, drift slowly and blur slightly.
    const depth = rand();
    const size = 22 + depth * 104;

    // Keep the drift out of the reading column. Sprites this size are lovely
    // over open sky and ruinous over a headline, so the left third of the
    // viewport — where display type and the lede live — stays clear, and
    // anything that does land near it is small and far back.
    let left = rand() * 100;
    if (left < 42 && size > 56) left = 42 + rand() * 58;

    return {
      src,
      size,
      left,
      top: rand() * 100,
      drift: (rand() - 0.5) * 90,
      rise: 90 + rand() * 200,
      duration: 16000 + rand() * 22000,
      delay: -rand() * 20000,
      opacity: 0.26 + depth * 0.40,
      blur: (1 - depth) * 2.4,
      // index kept only for a stable key
      ...({ i } as object),
    };
  });
}

export function Ambient({ count = 12, seed = 7 }: { count?: number; seed?: number }) {
  const sprites = useMemo(() => buildSprites(count, seed), [count, seed]);
  const root = useRef<HTMLDivElement>(null);
  const scope = useRef<Scope | null>(null);

  useEffect(() => {
    if (!root.current) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    scope.current = createScope({ root: root.current }).add(() => {
      utils.$('.ambient-sprite').forEach((el, i) => {
        const s = sprites[i];
        if (!s) return;

        // The rise: a long, slow ascent that loops seamlessly.
        animate(el, {
          translateY: [0, -s.rise],
          translateX: [0, s.drift],
          duration: s.duration,
          delay: s.delay,
          loop: true,
          ease: 'linear',
        });

        // Breathing scale and opacity on their own cycles, so the layer never
        // pulses in unison — that synchronicity is what makes drift look fake.
        animate(el, {
          scale: [1, 1.06 + (i % 5) * 0.012],
          opacity: [s.opacity, Math.min(1, s.opacity + 0.18)],
          duration: 5200 + (i % 7) * 900,
          delay: -(i * 640),
          loop: true,
          alternate: true,
          ease: 'inOut(2)',
        });
      });
    });

    return () => scope.current?.revert();
  }, [sprites]);

  /**
   * Parallax. The plate and the sprites are both `fixed`, so without this the
   * world moves exactly zero pixels as you scroll and the depth the sprites
   * imply is never paid off. Each sprite tracks scroll at a rate set by its own
   * depth, and the sky drifts slower still behind all of them.
   */
  useEffect(() => {
    const host = root.current;
    if (!host) return;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;

    const plate = document.querySelector<HTMLElement>('.sky-plate');
    const els = Array.from(host.querySelectorAll<HTMLElement>('.ambient-sprite'));
    let ticking = false;

    const apply = () => {
      ticking = false;
      const y = window.scrollY;
      els.forEach((el, i) => {
        const depth = sprites[i]?.opacity ?? 0.4;
        const wrap = el.parentElement;
        if (wrap) wrap.style.transform = `translate3d(0, ${-y * (0.06 + depth * 0.20)}px, 0)`;
      });
      if (plate) plate.style.transform = `translate3d(0, ${-y * 0.035}px, 0) scale(1.06)`;
    };

    const onScrollEvent = () => {
      if (ticking) return;
      ticking = true;
      requestAnimationFrame(apply);
    };

    apply();
    window.addEventListener('scroll', onScrollEvent, { passive: true });
    return () => {
      window.removeEventListener('scroll', onScrollEvent);
      if (plate) plate.style.transform = '';
    };
  }, [sprites]);

  return (
    <div
      ref={root}
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 z-[-1] overflow-hidden"
    >
      {sprites.map((s, i) => (
        <span
          key={i}
          className="absolute block"
          style={{ left: `${s.left}%`, top: `${s.top}%`, willChange: 'transform' }}
        >
          <img
            src={s.src}
            alt=""
            loading="lazy"
            decoding="async"
            className="ambient-sprite block"
            style={{
              width: s.size,
              height: s.size,
              opacity: s.opacity,
              filter: s.blur > 0.15 ? `blur(${s.blur.toFixed(2)}px)` : undefined,
            }}
          />
        </span>
      ))}
    </div>
  );
}
