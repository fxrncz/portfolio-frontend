"use client";

import { useEffect, useRef } from "react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import "lenis/dist/lenis.css";

gsap.registerPlugin(ScrollTrigger);

/**
 * Page-level smooth scroll for the scrolling pages (Gallery, Projects).
 * Lenis runs on GSAP's ticker so ScrollTrigger stays in sync, and
 * `lenis/dist/lenis.css` makes `lenis.stop()` lock scrolling (used by
 * overlays). `gallery-scroll` hides the native scrollbar (globals.css).
 */
export function useSmoothScroll() {
  const lenisRef = useRef<Lenis | null>(null);

  useEffect(() => {
    const html = document.documentElement;
    html.classList.add("gallery-scroll");
    document.body.classList.add("gallery-scroll");

    const lenis = new Lenis({
      duration: 1.05,
      easing: (t: number) => 1 - Math.pow(1 - t, 2.2),
      smoothWheel: true,
      gestureOrientation: "vertical",
      wheelMultiplier: 0.8,
      touchMultiplier: 0.95,
      autoRaf: false,
    });
    lenisRef.current = lenis;
    lenis.on("scroll", ScrollTrigger.update);
    const tick = (time: number) => lenis.raf(time * 1000);
    gsap.ticker.add(tick);
    gsap.ticker.lagSmoothing(0);
    // Images and fonts settle the page height after mount.
    const refresh = window.setTimeout(() => ScrollTrigger.refresh(), 400);

    return () => {
      window.clearTimeout(refresh);
      gsap.ticker.remove(tick);
      gsap.ticker.lagSmoothing(500, 33);
      lenis.destroy();
      lenisRef.current = null;
      html.classList.remove("gallery-scroll");
      document.body.classList.remove("gallery-scroll");
    };
  }, []);

  return lenisRef;
}
