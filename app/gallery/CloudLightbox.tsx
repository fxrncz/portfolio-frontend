"use client";

import Image from "next/image";
import { useEffect, useImperativeHandle, useRef, useState, type Ref, type RefObject } from "react";
import { flushSync } from "react-dom";
import gsap from "gsap";
import type Lenis from "lenis";
import { CLOUD_PHOTOS, TILE_SIZES, pad2 } from "./photos";

export type LightboxHandle = { open: (index: number) => void };

type Props = {
  ref?: Ref<LightboxHandle>;
  lenisRef: RefObject<Lenis | null>;
  /** The tile's image box for photo `i`, revealed and ready to measure. */
  getSource: (i: number) => HTMLElement | null;
  /** Photo shown in the viewer (null when closed): the page hides that tile so
   *  the photo looks lifted off the wall rather than copied. */
  onActiveChange: (i: number | null) => void;
};

/* Pixel-dissolve grid over the photo: 9 × 12 square cells on the 3:4 stage. */
const COLS = 9;
const ROWS = 12;
const CELLS = Array.from({ length: COLS * ROWS }, (_, k) => k);

const FLY = { duration: 0.9, ease: "expo.inOut" } as const;

/**
 * Full-screen viewer. Opens by flying the tile's photo up to the stage (a
 * FLIP: the stage is laid out by CSS, and only x/y/scale tween, so it is
 * resize-safe), turns it from grayscale to colour, and flies it back to its
 * tile on close. Moving between photos dissolves through square "pixels"
 * that sweep in the direction of travel, like the landing page's portals.
 */
export default function CloudLightbox({ ref, lenisRef, getSource, onActiveChange }: Props) {
  const [index, setIndex] = useState(0);
  const [open, setOpen] = useState(false);
  const indexRef = useRef(0);
  const openRef = useRef(false);
  const busyRef = useRef(false);
  const returnFocusRef = useRef<HTMLElement | null>(null);
  const loadedRef = useRef<(() => void) | null>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);

  const rootRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const tintRef = useRef<HTMLDivElement>(null);
  const cellsRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);

  const parts = () => {
    const root = rootRef.current!;
    return {
      rises: root.querySelectorAll<HTMLElement>(".lb-rise"),
      thumbs: root.querySelectorAll<HTMLElement>(".lb-thumb"),
      cells: cellsRef.current!.querySelectorAll<HTMLElement>(".lb-cell"),
    };
  };

  /** Transform that puts the (untransformed) stage exactly over `el`. */
  const fitOver = (el: HTMLElement) => {
    const stage = stageRef.current!;
    gsap.set(stage, { clearProps: "transform" });
    const s = stage.getBoundingClientRect();
    const r = el.getBoundingClientRect();
    return { x: r.left - s.left, y: r.top - s.top, scale: r.width / s.width };
  };

  const openAt = (i: number) => {
    if (openRef.current || busyRef.current) return;
    const source = getSource(i);
    const root = rootRef.current;
    const stage = stageRef.current;
    if (!source || !root || !stage) return;

    busyRef.current = true;
    openRef.current = true;
    indexRef.current = i;
    returnFocusRef.current = document.activeElement as HTMLElement | null;
    flushSync(() => {
      setIndex(i);
      setOpen(true);
    });
    lenisRef.current?.stop();

    const { rises, thumbs, cells } = parts();
    gsap.set(root, { autoAlpha: 1 });
    gsap.set(cells, { scale: 0 });
    gsap.set(stage, { transformOrigin: "0 0", ...fitOver(source) });
    gsap.set(tintRef.current, { filter: "grayscale(1)" });
    gsap.set(backdropRef.current, { opacity: 0 });
    gsap.set(rises, { yPercent: 120 });
    gsap.set(thumbs, { y: 14, autoAlpha: 0 });
    onActiveChange(i);

    tlRef.current?.kill();
    tlRef.current = gsap
      .timeline({
        onComplete: () => {
          busyRef.current = false;
          closeBtnRef.current?.focus({ preventScroll: true });
        },
      })
      .to(backdropRef.current, { opacity: 1, duration: 0.55, ease: "power2.out" }, 0)
      .to(stage, { x: 0, y: 0, scale: 1, ...FLY }, 0)
      .to(tintRef.current, { filter: "grayscale(0)", duration: 0.9, ease: "power2.out" }, 0.35)
      .to(rises, { yPercent: 0, duration: 0.6, stagger: 0.05, ease: "expo.out" }, 0.45)
      .to(thumbs, { y: 0, autoAlpha: 1, duration: 0.5, stagger: 0.03, ease: "power3.out" }, 0.5);
  };

  const close = () => {
    if (!openRef.current || busyRef.current) return;
    const i = indexRef.current;
    const source = getSource(i);
    const stage = stageRef.current;
    if (!source || !stage) return;
    busyRef.current = true;

    // If the viewer moved to a photo that is off screen, bring its tile into
    // view (instantly, under the black backdrop) so the photo can fly home.
    const r = source.getBoundingClientRect();
    if (r.bottom < 0 || r.top > window.innerHeight) {
      lenisRef.current?.scrollTo(source, {
        immediate: true,
        force: true,
        offset: -(window.innerHeight - r.height) / 2,
      });
    }
    onActiveChange(i);

    const { rises, thumbs } = parts();
    const target = fitOver(source); // stage is untransformed while open
    tlRef.current?.kill();
    tlRef.current = gsap
      .timeline({
        onComplete: () => {
          gsap.set(rootRef.current, { autoAlpha: 0 });
          gsap.set(stage, { clearProps: "transform" });
          onActiveChange(null);
          openRef.current = false;
          busyRef.current = false;
          setOpen(false);
          lenisRef.current?.start();
          // Focus the tile the photo landed on (it may differ from the one opened).
          const tile = source.closest("button") ?? returnFocusRef.current;
          tile?.focus({ preventScroll: true });
        },
      })
      .to(rises, { yPercent: 120, duration: 0.35, stagger: 0.03, ease: "power3.in" }, 0)
      .to(thumbs, { y: 14, autoAlpha: 0, duration: 0.3, stagger: 0.02, ease: "power2.in" }, 0)
      .to(stage, { ...target, duration: 0.8, ease: "expo.inOut" }, 0.05)
      .to(tintRef.current, { filter: "grayscale(1)", duration: 0.6, ease: "power2.inOut" }, 0.15)
      .to(backdropRef.current, { opacity: 0, duration: 0.5, ease: "power2.inOut" }, 0.32);
  };

  /** Pixel dissolve to photo `to`; `dir` decides which way the pixels sweep. */
  const go = (to: number, dir: 1 | -1) => {
    if (!openRef.current || busyRef.current) return;
    const n = CLOUD_PHOTOS.length;
    const next = (to + n) % n;
    if (next === indexRef.current) return;
    busyRef.current = true;

    const { cells } = parts();
    // Sweep across the columns in the direction of travel, with jitter so
    // it reads as pixels popping rather than a straight wipe.
    const delays = Array.from(cells, (_, k) => {
      const col = k % COLS;
      const t = dir > 0 ? col / (COLS - 1) : 1 - col / (COLS - 1);
      return t * 0.26 + Math.random() * 0.14;
    });

    const reveal = () => {
      gsap.to(cells, {
        scale: 0,
        duration: 0.28,
        ease: "power2.out",
        delay: (k) => delays[k],
        onComplete: () => {
          busyRef.current = false;
        },
      });
    };

    tlRef.current?.kill();
    tlRef.current = gsap.timeline().to(cells, {
      scale: 1.02,
      duration: 0.22,
      ease: "power2.in",
      delay: (k: number) => delays[k],
      onComplete: () => {
        // Swap under full cover, then wait for the new photo (cached tiles
        // load instantly; anything else gets a short grace period).
        let done = false;
        const finish = () => {
          if (done) return;
          done = true;
          loadedRef.current = null;
          reveal();
        };
        loadedRef.current = finish;
        indexRef.current = next;
        flushSync(() => setIndex(next));
        onActiveChange(next);
        gsap.delayedCall(0.6, finish);
      },
    });
  };

  useImperativeHandle(ref, () => ({ open: openAt }));

  // Keyboard: Esc closes, arrows browse, Tab stays inside the dialog.
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        go(indexRef.current + 1, 1);
      } else if (e.key === "ArrowLeft") {
        e.preventDefault();
        go(indexRef.current - 1, -1);
      } else if (e.key === "Tab") {
        const focusables = rootRef.current?.querySelectorAll<HTMLElement>("button");
        if (!focusables?.length) return;
        const first = focusables[0];
        const last = focusables[focusables.length - 1];
        if (e.shiftKey && document.activeElement === first) {
          e.preventDefault();
          last.focus();
        } else if (!e.shiftKey && document.activeElement === last) {
          e.preventDefault();
          first.focus();
        }
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // close/go only read refs, so the listener never goes stale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => () => {
    tlRef.current?.kill();
  }, []);

  // Swipe on touch screens.
  const swipeX = useRef<number | null>(null);

  const photo = CLOUD_PHOTOS[index];
  const n = CLOUD_PHOTOS.length;
  const textBtn =
    "pointer-events-auto inline-block overflow-hidden align-bottom text-[0.62rem] font-medium uppercase leading-none tracking-[-0.035em] text-white/70 transition-colors duration-300 hover:text-white focus-visible:text-white focus-visible:outline-none sm:text-xs md:text-sm";

  return (
    <div
      ref={rootRef}
      role="dialog"
      aria-modal="true"
      aria-label="Cloud photo viewer"
      aria-hidden={!open}
      inert={!open}
      className="invisible fixed inset-0 z-100 opacity-0"
    >
      <div ref={backdropRef} className="absolute inset-0 bg-black" onClick={close} />

      {/* Top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between px-4 pt-4 text-white sm:px-6 sm:pt-6 md:px-8 lg:px-10">
        <p className="inline-block overflow-hidden text-[0.62rem] font-medium uppercase leading-none tracking-[-0.035em] sm:text-xs md:text-sm">
          <span className="lb-rise inline-block tabular-nums" aria-live="polite">
            Clouds — {pad2(index + 1)} / {pad2(n)}
          </span>
        </p>
        <button ref={closeBtnRef} type="button" onClick={close} className={textBtn}>
          <span className="lb-rise inline-flex items-center gap-2">
            Close
            <span aria-hidden className="h-2.5 w-2.5 rotate-45 bg-current" />
          </span>
        </button>
      </div>

      {/* Stage: its size is pure CSS (3:4, fits the screen minus the bars) */}
      <div className="pointer-events-none absolute inset-x-0 top-12 bottom-20 flex items-center justify-center sm:top-14 sm:bottom-28">
        <div
          ref={stageRef}
          className="pointer-events-auto relative aspect-3/4 w-[min(calc(100vw-2rem),calc((100svh-9rem)*0.75))] touch-pan-y overflow-hidden bg-neutral-900 will-change-transform sm:w-[min(calc(100vw-3rem),calc((100svh-12rem)*0.75))]"
          onPointerDown={(e) => {
            swipeX.current = e.clientX;
          }}
          onPointerUp={(e) => {
            if (swipeX.current === null) return;
            const dx = e.clientX - swipeX.current;
            swipeX.current = null;
            if (Math.abs(dx) > 48) go(indexRef.current + (dx < 0 ? 1 : -1), dx < 0 ? 1 : -1);
          }}
        >
          <div ref={tintRef} className="absolute inset-0">
            {/* Tile-sized copy (already cached) first, sharper copy on top. */}
            <Image
              key={`lo-${photo.src}`}
              src={photo.src}
              alt=""
              aria-hidden
              fill
              sizes={TILE_SIZES}
              quality={92}
              className="object-cover"
              onLoad={() => loadedRef.current?.()}
            />
            <Image
              key={`hi-${photo.src}`}
              src={photo.src}
              alt={photo.alt}
              fill
              sizes="(max-width: 640px) 100vw, 46vw"
              quality={92}
              className="object-cover opacity-0 transition-opacity duration-500"
              onLoad={(e) => {
                e.currentTarget.style.opacity = "1";
              }}
            />
          </div>
          <div
            ref={cellsRef}
            aria-hidden
            className="pointer-events-none absolute inset-0 grid"
            style={{
              gridTemplateColumns: `repeat(${COLS}, 1fr)`,
              gridTemplateRows: `repeat(${ROWS}, 1fr)`,
            }}
          >
            {CELLS.map((k) => (
              <span key={k} className="lb-cell block bg-black" style={{ transform: "scale(0)" }} />
            ))}
          </div>
        </div>
      </div>

      {/* Bottom bar: prev · filmstrip · next */}
      <div className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-4 px-4 pb-5 text-white sm:px-6 sm:pb-6 md:px-8 lg:px-10">
        <button type="button" onClick={() => go(index - 1, -1)} className={textBtn}>
          <span className="lb-rise inline-block">← Prev</span>
        </button>
        <div className="pointer-events-auto hidden items-end gap-2 sm:flex">
          {CLOUD_PHOTOS.map((p, i) => (
            <button
              key={p.src}
              type="button"
              aria-label={`Show photo ${i + 1}`}
              aria-current={i === index}
              onClick={() => go(i, i > index ? 1 : -1)}
              className="lb-thumb group relative h-14 w-10.5 overflow-hidden outline-none focus-visible:ring-1 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-black"
            >
              <Image
                src={p.src}
                alt=""
                fill
                sizes="48px"
                className={`object-cover transition-[filter,opacity] duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  i === index
                    ? "opacity-100 grayscale-0"
                    : "opacity-35 grayscale group-hover:opacity-80"
                }`}
              />
              <span
                aria-hidden
                className={`absolute inset-x-0 bottom-0 h-0.5 origin-left bg-white transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  i === index ? "scale-x-100" : "scale-x-0"
                }`}
              />
            </button>
          ))}
        </div>
        <button type="button" onClick={() => go(index + 1, 1)} className={textBtn}>
          <span className="lb-rise inline-block">Next →</span>
        </button>
      </div>
    </div>
  );
}
