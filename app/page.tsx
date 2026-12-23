"use client";

import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import CaseStudy, { type CaseStudyHandle } from "./projects/CaseStudy";
import HoverPreview, { type PreviewHandle } from "./projects/HoverPreview";
import Logo from "./components/Logo";
import { ALL_PROJECTS, pad2 } from "./projects/projects";
import { finishHistoryExit, useHistoryExit } from "@/lib/useHistoryExit";
import { scrambleText } from "@/lib/scramble";
import {
  COVERED_INTRO,
  retractCurtain,
  riseCurtain,
  setIntroSource,
  takeIntroSource,
} from "@/lib/pageTransition";

gsap.registerPlugin(useGSAP);

/* Francis's own time, whoever is visiting: Philippine Time (UTC+8). */
const PH_TIME = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Asia/Manila",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: false,
});

/**
 * Ticking clock in its own component so the per-second state update re-renders
 * only this text node, not the whole landing tree (which GSAP is animating).
 */
function Clock() {
  const [now, setNow] = useState<Date | null>(null);
  useEffect(() => {
    // Render only after mount to avoid SSR/CSR hydration mismatches.
    const initialId = window.setTimeout(() => setNow(new Date()), 0);
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => {
      window.clearTimeout(initialId);
      window.clearInterval(id);
    };
  }, []);
  return (
    <span className="tabular-nums">
      {now ? PH_TIME.format(now) : "--:--:--"} <span className="text-black/40">PHT</span>
    </span>
  );
}

const SPLIT_TEXT = "FRANCIS OLIVER";
const HERO_TITLE = "Full-Stack";
const HERO_PARA =
  "I design and build across web and mobile. Right now that's iOS apps in React Native on Firebase and Google Cloud, alongside Next.js frontends and Spring Boot APIs. Interfaces that feel smooth, backends that hold up.";
const HERO_PARA_WORDS = HERO_PARA.split(" ");

/** "DEVELOPER —" as letter spans (\u00A0 keeps the dash on the line). */
const DEV_CHARS = [..."Developer\u00A0\u2014"];
const CURRENT = ALL_PROJECTS.find((p) => p.current);
const HINT = "Hover a project";

/*
 * The loader's black screen retracts up to the hero's seam and becomes the
 * hero's black band. `--r` goes 0 (full screen) → 1 (only the band); CSS
 * keeps the geometry right if the window is resized mid-intro.
 */
const SEAM_CLIP = "inset(0px 0px calc(var(--r) * (100% - 45svh)) 0px)";
/* "DEVELOPER —" size: fills the width, but leaves room for the work index
   and the nav under it on short screens. */
const DEV_SIZE = "min(16rem, calc((100vw - 3rem) / 6), calc(55svh - 12rem))";

/** Masked label line: padded so brackets and descenders are never clipped. */
const MASK = "-my-[0.2em] inline-block overflow-hidden py-[0.2em] align-bottom";
const LABEL = "text-[0.62rem] font-medium uppercase leading-none tracking-[-0.035em] sm:text-xs md:text-sm";
const PAD = "px-4 sm:px-6 md:px-8 xl:px-10";

type ExitHref = "/about" | "/gallery" | "/projects" | "/resume";

export default function Home() {
  const router = useRouter();
  const [showLanding, setShowLanding] = useState(false);
  const [shaderEnabled, setShaderEnabled] = useState(false);
  const [isTransitioningOut, setIsTransitioningOut] = useState(false);
  const [preview, setPreview] = useState<string | null>(null);
  const [caseOpen, setCaseOpen] = useState(false);
  /* Arriving from another page's "Home" link: its curtain already covers
     the screen in black, so skip the name loader and continue from there. */
  const [fromAbout] = useState<boolean>(() => {
    const source = takeIntroSource("home-intro-source");
    return source === "about" || source === "gallery" || source === "projects" || source === "resume";
  });

  const rootRef = useRef<HTMLDivElement>(null);

  // ── Overlay
  const overlayRef = useRef<HTMLDivElement>(null);
  const blackRef = useRef<HTMLDivElement>(null);
  const loaderRef = useRef<HTMLDivElement>(null);
  const routeCurtainRef = useRef<HTMLDivElement>(null);
  const routeTimelineRef = useRef<gsap.core.Timeline | null>(null);
  const introTlRef = useRef<gsap.core.Timeline | null>(null);
  const exitingRef = useRef(false);

  // ── Landing
  const heroRef = useRef<HTMLElement>(null);
  const heroTitleRef = useRef<HTMLHeadingElement>(null);
  const heroParagraphRef = useRef<HTMLParagraphElement>(null);
  const developerH2Ref = useRef<HTMLHeadingElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const bottomLeftRef = useRef<HTMLDivElement>(null);
  const bottomRightRef = useRef<HTMLDivElement>(null);
  const indexRef = useRef<HTMLDivElement>(null);
  const captionRef = useRef<HTMLSpanElement>(null);
  const lineRef = useRef<HTMLSpanElement>(null);
  const previewRef = useRef<PreviewHandle>(null);
  /** Last input was the keyboard (Tab/arrows), not a pointer. */
  const keyboardRef = useRef(false);
  const caseTlRef = useRef<gsap.core.Timeline | null>(null);
  const lastCaseRef = useRef<string | null>(null);
  const caseRef = useRef<CaseStudyHandle>(null);
  const caseOpenRef = useRef(false);
  const itemRefs = useRef<Record<string, HTMLAnchorElement | null>>({});
  const captionTweenRef = useRef<gsap.core.Tween | null>(null);

  /** The index caption decodes into the new text. */
  const setCaption = (text: string) => {
    const el = captionRef.current;
    if (!el) return;
    captionTweenRef.current?.kill();
    el.dataset.text = text;
    el.textContent = text;
    captionTweenRef.current = scrambleText(el, 0.55);
  };

  /*
   * Intro timeline. useGSAP runs before paint and reverts every tween/set on
   * unmount (and between React Strict Mode's double-mount in dev), so two
   * timelines can never fight over the same elements.
   */
  useGSAP(
    () => {
      const black = blackRef.current;
      const loader = loaderRef.current;
      const overlay = overlayRef.current;
      const root = rootRef.current;
      if (!black || !loader || !overlay || !root) return;
      const q = (s: string, scope: ParentNode = root) => Array.from(scope.querySelectorAll<HTMLElement>(s));
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

      // ── Landing initial states (hidden under the z-100 overlay)
      const hero = heroRef.current;
      const nav = navRef.current;
      const titleChars = q(".hero-title-char");
      const paraWords = q(".hero-para-word");
      const devChars = q(".dev-line");
      const topRises = q(".top-rise");
      const idxRises = q(".idx-rise");
      const lines = q("[data-line]");

      gsap.set(black, { "--r": 0 });
      if (hero) gsap.set(hero, { clipPath: "inset(0% 0% 0% 0%)" });
      if (nav) gsap.set(nav, { y: 90, opacity: 0, rotation: -1.5, skewX: 3, transformOrigin: "center bottom" });
      gsap.set([bottomLeftRef.current, bottomRightRef.current], { opacity: 0 });
      gsap.set([...titleChars, ...paraWords], { yPercent: 120 });
      gsap.set([...topRises, ...idxRises], { yPercent: 140 });
      gsap.set(lines, { scaleX: 0 });
      gsap.set(devChars, { yPercent: -120 }); // "Developer —" drops from the seam

      const tl = gsap.timeline();
      introTlRef.current = tl;

      let seam: number;
      if (fromAbout) {
        // The previous page's curtain is already down: it lifts only as far
        // as the seam, and stays on as the hero's black band.
        gsap.set(loader, { autoAlpha: 0 });
        tl.call(() => setShowLanding(true), undefined, 0);
        tl.to(black, { "--r": 1, duration: 0.95, ease: "expo.inOut" }, 0.1);
        seam = 0.75;
      } else {
        // ── Loader: name rises letter by letter while a counter runs to 100.
        const chars = q(".load-char", loader);
        const bits = q(".load-rise", loader);
        const line = loader.querySelector<HTMLElement>("[data-load-line]");
        const count = loader.querySelector<HTMLElement>("[data-load-count]");
        gsap.set(chars, { yPercent: 115 });
        gsap.set(bits, { yPercent: 140 });
        if (line) gsap.set(line, { scaleX: 0 });
        // Everything is in its start pose: now the loader may show (the server
        // renders it hidden, see its style below).
        gsap.set(loader, { visibility: "visible" });
        tl.fromTo(q("[data-load-track]", loader), { opacity: 0 }, { opacity: 1, duration: 0.4, ease: "power1.out" }, 0);

        const runFor = reduce ? 0.5 : 1.7;
        tl.to(bits, { yPercent: 0, duration: 0.8, stagger: 0.06, ease: "expo.out" }, 0.1)
          .fromTo(
            chars,
            { yPercent: 115, skewX: 14 },
            { yPercent: 0, skewX: 0, duration: 1, stagger: 0.04, ease: "expo.out" },
            0.2,
          );
        const n = { v: 0 };
        tl.to(
          n,
          {
            v: 100,
            duration: runFor,
            ease: "power2.inOut",
            onUpdate: () => {
              if (count) count.textContent = String(Math.round(n.v)).padStart(3, "0");
            },
          },
          0.25,
        );
        if (line) tl.to(line, { scaleX: 1, duration: runFor, ease: "power2.inOut" }, 0.25);

        // ── Hand-off: the name leaves upward, then the black lifts to the
        // seam and stays as the hero band.
        const out = 0.3 + runFor;
        tl.to(chars, { yPercent: -115, skewX: -10, duration: 0.6, stagger: 0.025, ease: "power3.in" }, out)
          .to(bits, { yPercent: -140, duration: 0.5, stagger: 0.04, ease: "power3.in" }, out)
          .call(() => setShowLanding(true), undefined, out + 0.2)
          .to(black, { "--r": 1, duration: 1.15, ease: "expo.inOut" }, out + 0.28);
        if (line) {
          tl.to(line, { scaleX: 0, transformOrigin: "right center", duration: 0.6, ease: "power3.inOut" }, out);
        }
        seam = out + 0.98;
      }

      // "Developer —" drops out of the seam as it passes.
      tl.fromTo(
        devChars,
        { yPercent: -120, skewX: -8 },
        { yPercent: 0, skewX: 0, duration: 0.9, stagger: 0.1, ease: "expo.out" },
        seam - 0.25,
      );
      // The black is now the hero itself: drop the overlay and bring in the
      // hero's text.
      tl.set(overlay, { display: "none", pointerEvents: "none" }, seam + 0.42);
      const heroAt = seam + 0.38;
      tl.fromTo(
        titleChars,
        { yPercent: 115, skewX: -12, rotation: -2 },
        {
          yPercent: 0,
          skewX: 0,
          rotation: 0,
          duration: 0.75,
          stagger: { each: 0.055, ease: "power2.in" },
          ease: "expo.out",
        },
        heroAt,
      )
        .to(topRises, { yPercent: 0, duration: 0.8, stagger: 0.06, ease: "expo.out" }, heroAt + 0.1)
        .fromTo(
          paraWords,
          { yPercent: 120, skewX: 6 },
          { yPercent: 0, skewX: 0, duration: 0.5, stagger: 0.012, ease: "expo.out" },
          heroAt + 0.2,
        );
      if (nav) {
        tl.to(nav, { y: 0, opacity: 1, rotation: 0, skewX: 0, duration: 1.1, ease: "expo.out" }, seam);
      }
      tl.to(lines, { scaleX: 1, duration: 1.1, ease: "expo.inOut" }, seam + 0.05)
        .to(idxRises, { yPercent: 0, duration: 0.8, stagger: 0.045, ease: "expo.out" }, seam + 0.2)
        .to(
          [bottomLeftRef.current, bottomRightRef.current],
          { opacity: 1, duration: 0.4, ease: "power1.out" },
          seam + 0.5,
        );

      // Only enable hover effects once the landing content is visible.
      tl.call(() => {
        gsap.set([...titleChars, ...paraWords, ...topRises, ...idxRises], { clearProps: "transform" });
        setShaderEnabled(true);
      });
    },
    { scope: rootRef, dependencies: [fromAbout] },
  );

  // The exit timeline is created on click, outside useGSAP, so kill it on unmount.
  useEffect(
    () => () => {
      routeTimelineRef.current?.kill();
    },
    [],
  );

  /** Home has nothing to scroll: no page scroll, no rubber-band stretch. */
  useEffect(() => {
    const els = [document.documentElement, document.body];
    const prev = els.map((el) => [el.style.overflow, el.style.overscrollBehavior]);
    els.forEach((el) => {
      el.style.overflow = "hidden";
      el.style.overscrollBehavior = "none";
    });
    return () =>
      els.forEach((el, i) => {
        el.style.overflow = prev[i][0];
        el.style.overscrollBehavior = prev[i][1];
      });
  }, []);

  /*
   * Work preview: the project's cover trails the cursor, as on /projects.
   * Keyboard focus shows it beside the focused item.
   */
  const showPreview = (slug: string | null, x?: number, y?: number) => {
    if (exitingRef.current || caseOpenRef.current) return;
    setPreview(slug);
    const p = slug ? ALL_PROJECTS.find((q) => q.slug === slug) : null;
    setCaption(p ? `${p.kind} — ${p.year}` : HINT);
    if (!p) {
      previewRef.current?.hide();
      return;
    }
    if (x === undefined || y === undefined) {
      const box = itemRefs.current[p.slug]?.getBoundingClientRect();
      if (!box) return;
      x = box.left + box.width / 2;
      y = box.top - window.innerHeight * 0.2;
    }
    previewRef.current?.show(p.slug, x, y);
  };

  /*
   * A project opens over the landing. Everything on the landing first drops
   * behind its masks, then the black band pours down the screen. Closing
   * reverses it: the band draws back up, then the landing rises back in.
   */
  const landingOut = (tl: gsap.core.Timeline) => {
    const root = rootRef.current;
    if (!root) return;
    const q = (sel: string) => Array.from(root.querySelectorAll<HTMLElement>(sel));
    tl.to(q(".hero-title-char"), { yPercent: 130, skewX: 9, duration: 0.5, stagger: { amount: 0.18 }, ease: "power3.in" }, 0)
      .to(q(".hero-para-word"), { yPercent: 130, skewX: 6, duration: 0.4, stagger: { amount: 0.16 }, ease: "power2.in" }, 0)
      .to(q(".top-rise"), { yPercent: 140, duration: 0.45, stagger: 0.04, ease: "power3.in" }, 0)
      .to(q(".dev-line"), { yPercent: 115, skewX: 6, duration: 0.5, ease: "power3.in" }, 0.04)
      .to(q(".idx-rise"), { yPercent: 140, duration: 0.45, stagger: { amount: 0.14 }, ease: "power3.in" }, 0.02)
      .to(q("[data-line]"), { scaleX: 0, transformOrigin: "right center", duration: 0.5, ease: "power3.inOut" }, 0)
      .to(navRef.current, { y: 140, opacity: 0, duration: 0.6, ease: "expo.inOut" }, 0)
      .to([bottomLeftRef.current, bottomRightRef.current], { y: 40, opacity: 0, duration: 0.45, ease: "power2.in" }, 0);
  };
  const landingIn = (tl: gsap.core.Timeline) => {
    const root = rootRef.current;
    if (!root) return;
    const q = (sel: string) => Array.from(root.querySelectorAll<HTMLElement>(sel));
    tl.fromTo(
      q(".hero-title-char"),
      { yPercent: 115, skewX: -12 },
      { yPercent: 0, skewX: 0, duration: 0.8, stagger: { each: 0.05, ease: "power2.in" }, ease: "expo.out" },
      0.05,
    )
      // The big word comes back letter by letter from below its mask.
      .set(q(".dev-line"), { yPercent: 0, skewX: 0 }, 0)
      .fromTo(
        Array.from(lineRef.current?.querySelectorAll<HTMLElement>(".dev-char") ?? []),
        { yPercent: 112 },
        { yPercent: 0, duration: 0.9, stagger: 0.03, ease: "expo.out" },
        0.18,
      )
      .to(q(".top-rise"), { yPercent: 0, duration: 0.8, stagger: 0.06, ease: "expo.out" }, 0.15)
      .fromTo(
        q(".hero-para-word"),
        { yPercent: 120, skewX: 6 },
        { yPercent: 0, skewX: 0, duration: 0.5, stagger: 0.012, ease: "expo.out" },
        0.2,
      )
      .to(q("[data-line]"), { scaleX: 1, transformOrigin: "left center", duration: 1, ease: "expo.inOut" }, 0.1)
      .to(q(".idx-rise"), { yPercent: 0, duration: 0.8, stagger: 0.04, ease: "expo.out" }, 0.2)
      .to(navRef.current, { y: 0, opacity: 1, duration: 1, ease: "expo.out" }, 0.1)
      .to([bottomLeftRef.current, bottomRightRef.current], { y: 0, opacity: 1, duration: 0.6, ease: "power2.out" }, 0.3);
  };

  const openCase = (slug: string, fromHistory = false) => {
    if (exitingRef.current || caseOpenRef.current) return;
    setCaption(HINT);
    setPreview(null);
    previewRef.current?.hide();
    caseOpenRef.current = true;
    lastCaseRef.current = slug;
    setCaseOpen(true);
    caseTlRef.current?.kill();
    const tl = gsap.timeline({ defaults: { overwrite: "auto" } });
    caseTlRef.current = tl;
    landingOut(tl);
    tl.call(() => caseRef.current?.open(slug, heroRef.current, "pour", fromHistory), undefined, 0.42);
  };
  const onCaseOpenChange = (open: boolean) => {
    if (open) return;
    // The band is back in place: bring the landing back.
    caseTlRef.current?.kill();
    const tl = gsap.timeline({
      defaults: { overwrite: "auto" },
      onComplete: () => {
        caseOpenRef.current = false;
        setCaseOpen(false);
        const slug = lastCaseRef.current;
        requestAnimationFrame(() => (slug ? itemRefs.current[slug]?.focus({ preventScroll: true }) : null));
      },
    });
    caseTlRef.current = tl;
    landingIn(tl);
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Tab" || e.key.startsWith("Arrow")) keyboardRef.current = true;
    };
    const onPointer = () => {
      keyboardRef.current = false;
    };
    window.addEventListener("keydown", onKey, true);
    window.addEventListener("pointerdown", onPointer, true);
    return () => {
      window.removeEventListener("keydown", onKey, true);
      window.removeEventListener("pointerdown", onPointer, true);
    };
  }, []);

  /* Deep link: /#pindot opens that case study after the intro. */
  useEffect(() => {
    if (!shaderEnabled || caseOpenRef.current) return;
    const hash = window.location.hash.slice(1);
    if (!ALL_PROJECTS.some((p) => p.slug === hash)) return;
    // open() uses flushSync, which React refuses inside an effect: run it next frame.
    const id = requestAnimationFrame(() => openCase(hash));
    return () => cancelAnimationFrame(id);
    // openCase only reads refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shaderEnabled]);

  const handleExit = (event: React.MouseEvent<HTMLAnchorElement>, href: ExitHref, hash = "") => {
    event.preventDefault();
    startExit(href, false, hash);
  };

  /*
   * Landing → About / Gallery / Projects / Resume. All play the same exit;
   * the curtain then retracts for About (which plays its own intro on white)
   * or stays down for the others (they start covered and retract it).
   * `viaHistory`: Back/Forward already changed the URL; hand back to Next at
   * the end. `hash` opens a case study on the Projects page.
   */
  const startExit = (href: ExitHref, viaHistory = false, hash = "") => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    previewRef.current?.hide();
    const go = () => (viaHistory ? finishHistoryExit() : router.push(href + hash));

    const nav = navRef.current;
    const hero = heroRef.current;
    const curtain = routeCurtainRef.current;
    const root = rootRef.current;
    if (!nav || !curtain || !hero || !root) {
      go();
      return;
    }

    // Stop the intro where it is, or its later steps would replay over the exit.
    introTlRef.current?.kill();
    caseTlRef.current?.kill();
    const overlay = overlayRef.current;
    const overlayVisible = !!overlay && getComputedStyle(overlay).display !== "none";

    setIsTransitioningOut(true);
    setShaderEnabled(false);
    router.prefetch(href);
    if (href === "/about") setIntroSource("about-intro-source", "landing");
    else setIntroSource(COVERED_INTRO[href], "covered");

    const q = (s: string) => Array.from(root.querySelectorAll<HTMLElement>(s));
    routeTimelineRef.current?.kill();
    const tl = gsap.timeline({ defaults: { overwrite: "auto" }, onComplete: go });
    routeTimelineRef.current = tl;

    if (overlay && overlayVisible) {
      // Left mid-intro: the loader slides away instead of freezing on screen.
      tl.to(overlay, { yPercent: 100, duration: 0.6, ease: "power3.in" }, 0).set(overlay, { display: "none" }, 0.6);
    }

    tl.to(nav, { y: 180, opacity: 0, duration: 0.8, ease: "expo.inOut" }, 0)
      .to([bottomLeftRef.current, bottomRightRef.current], { y: 70, opacity: 0, duration: 0.6, ease: "power2.inOut" }, 0)
      .to(q(".hero-title-char"), { yPercent: 130, skewX: 9, duration: 0.55, stagger: { amount: 0.2 }, ease: "power3.in" }, 0.02)
      .to(q(".dev-line"), { yPercent: 130, skewX: 8, duration: 0.55, ease: "power3.in" }, 0.04)
      .to(q(".hero-para-word"), { yPercent: 130, skewX: 6, duration: 0.42, stagger: { amount: 0.2 }, ease: "power2.in" }, 0.08)
      .to(q(".top-rise"), { yPercent: 140, duration: 0.5, stagger: 0.04, ease: "power3.in" }, 0.02)
      .to(q(".idx-rise"), { yPercent: 140, duration: 0.5, stagger: { amount: 0.14 }, ease: "power3.in" }, 0.03)
      .to(q("[data-line]"), { scaleX: 0, transformOrigin: "right center", duration: 0.6, ease: "power3.inOut" }, 0.04)
      // The black band retracts upward before the curtain rises.
      .to(hero, { clipPath: "inset(0% 0% 100% 0%)", duration: 0.58, ease: "expo.inOut" }, 0.14);

    // Back/Forward with a case study open: its content drops away, and the
    // panel is hidden only once the curtain covers the screen.
    const casePanel = caseOpenRef.current
      ? root.querySelector<HTMLElement>("[role=dialog][aria-labelledby=cs-title]")
      : null;
    if (casePanel) {
      tl.to(casePanel.children, { y: -50, autoAlpha: 0, duration: 0.5, stagger: 0.05, ease: "power2.in" }, 0);
    }

    riseCurtain(tl, curtain, 0.72);
    if (casePanel) tl.set(casePanel, { autoAlpha: 0 });
    if (href === "/about") retractCurtain(tl, curtain, "+=0.06");
  };

  useHistoryExit((path) => {
    // Back/Forward between "/" and "/#slug" closes or reopens a case study.
    if (path === "/") {
      const hash = window.location.hash.slice(1);
      if (caseRef.current?.isOpen() && !hash) {
        caseRef.current.close(true);
        return true;
      }
      if (!caseOpenRef.current && ALL_PROJECTS.some((p) => p.slug === hash)) {
        openCase(hash, true);
        return true;
      }
      return false;
    }
    if (path !== "/about" && path !== "/gallery" && path !== "/projects" && path !== "/resume") return false;
    if (exitingRef.current) return false;
    startExit(path, true);
    return true;
  });

  return (
    <div
      ref={rootRef}
      className="relative h-svh overflow-hidden bg-white text-black"
      style={{ "--dev": DEV_SIZE } as React.CSSProperties}
    >
      {/* ── Loader: black screen that becomes the hero band ─────────────── */}
      <div ref={overlayRef} className="fixed inset-0 z-100" aria-hidden>
        <div
          ref={blackRef}
          className="absolute inset-0 bg-black text-white"
          style={{ clipPath: SEAM_CLIP, "--r": 0 } as React.CSSProperties}
        >
          {/* Hidden until the intro starts. Otherwise the server HTML shows the
              finished name and "000" until hydration, then they vanish and
              animate in: a visible glitch on the first visit. */}
          <div ref={loaderRef} className={`absolute inset-0 ${PAD}`} style={{ visibility: "hidden" }}>
            <div className={`flex justify-between pt-4 text-white/50 sm:pt-6 ${LABEL}`}>
              <span className={MASK}>
                <span className="load-rise inline-block">Portfolio ©2026</span>
              </span>
              <span className={MASK}>
                <span className="load-rise inline-block">Web &amp; mobile</span>
              </span>
            </div>

            <p
              className="absolute inset-x-0 top-1/2 -translate-y-1/2 select-none whitespace-nowrap text-center text-[min(10.2vw,24svh)] font-semibold uppercase tracking-[-0.06em]"
              style={{ lineHeight: 0.9 }}
            >
              {SPLIT_TEXT.split("").map((char, i) => (
                <span
                  key={i}
                  className="inline-block overflow-hidden"
                  style={{ verticalAlign: "bottom", padding: "0.08em 0.06em", margin: "-0.08em -0.06em" }}
                >
                  <span className="load-char inline-block">{char === " " ? "\u00A0" : char}</span>
                </span>
              ))}
            </p>

            <div className={`absolute inset-x-0 bottom-0 ${PAD} pb-4 sm:pb-6`}>
              <div data-load-track className="relative mb-4 h-px bg-white/15 sm:mb-5">
                <div data-load-line className="absolute inset-0 origin-left bg-white" />
              </div>
              <div className="flex items-end justify-between gap-6">
                <span className="-my-[0.1em] inline-block overflow-hidden py-[0.1em]">
                  <span
                    data-load-count
                    className="load-rise inline-block text-[clamp(2.5rem,7vw,6rem)] font-semibold leading-[0.85] tracking-[-0.06em] tabular-nums"
                  >
                    000
                  </span>
                </span>
                <span className={`${MASK} text-right text-white/50 ${LABEL}`}>
                  <span className="load-rise inline-block">Full-stack developer</span>
                </span>
              </div>
            </div>
          </div>
        </div>
      </div>
      <div
        ref={routeCurtainRef}
        className="pointer-events-none fixed inset-0 z-120 bg-black will-change-[clip-path]"
        style={{ clipPath: "inset(100% 0% 0% 0%)" }}
        aria-hidden
      />

      {/* ── Landing ─────────────────────────────────────────────────── */}
      <div className={showLanding && !isTransitioningOut ? "" : "pointer-events-none"} inert={caseOpen}>
        {/* Hero: the black band */}
        <section
          ref={heroRef as React.RefObject<HTMLElement>}
          aria-label="Hero"
          className="absolute inset-x-0 top-0 h-[45svh] bg-black text-white"
        >
          {/* Top row: who, what now, and the résumé */}
          <div className={`absolute inset-x-0 top-0 z-10 flex items-start justify-between gap-6 ${PAD} pt-4 sm:pt-6 ${LABEL}`}>
            <span className={`${MASK} text-white/50`}>
              <span className="top-rise inline-flex items-center gap-2 sm:gap-2.5">
                <Logo inverted size="1.35em" className="shrink-0" />
                Francis Sua Oliver
              </span>
            </span>
            {CURRENT ? (
              <span className="-my-[0.2em] hidden overflow-hidden py-[0.2em] align-bottom text-white/50 md:inline-block">
                <span className="top-rise inline-flex items-center gap-2">
                  <span className="relative flex h-1.5 w-1.5">
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/70" />
                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-white" />
                  </span>
                  Now — Lead developer, {CURRENT.name}
                </span>
              </span>
            ) : null}
            <span className={MASK}>
              <a
                href="/resume"
                onClick={(e) => handleExit(e, "/resume")}
                className="top-rise group inline-flex items-center gap-1.5 text-white outline-none"
              >
                <span className="relative">
                  Resume
                  <span className="absolute inset-x-0 -bottom-0.5 h-px origin-right scale-x-0 bg-current transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:origin-left group-hover:scale-x-100 group-focus-visible:scale-x-100" />
                </span>
                <span className="inline-block transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5">
                  ↗
                </span>
              </a>
            </span>
          </div>

          {/* Paragraph – word-level mask-split */}
          <p
            ref={heroParagraphRef}
            className="absolute right-4 top-1/2 max-w-xs -translate-y-1/2 text-right
                       text-xs font-regular leading-snug tracking-tight text-white/90
                       sm:right-6 sm:max-w-sm sm:text-sm
                       md:max-w-md md:text-base
                       lg:right-8 lg:max-w-lg lg:text-base
                       xl:right-10 xl:max-w-xl xl:text-xl xl:tracking-[-0.08em] xl:leading-tight
                       short:max-w-[42vw] short:text-xs"
          >
            {HERO_PARA_WORDS.map((word, i) => (
              <span key={i} className="inline-block overflow-hidden" style={{ verticalAlign: "bottom" }}>
                <span className="hero-para-word inline-block leading-snug">{word}</span>
                {i < HERO_PARA_WORDS.length - 1 && "\u00A0"}
              </span>
            ))}
          </p>

          {/* FULL-STACK */}
          <h1
            ref={heroTitleRef}
            aria-label="Full-Stack Developer"
            className="absolute bottom-[-0.08em] left-4 cursor-default select-none whitespace-nowrap text-[min(2.25rem,16svh)] font-semibold uppercase
                       tracking-[-0.06em] text-white
                       sm:left-6 sm:text-[min(3.75rem,16svh)]
                       md:left-8 md:text-[min(4.5rem,16svh)]
                       lg:left-8 lg:text-[min(6rem,16svh)]
                       xl:left-10 xl:text-[min(8rem,16svh)] xl:tracking-[-0.07em]"
            style={{ lineHeight: 1 }}
          >
            {HERO_TITLE.split("").map((char, i) => (
              <span
                key={i}
                style={{
                  display: "inline-block",
                  overflow: "hidden",
                  verticalAlign: "bottom",
                  padding: "0.04em 0.09em 0",
                  margin: "-0.04em -0.09em 0",
                }}
              >
                <span className="hero-title-char" style={{ display: "inline-block" }}>
                  {char === " " ? "\u00A0" : char}
                </span>
              </span>
            ))}
          </h1>
        </section>

        {/* "DEVELOPER —" drops out of the seam. Its mask clips only above and
            below (clip-path, not overflow). The top edge sits exactly on the
            seam (0.5rem undoes the -translate-y-2), so its letters are cut by
            the black band instead of drawing over "FULL-STACK". */}
        <h2
          ref={developerH2Ref}
          id="home-developer"
          aria-hidden
          className="absolute left-3 top-[45svh] -translate-y-2 cursor-default select-none whitespace-nowrap font-semibold uppercase
                     tracking-[-0.06em] text-black sm:left-4 md:left-6 xl:left-7.5 xl:tracking-[-0.07em]"
          style={{ lineHeight: 1, fontSize: "var(--dev)" }}
        >
          <span
            aria-hidden
            className="dev-mask inline-block"
            style={{ verticalAlign: "bottom", clipPath: "inset(0.5rem -100vw -0.2em -100vw)" }}
          >
            <span ref={lineRef} className="dev-line relative inline-block">
              {DEV_CHARS.map((ch, i) => (
                <span key={i} className="dev-char inline-block">
                  {ch}
                </span>
              ))}
            </span>
          </span>
        </h2>

        {/* Selected work: hover a name to see its cover */}
        <div
          ref={indexRef}
          className={`absolute inset-x-0 bottom-[8.25rem] z-40 ${PAD} sm:bottom-[6.5rem] lg:bottom-[7.25rem] short:hidden`}
          onPointerLeave={(e) => {
            if (e.pointerType === "mouse") showPreview(null);
          }}
        >
          <div className={`flex items-end justify-between gap-6 pb-2.5 text-black/45 ${LABEL}`}>
            <span className={`${MASK} shrink-0`}>
              <span className="idx-rise inline-block">({pad2(ALL_PROJECTS.length)}) Selected work</span>
            </span>
            <span className="-my-[0.2em] min-w-0 overflow-hidden py-[0.2em] text-right">
              <span className="idx-rise block truncate">
                <span ref={captionRef}>{HINT}</span>
              </span>
            </span>
          </div>
          <div data-line className="h-px origin-left bg-black/20" />
          <ul className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-6">
            {ALL_PROJECTS.map((p, i) => {
              const on = preview === p.slug;
              return (
                <li key={p.slug} className="min-w-0">
                  <a
                    href={`/projects#${p.slug}`}
                    ref={(el) => {
                      itemRefs.current[p.slug] = el;
                    }}
                    aria-haspopup="dialog"
                    onClick={(e) => {
                      e.preventDefault();
                      openCase(p.slug);
                    }}
                    onPointerEnter={(e) => {
                      if (e.pointerType === "mouse") showPreview(p.slug, e.clientX, e.clientY);
                    }}
                    onFocus={() => {
                      // Keyboard only: focus put back after a case closes must not pop the cover up.
                      if (keyboardRef.current) showPreview(p.slug);
                    }}
                    onBlur={() => showPreview(null)}
                    aria-label={`${p.name}: ${p.kind}. Open case study`}
                    className="group flex min-w-0 items-baseline gap-2 py-2 pr-3 outline-none sm:py-2.5"
                  >
                    <span className={`${MASK} shrink-0`}>
                      <span
                        className={`idx-rise inline-block text-[0.62rem] tabular-nums transition-colors duration-500 sm:text-xs ${
                          on ? "text-black" : "text-black/40"
                        }`}
                      >
                        {pad2(i + 1)}
                      </span>
                    </span>
                    <span className="-my-[0.2em] min-w-0 overflow-hidden py-[0.2em]">
                      <span
                        className={`idx-rise block truncate text-sm tracking-[-0.04em] transition-colors duration-500 md:text-[0.95rem] lg:text-base xl:text-lg ${
                          preview && !on ? "text-black/25" : "text-black"
                        }`}
                      >
                        {p.name}
                      </span>
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>
        </div>

        {/* Nav – warp in from below (design unchanged) */}
        <nav
          ref={navRef as React.RefObject<HTMLElement>}
          aria-label="Primary"
          className="fixed bottom-16 left-1/2 z-50 flex h-12 w-full max-w-[calc(100vw-6rem)] -translate-x-1/2 items-center
                     bg-black px-4
                     sm:bottom-8 sm:w-md sm:max-w-[calc(100vw-18rem)] sm:px-8
                     lg:bottom-10 lg:px-10"
        >
          <ul className="flex w-full items-center justify-center gap-4 sm:gap-8 lg:gap-10">
            <li>
              <a
                href="/about"
                onClick={(e) => handleExit(e, "/about")}
                className="text-xs font-medium uppercase tracking-tight text-white
                           hover:text-white/80 sm:text-sm lg:text-lg lg:tracking-tighter"
              >
                Francis Oliver
              </a>
            </li>
            <li>
              <a
                href="/projects"
                onClick={(e) => handleExit(e, "/projects")}
                className="text-xs font-medium uppercase tracking-tight text-white
                           hover:text-white/80 sm:text-sm lg:text-lg lg:tracking-tighter"
              >
                Projects
              </a>
            </li>
            <li>
              <a
                href="/gallery"
                onClick={(e) => handleExit(e, "/gallery")}
                className="text-xs font-medium uppercase tracking-tight text-white
                           hover:text-white/80 sm:text-sm lg:text-lg lg:tracking-tighter"
              >
                <span className="inline-block align-baseline text-base leading-none sm:text-lg lg:text-2xl">.</span>
                Gallery
              </a>
            </li>
          </ul>
        </nav>

        <div
          ref={bottomLeftRef}
          className="fixed bottom-3 left-4 z-40 text-xs font-medium tracking-tight
                     text-black sm:bottom-8 sm:left-6 sm:text-sm
                     lg:bottom-10 lg:left-10 lg:tracking-tighter"
        >
          <Clock />
        </div>
        <div
          ref={bottomRightRef}
          className="fixed bottom-3 right-4 z-40 text-xs font-medium tracking-tight
                     text-black sm:bottom-8 sm:right-6 sm:text-sm
                     lg:bottom-10 lg:right-10 lg:tracking-tighter"
        >
          WEB &amp; MOBILE
        </div>
      </div>

      <HoverPreview ref={previewRef} />
      <CaseStudy
        ref={caseRef}
        onOpenChange={onCaseOpenChange}
        getReturnFocus={(slug) => itemRefs.current[slug] ?? null}
        closeLabel="Back to home"
        pushHistory
      />
    </div>
  );
}
