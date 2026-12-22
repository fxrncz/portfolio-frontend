"use client";

import Image from "next/image";
import { useRef, useState, type RefObject } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import type Lenis from "lenis";
import CloudLightbox, { type LightboxHandle } from "./CloudLightbox";
import { CLOUD_PHOTOS, TILE_SIZES, pad2 } from "./photos";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const CAPTION = "Random shots of the sky, taken whenever I remembered to look up.";

/* Staggered "sky wall": columns sit at different heights (CSS `translate`,
   which composes with GSAP's `transform`) and drift at different speeds
   while scrolling, like cloud layers at different altitudes. */
const OFFSETS = [
  // [2-column offset, 3-column (lg) offset] by tile index
  "lg:translate-y-0",
  "translate-y-[18%] lg:translate-y-[26%]",
  "lg:translate-y-[10%]",
  "translate-y-[18%] lg:translate-y-0",
  "lg:translate-y-[26%]",
  "translate-y-[18%] lg:translate-y-[10%]",
  "lg:translate-y-0",
  "translate-y-[18%] lg:translate-y-[26%]",
] as const;
const DRIFT_2 = [3, 9]; // yPercent amplitude per column, 2 columns
const DRIFT_3 = [4, 12, 7]; // 3 columns (lg)

const HIDDEN_CLIP = "inset(100% 0% 0% 0%)";

type Props = {
  /** Page intro has reached the wall: start the scroll reveals. */
  ready: boolean;
  lenisRef: RefObject<Lenis | null>;
};

export default function CloudsSection({ ready, lenisRef }: Props) {
  const sectionRef = useRef<HTMLElement>(null);
  const wallRef = useRef<HTMLDivElement>(null);
  const reelRef = useRef<HTMLSpanElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const cursorRef = useRef<HTMLDivElement>(null);
  const cursorPillRef = useRef<HTMLDivElement>(null);
  const lightboxRef = useRef<LightboxHandle>(null);
  const mediaRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const [cursorNum, setCursorNum] = useState(0);

  /* ── Parallax drift, live counter and progress line ───────────────── */
  useGSAP(
    () => {
      const wall = wallRef.current;
      if (!wall) return;
      const drifts = gsap.utils.toArray<HTMLElement>(".cloud-drift", wall);
      const mm = gsap.matchMedia();

      mm.add(
        {
          two: "(max-width: 1023px) and (prefers-reduced-motion: no-preference)",
          three: "(min-width: 1024px) and (prefers-reduced-motion: no-preference)",
        },
        (ctx) => {
          const amps = ctx.conditions?.three ? DRIFT_3 : DRIFT_2;
          drifts.forEach((el, i) => {
            const a = amps[i % amps.length];
            gsap.fromTo(
              el,
              { yPercent: a },
              {
                yPercent: -a,
                ease: "none",
                scrollTrigger: { trigger: wall, start: "top bottom", end: "bottom top", scrub: true },
              },
            );
          });
        },
      );

      /*
       * Frame counter, paced evenly by scroll: the distance from the top of
       * the page to the end of the wall is split into one step per photo, so
       * it counts 01, 02, 03… one at a time in reading order and lands on the
       * last number as the last row comes into view. (Per-photo triggers fired
       * out of order, and photos side by side in a row passed together, which
       * made it jump: 3 → 6 → 4 → 8.)
       */
      const reel = reelRef.current;
      let shown = -1;
      const updateFrame = () => {
        if (!reel) return;
        const n = drifts.length;
        const wallBottom = wall.getBoundingClientRect().bottom + window.scrollY;
        const range = Math.max(1, wallBottom - window.innerHeight);
        const progress = gsap.utils.clamp(0, 1, window.scrollY / range);
        const frame = Math.min(n - 1, Math.floor(progress * n));
        if (frame === shown) return;
        const first = shown < 0;
        shown = frame;
        // The reel rolls through every number in between, so a quick scroll
        // reads as one smooth spin rather than a jump.
        gsap.to(reel, {
          yPercent: (-100 * frame) / n,
          duration: first ? 0 : 1.1,
          ease: "expo.out",
          overwrite: true,
        });
      };
      ScrollTrigger.create({
        trigger: wall,
        start: "top bottom",
        end: "bottom top",
        onUpdate: updateFrame,
        onRefresh: updateFrame,
      });
      updateFrame();

      if (progressRef.current) {
        gsap.fromTo(
          progressRef.current,
          { scaleX: 0 },
          {
            scaleX: 1,
            ease: "none",
            scrollTrigger: { trigger: wall, start: "top 70%", end: "bottom 70%", scrub: 0.4 },
          },
        );
      }

      return () => mm.revert();
    },
    { scope: sectionRef },
  );

  /* ── Scroll reveal: each photo rises out of its frame ─────────────── */
  useGSAP(
    () => {
      if (!ready) return;
      ScrollTrigger.batch(".cloud-media", {
        start: "top 92%",
        once: true,
        onEnter: (batch) => {
          const els = (batch as HTMLElement[]).filter((el) => !el.dataset.revealed);
          els.forEach((el) => (el.dataset.revealed = "1"));
          gsap.to(els, {
            clipPath: "inset(0% 0% 0% 0%)",
            duration: 1.15,
            ease: "expo.inOut",
            stagger: 0.12,
          });
          gsap.fromTo(
            els.map((el) => el.firstElementChild),
            { scale: 1.35 },
            { scale: 1, duration: 1.5, ease: "expo.out", stagger: 0.12 },
          );
          // Caption slides in as its photo finishes rising.
          gsap.fromTo(
            els.map((el) => el.nextElementSibling),
            { opacity: 0, y: 8 },
            { opacity: 1, y: 0, duration: 0.7, ease: "power3.out", stagger: 0.12, delay: 0.55 },
          );
        },
      });
    },
    { scope: sectionRef, dependencies: [ready] },
  );

  /* ── "VIEW 03" cursor over photos (fine pointers only) ─────────────── */
  useGSAP(() => {
    const cursor = cursorRef.current;
    const pill = cursorPillRef.current;
    if (!cursor || !pill) return;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return;
    gsap.set(pill, { scale: 0, rotation: -12 });
    const xTo = gsap.quickTo(cursor, "x", { duration: 0.45, ease: "power3" });
    const yTo = gsap.quickTo(cursor, "y", { duration: 0.45, ease: "power3" });
    const onMove = (e: PointerEvent) => {
      xTo(e.clientX);
      yTo(e.clientY);
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  });

  const showCursor = (i: number, e: React.PointerEvent) => {
    if (e.pointerType !== "mouse") return;
    setCursorNum(i);
    gsap.set(cursorRef.current, { x: e.clientX, y: e.clientY });
    gsap.to(cursorPillRef.current, {
      scale: 1,
      rotation: 0,
      duration: 0.5,
      ease: "back.out(2)",
      overwrite: true,
    });
  };
  const hideCursor = () => {
    gsap.to(cursorPillRef.current, {
      scale: 0,
      rotation: -12,
      duration: 0.3,
      ease: "power3.in",
      overwrite: true,
    });
  };

  /* ── Viewer hook-up ────────────────────────────────────────────────── */
  const getSource = (i: number) => {
    const el = mediaRefs.current[i];
    if (!el) return null;
    // The viewer can browse to tiles that haven't scrolled into view yet:
    // finish their reveal so the photo has somewhere to land.
    if (!el.dataset.revealed) {
      el.dataset.revealed = "1";
      gsap.killTweensOf([el, el.firstElementChild, el.nextElementSibling]);
      gsap.set(el, { clipPath: "inset(0% 0% 0% 0%)" });
      gsap.set(el.firstElementChild, { scale: 1 });
      gsap.set(el.nextElementSibling, { opacity: 1, y: 0 });
    }
    return el;
  };
  const onActiveChange = (active: number | null) => {
    mediaRefs.current.forEach((el, i) => {
      if (el) el.style.visibility = i === active ? "hidden" : "";
    });
    if (active !== null) hideCursor();
  };

  return (
    <section
      ref={sectionRef}
      aria-labelledby="clouds-title"
      className="px-3 pb-[clamp(6rem,14vw,12rem)] pt-6 sm:px-6 sm:pt-8 md:px-8 md:pt-10 lg:px-10"
    >
      <div data-rule className="mt-8 h-px origin-left bg-black/35 sm:mt-10 md:mt-12" />

      <div className="grid gap-10 pt-6 sm:pt-8 md:grid-cols-[minmax(12rem,1fr)_minmax(0,3fr)] md:gap-8 lg:pt-10">
        {/* Side panel: sticks while the wall scrolls past (md and up) */}
        <aside className="md:sticky md:top-8 md:self-start" data-exit>
          <p className="inline-block overflow-hidden align-bottom">
            <span className="intro-rise inline-block text-[0.62rem] font-medium uppercase leading-none tracking-[-0.035em] text-[#979797] sm:text-xs md:text-sm">
              (01) — Sky log
            </span>
          </p>
          <h2
            id="clouds-title"
            className="mt-3 text-[clamp(2.6rem,5.4vw,5.75rem)] font-semibold uppercase leading-[0.85] tracking-[-0.06em]"
          >
            <span className="inline-block overflow-hidden px-[0.06em] -mx-[0.06em] pb-[0.04em] align-bottom">
              <span className="intro-rise inline-block">Clouds</span>
            </span>
          </h2>
          <p className="mt-4 max-w-88 overflow-hidden text-[clamp(0.82rem,1.15vw,1.05rem)] leading-[1.25] tracking-[-0.03em] text-black/80">
            <span className="intro-rise inline-block">{CAPTION}</span>
          </p>

          <div className="mt-8 md:mt-[clamp(2.5rem,8vh,6rem)]">
            <div className="flex items-end gap-2 leading-none">
              {/* Mask with a little side padding (pulled back by negative
                  margins): the tight tracking lets the last digit's ink
                  overhang its box, which used to get clipped on the right. */}
              <span
                aria-hidden
                className="-mx-[0.12em] inline-block h-[0.86em] overflow-hidden px-[0.12em] text-[clamp(3.25rem,6.5vw,6.5rem)] font-semibold leading-none tracking-[-0.07em] tabular-nums"
              >
                <span className="intro-rise block">
                  {/* Reel of 01–08; it slides so one number shows at a time. */}
                  <span ref={reelRef} className="block will-change-transform">
                    {CLOUD_PHOTOS.map((_, i) => (
                      <span key={i} className="block h-[0.86em]">
                        {pad2(i + 1)}
                      </span>
                    ))}
                  </span>
                </span>
              </span>
              <span className="mb-[0.35em] text-[clamp(0.9rem,1.5vw,1.4rem)] font-medium tracking-[-0.04em] text-[#979797]">
                / {pad2(CLOUD_PHOTOS.length)}
              </span>
              <span className="sr-only">{`${CLOUD_PHOTOS.length} photos`}</span>
            </div>
            <div className="mt-4 h-px w-full max-w-64 bg-black/15">
              <div ref={progressRef} className="h-full origin-left bg-black" style={{ transform: "scaleX(0)" }} />
            </div>
            <p className="mt-4 text-[0.62rem] font-medium uppercase leading-snug tracking-[-0.035em] text-[#979797] sm:text-xs">
              Pick a frame to open it
              <span className="hidden [@media(hover:hover)]:inline"> · ← → to browse</span>
            </p>
          </div>
        </aside>

        {/* The wall */}
        <div
          ref={wallRef}
          className="grid grid-cols-2 gap-x-3 gap-y-8 pb-[18%] sm:gap-x-4 sm:gap-y-10 lg:grid-cols-3 lg:gap-x-5 lg:gap-y-12 lg:pb-[9%]"
        >
          {CLOUD_PHOTOS.map((photo, i) => (
            <figure key={photo.src} data-exit className={OFFSETS[i]}>
              <div className="cloud-drift will-change-transform">
                <button
                  type="button"
                  aria-label={`Open photo ${i + 1}: ${photo.alt}`}
                  onClick={() => lightboxRef.current?.open(i)}
                  onPointerEnter={(e) => showCursor(i, e)}
                  onPointerLeave={hideCursor}
                  className="group block w-full text-left outline-none [@media(hover:hover)_and_(pointer:fine)]:cursor-none"
                >
                  <span
                    ref={(el) => {
                      mediaRefs.current[i] = el;
                    }}
                    className="cloud-media relative block aspect-3/4 overflow-hidden bg-neutral-200 ring-black ring-offset-4 group-focus-visible:ring-2"
                    style={{ clipPath: HIDDEN_CLIP }}
                  >
                    <span className="absolute inset-0 block">
                      <span className="absolute inset-0 block scale-[1.07] transition-transform duration-1100 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-100">
                        <Image
                          src={photo.src}
                          alt=""
                          fill
                          sizes={TILE_SIZES}
                          quality={92}
                          priority={i < 3}
                          className="object-cover grayscale transition-[filter] duration-1100 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:grayscale-0"
                        />
                      </span>
                    </span>
                    <span className="pointer-events-none absolute left-2 top-2 text-[0.62rem] font-medium uppercase tracking-[-0.035em] text-white mix-blend-difference sm:left-3 sm:top-3 sm:text-xs">
                      {pad2(i + 1)}
                    </span>
                  </span>
                  <span
                    className="cloud-cap mt-2 flex items-center justify-between text-[0.62rem] font-medium uppercase tracking-[-0.035em] sm:mt-3 sm:text-xs"
                    style={{ opacity: 0 }}
                  >
                    <span className="transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1.5">
                      Sky — {pad2(i + 1)}
                    </span>
                    <span
                      aria-hidden
                      className="h-2 w-2 bg-black transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-135"
                    />
                  </span>
                </button>
              </div>
            </figure>
          ))}
        </div>
      </div>

      {/* Cursor label */}
      <div
        ref={cursorRef}
        aria-hidden
        className="pointer-events-none fixed left-0 top-0 z-60 hidden [@media(hover:hover)_and_(pointer:fine)]:block"
      >
        <div
          ref={cursorPillRef}
          style={{ transform: "scale(0)" }}
          className="flex -translate-x-1/2 -translate-y-1/2 items-center gap-2 whitespace-nowrap bg-black px-3 py-2 text-[0.65rem] font-medium uppercase leading-none tracking-[-0.035em] text-white sm:text-xs"
        >
          <span className="h-1.5 w-1.5 rotate-45 bg-white" />
          View {pad2(cursorNum + 1)}
        </div>
      </div>

      <CloudLightbox
        ref={lightboxRef}
        lenisRef={lenisRef}
        getSource={getSource}
        onActiveChange={onActiveChange}
      />
    </section>
  );
}
