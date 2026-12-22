"use client";

import { useEffect, useRef, useState, type RefObject } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { useSmoothScroll } from "@/lib/useSmoothScroll";
import TopRightNav from "../about/TopRightNav";
import PixelShaderOverlay from "../components/PixelShaderOverlay";
import CloudsSection from "./CloudsSection";
import GalleryFooter from "./GalleryFooter";
import FooterWipe, { playFooterWipe } from "../components/FooterWipe";
import { finishHistoryExit, useHistoryExit } from "@/lib/useHistoryExit";
import {
  COVERED_INTRO,
  CURTAIN_BELOW,
  CURTAIN_FULL,
  retractCurtain,
  riseCurtain,
  setIntroSource,
  takeIntroSource,
  footerInView,
} from "@/lib/pageTransition";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const NAV_ITEMS = [
  { label: "HOME", href: "/", active: false },
  { label: "FRANCIS OLIVER", href: "/about", active: false },
  { label: ".GALLERY", href: "/gallery", active: true },
  { label: "RESUME", href: "/resume", active: false },
  { label: "PROJECTS", href: "/projects", active: false },
] as const;

const TITLE = ".GALLERY";
/* Letters start below their masks in the server HTML too, so a hard reload
   never flashes the title before the intro runs. */
const CHAR_HIDDEN = { transform: "translateY(115%)" } as const;

export default function GalleryPageClient() {
  const router = useRouter();
  const rootRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const navWrapRef = useRef<HTMLDivElement>(null);
  const curtainRef = useRef<HTMLDivElement>(null);
  const wipeRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const lenisRef = useSmoothScroll();
  const exitTlRef = useRef<gsap.core.Timeline | null>(null);
  const exitingRef = useRef(false);
  const introTlRef = useRef<gsap.core.Timeline | null>(null);

  // Arriving from Home or About under their black curtain. Read in the
  // browser only (null on the server): use it in effects, never in markup.
  const [fromCover] = useState(() => takeIntroSource("gallery-intro-source") === "covered");
  const [wallReady, setWallReady] = useState(false);
  const [introDone, setIntroDone] = useState(false);
  const [exiting, setExiting] = useState(false);

  /* ── Intro ─────────────────────────────────────────────────────────── */
  useGSAP(
    () => {
      const root = rootRef.current!;
      const chars = root.querySelectorAll<HTMLElement>(".gal-char");
      const navInners = navWrapRef.current?.querySelectorAll<HTMLElement>(".nav-mask-inner") ?? [];
      const marker = navWrapRef.current?.querySelector<HTMLElement>(".nav-marker");
      const rule = root.querySelector<HTMLElement>("[data-rule]");
      const rises = root.querySelectorAll<HTMLElement>(".intro-rise");

      gsap.set(navInners, { yPercent: 120 });
      if (marker) gsap.set(marker, { opacity: 0 });
      if (rule) gsap.set(rule, { scaleX: 0 });
      gsap.set(rises, { yPercent: 120 });
      gsap.set(gridRef.current, { opacity: 0 });

      const tl = gsap.timeline({
        onComplete: () => {
          gsap.set([...navInners, ...rises], { clearProps: "transform" });
          setIntroDone(true);
        },
      });
      introTlRef.current = tl;

      let t = 0;
      if (fromCover && curtainRef.current) {
        // The previous page left the screen black: lift that curtain off.
        gsap.set(curtainRef.current, { clipPath: CURTAIN_FULL });
        retractCurtain(tl, curtainRef.current, 0.1);
        t = 0.45;
      }

      tl.fromTo(
        chars,
        { y: 0, yPercent: 115, skewX: 12 },
        { yPercent: 0, skewX: 0, duration: 0.95, stagger: 0.05, ease: "expo.out" },
        t,
      )
        .to(gridRef.current, { opacity: 1, duration: 1.4, ease: "power1.inOut" }, t)
        .to(navInners, { yPercent: 0, duration: 0.62, stagger: 0.055, ease: "expo.out" }, t + 0.3);
      if (marker) tl.to(marker, { opacity: 1, duration: 0.4, ease: "power2.out" }, t + 0.3);
      if (rule) tl.to(rule, { scaleX: 1, duration: 1.2, ease: "expo.inOut" }, t + 0.15);
      tl.to(rises, { yPercent: 0, duration: 0.8, stagger: 0.05, ease: "expo.out" }, t + 0.4).call(
        () => setWallReady(true),
        undefined,
        t + 0.45,
      );
    },
    { scope: rootRef, dependencies: [fromCover] },
  );

  useEffect(() => () => {
    exitTlRef.current?.kill();
  }, []);

  /*
   * Gallery → Home / About / Projects. Visible content drops out, then the
   * black curtain rises. Home and Projects start covered and lift it
   * themselves; for About the curtain
   * lifts here first, because About plays its own bar-fill intro on white.
   */
  const runExit = (
    href: "/" | "/about" | "/projects" | "/resume",
    from: "header" | "footer" = "header",
    viaHistory = false,
  ) => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    const go = () => (viaHistory ? finishHistoryExit() : router.push(href));
    // An unfinished intro would clear the nav's transforms mid-exit.
    introTlRef.current?.kill();
    setExiting(true); // hands the title back from the shader to the DOM
    router.prefetch(href);
    lenisRef.current?.stop();
    if (href === "/") setIntroSource("home-intro-source", "gallery");
    else if (href === "/about") setIntroSource("about-intro-source", "landing");
    else setIntroSource(COVERED_INTRO[href], "covered");

    const root = rootRef.current;
    const curtain = curtainRef.current;
    if (!root || !curtain) {
      go();
      return;
    }

    const inView = (el: Element) => {
      const r = el.getBoundingClientRect();
      return r.bottom > 0 && r.top < window.innerHeight;
    };
    const chars = Array.from(root.querySelectorAll<HTMLElement>(".gal-char")).filter(inView);
    const navInners = Array.from(
      navWrapRef.current?.querySelectorAll<HTMLElement>(".nav-mask-inner") ?? [],
    ).filter(inView);
    const marker = navWrapRef.current?.querySelector<HTMLElement>(".nav-marker");
    const blocks = Array.from(root.querySelectorAll<HTMLElement>("[data-exit]")).filter(inView);

    const tl = gsap.timeline({
      defaults: { overwrite: "auto" },
      onComplete: go,
    });
    exitTlRef.current = tl;

    if (navInners.length) {
      tl.to(navInners, { yPercent: 130, skewX: 8, duration: 0.55, stagger: 0.04, ease: "power3.in" }, 0);
    }
    if (marker) tl.to(marker, { opacity: 0, duration: 0.3, ease: "power2.in" }, 0);
    if (chars.length) {
      tl.to(chars, { yPercent: 130, skewX: 9, duration: 0.55, stagger: 0.03, ease: "power3.in" }, 0.02);
    }
    if (blocks.length) {
      tl.to(blocks, { y: 70, autoAlpha: 0, duration: 0.6, stagger: 0.04, ease: "power2.inOut" }, 0.06);
    }
    tl.to(gridRef.current, { opacity: 0, duration: 0.5, ease: "power2.in" }, 0.05);
    const rule = root.querySelector<HTMLElement>("[data-rule]");
    if (rule && inView(rule)) {
      tl.to(rule, { scaleX: 0, transformOrigin: "right center", duration: 0.7, ease: "power3.inOut" }, 0.05);
    }
    if (from === "footer" && wipeRef.current) {
      // The footer is black, so a black curtain would be invisible there:
      // a white panel names the destination first.
      playFooterWipe(tl, wipeRef.current, href, href === "/about" ? null : curtain, 0.18, "/gallery");
      if (href === "/about") tl.set(root.querySelector("[data-content]"), { autoAlpha: 0 });
      return;
    }
    riseCurtain(tl, curtain, 0.62);
    if (href === "/about") {
      // Nothing of the Gallery should be left under the lifting curtain.
      tl.set(root.querySelector("[data-content]"), { autoAlpha: 0 });
      retractCurtain(tl, curtain, "+=0.06");
    }
  };

  useHistoryExit((path) => {
    if (path !== "/" && path !== "/about" && path !== "/projects" && path !== "/resume") return false;
    if (exitingRef.current) return false;
    runExit(path, footerInView(rootRef.current) ? "footer" : "header", true);
    return true;
  });

  const handleNavClick = (item: { href: string }, event: React.MouseEvent<HTMLAnchorElement>) => {
    const href = item.href;
    if (href !== "/" && href !== "/about" && href !== "/projects" && href !== "/resume") return; // others navigate normally
    event.preventDefault();
    runExit(href);
  };

  return (
    <div
      ref={rootRef}
      className={`relative isolate min-h-svh bg-white text-black ${exiting ? "pointer-events-none" : ""}`}
    >
      <div
        ref={curtainRef}
        aria-hidden
        className="pointer-events-none fixed inset-0 z-120 bg-black will-change-[clip-path]"
        // Always the same in the server HTML and the first client render
        // (the session flag only exists in the browser, so rendering from it
        // caused a hydration mismatch). The intro sets it to fully black
        // before the first paint when arriving covered.
        style={{ clipPath: CURTAIN_BELOW }}
      />
      <FooterWipe ref={wipeRef} />

      <div data-content>
        {/* Faint pixel grid behind the header (same grid as About), fading out downward */}
        <div
          ref={gridRef}
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[75svh] [--cell:clamp(18px,calc(100vw/52),32px)]"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(0,0,0,0.09) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.09) 1px, transparent 1px)",
            backgroundSize: "var(--cell) var(--cell)",
            maskImage: "linear-gradient(to bottom, black 0%, black 25%, transparent 100%)",
            WebkitMaskImage: "linear-gradient(to bottom, black 0%, black 25%, transparent 100%)",
          }}
        />

        <header className="relative px-3 pt-3 sm:px-6 sm:pt-5 md:px-8 md:pt-6 lg:px-10">
          <h1
            ref={titleRef}
            aria-label="Gallery"
            className="cursor-default select-none whitespace-nowrap text-[clamp(2.5rem,12.5vw,9rem)] font-semibold uppercase tracking-[-0.06em]"
            style={{ lineHeight: 0.82 }}
          >
            {TITLE.split("").map((ch, i) => (
              <span
                key={i}
                aria-hidden
                className="inline-block overflow-hidden"
                style={{
                  verticalAlign: "bottom",
                  padding: "0.06em 0.09em 0.04em",
                  margin: "-0.06em -0.09em -0.04em",
                }}
              >
                <span className="gal-char inline-block" style={CHAR_HIDDEN}>
                  {ch}
                </span>
              </span>
            ))}
          </h1>
          {introDone && (
            <PixelShaderOverlay
              targetRef={titleRef as RefObject<HTMLElement>}
              charSelector=".gal-char"
              enabled={!exiting}
              stretch
              inFlow
            />
          )}

          <div ref={navWrapRef}>
            <TopRightNav
              items={NAV_ITEMS}
              onItemClick={handleNavClick}
              className="absolute right-4 top-4 z-10 sm:right-6 sm:top-6"
            />
          </div>
        </header>

        <CloudsSection ready={wallReady} lenisRef={lenisRef} />
        <GalleryFooter lenisRef={lenisRef} onNavigate={(href) => runExit(href, "footer")} />
      </div>
    </div>
  );
}
