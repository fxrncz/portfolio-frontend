"use client";

import Link from "next/link";
import { useRef, type RefObject } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import type Lenis from "lenis";

gsap.registerPlugin(useGSAP);

const PHRASES = ["Look up", "Keep looking up"] as const;

type Props = {
  lenisRef: RefObject<Lenis | null>;
  onNavigate: (href: "/" | "/about" | "/projects" | "/resume") => void;
};

/**
 * Black closing band (echoing the black sections on Home and About) with a
 * giant marquee. It drifts on its own, speeds up with scroll velocity, flips
 * direction with the scroll direction and leans into fast scrolls.
 */
export default function GalleryFooter({ lenisRef, onNavigate }: Props) {
  const footerRef = useRef<HTMLElement>(null);
  const trackRef = useRef<HTMLDivElement>(null);

  useGSAP(
    () => {
      const footer = footerRef.current;
      const track = trackRef.current;
      if (!footer || !track) return;
      if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;

      // The track holds two identical halves, so shifting by -50% loops seamlessly.
      const wrap = gsap.utils.wrap(-50, 0);
      const setX = gsap.quickSetter(track, "xPercent");
      const skewTo = gsap.quickTo(track, "skewX", { duration: 0.5, ease: "power3" });
      const squares = gsap.utils.toArray<HTMLElement>(".mq-square", track);
      const setSpin = squares.length ? gsap.quickSetter(squares, "rotation", "deg") : null;
      let x = 0;
      let dir = -1;
      let visible = false;

      const tick = (_time: number, deltaMs: number) => {
        if (!visible) return;
        const v = lenisRef.current?.velocity ?? 0;
        if (v > 0.4) dir = -1;
        else if (v < -0.4) dir = 1;
        const speed = 1.4 + Math.min(Math.abs(v) * 0.14, 9); // % of the track per second
        x = wrap(x + dir * speed * (deltaMs / 1000));
        setX(x);
        setSpin?.(x * 36);
        skewTo(gsap.utils.clamp(-9, 9, v * -0.35));
      };
      gsap.ticker.add(tick);

      // Only run while the footer is on screen.
      const io = new IntersectionObserver(([entry]) => {
        visible = entry.isIntersecting;
      });
      io.observe(footer);

      return () => {
        gsap.ticker.remove(tick);
        io.disconnect();
      };
    },
    { scope: footerRef },
  );

  const link =
    "-my-[0.15em] inline-block overflow-hidden py-[0.15em] align-bottom text-white/60 transition-colors duration-300 hover:text-white focus-visible:text-white focus-visible:outline-none";

  return (
    <footer ref={footerRef} className="relative overflow-hidden bg-black text-white">
      <div className="py-[clamp(2.5rem,7vw,6rem)]" data-exit>
        <div ref={trackRef} aria-hidden className="flex w-max will-change-transform">
          {[0, 1].map((half) => (
            <div key={half} className="flex shrink-0 items-center">
              {[0, 1].map((rep) =>
                PHRASES.map((phrase) => (
                  <span
                    key={`${rep}-${phrase}`}
                    className="flex items-center whitespace-nowrap text-[clamp(3.75rem,14vw,13rem)] font-semibold uppercase leading-[0.82] tracking-[-0.06em]"
                  >
                    {phrase}
                    <span className="mq-square mx-[0.32em] inline-block h-[0.2em] w-[0.2em] bg-white" />
                  </span>
                )),
              )}
            </div>
          ))}
        </div>
        <p className="sr-only">Keep looking up.</p>
      </div>

      <div
        data-exit
        className="flex items-end justify-between gap-6 border-t border-white/20 px-3 py-5 text-[0.62rem] font-medium uppercase leading-none tracking-[-0.035em] sm:px-6 sm:py-6 sm:text-xs md:px-8 md:text-sm lg:px-10"
      >
        <nav aria-label="Footer" className="flex gap-4 sm:gap-6">
          <Link
            href="/"
            className={link}
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/");
            }}
          >
            Home
          </Link>
          <Link
            href="/about"
            className={link}
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/about");
            }}
          >
            Francis Oliver
          </Link>
          <Link
            href="/projects"
            className={link}
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/projects");
            }}
          >
            Projects
          </Link>
          <Link
            href="/resume"
            className={link}
            onClick={(e) => {
              e.preventDefault();
              onNavigate("/resume");
            }}
          >
            Resume
          </Link>
        </nav>
        <button
          type="button"
          className={`${link} group uppercase`}
          onClick={() =>
            lenisRef.current?.scrollTo(0, {
              duration: 1.6,
              easing: (t) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2),
            })
          }
        >
          Back to top{" "}
          <span className="inline-block transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-1">
            ↑
          </span>
        </button>
      </div>
    </footer>
  );
}
