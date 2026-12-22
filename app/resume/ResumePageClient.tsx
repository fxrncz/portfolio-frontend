"use client";

import Link from "next/link";
import { useEffect, useRef, useState, type RefObject } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import TopRightNav from "../about/TopRightNav";
import PixelShaderOverlay from "../components/PixelShaderOverlay";
import FooterWipe, { playFooterWipe } from "../components/FooterWipe";
import CaseStudy, { type CaseStudyHandle } from "../projects/CaseStudy";
import { ALL_PROJECTS } from "../projects/projects";
import {
  COVERED_INTRO,
  CURTAIN_BELOW,
  CURTAIN_FULL,
  footerInView,
  retractCurtain,
  riseCurtain,
  setIntroSource,
  takeIntroSource,
} from "@/lib/pageTransition";
import { useSmoothScroll } from "@/lib/useSmoothScroll";
import { finishHistoryExit, useHistoryExit } from "@/lib/useHistoryExit";
import { scrambleText } from "@/lib/scramble";
import {
  CERTIFICATIONS,
  CONTACT,
  EDUCATION,
  EXPERIENCE,
  PROFILE,
  SKILLS,
  STATS,
  pad2,
  type Entry,
} from "./resume";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const NAV_ITEMS = [
  { label: "HOME", href: "/", active: false },
  { label: "FRANCIS OLIVER", href: "/about", active: false },
  { label: ".GALLERY", href: "/gallery", active: false },
  { label: "RESUME", href: "/resume", active: true },
  { label: "PROJECTS", href: "/projects", active: false },
] as const;

const TITLE = "RESUME";
const CHAR_HIDDEN = { transform: "translateY(115%)" } as const;

type ExitHref = "/" | "/about" | "/gallery" | "/projects";
const EXITS: readonly string[] = ["/", "/about", "/gallery", "/projects"];
const isExit = (href: string): href is ExitHref => EXITS.includes(href);

const LABEL =
  "text-[0.62rem] font-medium uppercase leading-none tracking-[-0.035em] text-[#979797] sm:text-xs md:text-sm";
const PAD = "px-3 sm:px-6 md:px-8 lg:px-10";
const SECTION_GAP = "mt-[clamp(5rem,16vh,11rem)] print:mt-8";
const REDUCED = "(prefers-reduced-motion: reduce)";

const formatStat = (v: number, decimals: number, pad: number, suffix: string) =>
  (decimals ? v.toFixed(decimals) : String(Math.round(v)).padStart(pad, "0")) + suffix;

function SectionHead({ id, index, title, note }: { id: string; index: string; title: string; note: string }) {
  return (
    <div data-exit className="mb-[clamp(1.75rem,5vh,3.5rem)] print:mb-3">
      <div className="flex items-end justify-between gap-4 pb-3 sm:pb-4">
        <h2
          id={id}
          className="-my-[0.14em] overflow-hidden py-[0.14em] text-[clamp(1.05rem,2vw,1.75rem)] font-semibold uppercase leading-none tracking-[-0.04em]"
        >
          <span data-reveal="rise" className="inline-block">
            <span className="text-[#979797]">({index})</span> {title}
          </span>
        </h2>
        <p className={`${LABEL} -my-[0.2em] overflow-hidden py-[0.2em]`}>
          <span data-reveal="rise" className="inline-block">
            {note}
          </span>
        </p>
      </div>
      <div data-reveal="line" className="h-px origin-left bg-black" />
    </div>
  );
}

/** Text that underlines from the left on hover (used for every inline link). */
function Underlined({ children }: { children: React.ReactNode }) {
  return (
    <span className="relative">
      {children}
      <span
        aria-hidden
        className="absolute inset-x-0 -bottom-0.5 h-px origin-right scale-x-0 bg-current transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:origin-left group-hover:scale-x-100 group-focus-visible:scale-x-100"
      />
    </span>
  );
}

function Metrics({ metrics }: { metrics: NonNullable<Entry["metrics"]> }) {
  return (
    <div data-reveal="fade" className="mt-8 grid gap-6 border border-black/15 p-4 sm:p-6 print:mt-3 print:gap-3 print:p-3">
      <p className={LABEL}>(Impact) Implementation assessment</p>
      {metrics.map((m) => (
        <div key={m.label} data-metric data-from={m.from} data-to={m.to}>
          <div className="flex items-end justify-between gap-4 text-sm tracking-[-0.03em]">
            <span>
              {m.label}{" "}
              <span className="text-black/40">({m.better === "up" ? "higher is better" : "lower is better"})</span>
            </span>
            <span className="shrink-0 tabular-nums">
              <span className="text-black/40">{m.from}% → </span>
              <span className="text-[clamp(1.4rem,2.4vw,2rem)] font-semibold leading-none tracking-[-0.05em]">
                <span data-num>{m.to}</span>%
              </span>
            </span>
          </div>
          <div className="relative mt-3 h-2.5 bg-black/6">
            <div className="absolute inset-y-0 left-0 bg-black/15" style={{ width: `${m.from}%` }} />
            <div data-bar className="absolute inset-y-0 left-0 bg-black" style={{ width: `${m.to}%` }} />
            <span aria-hidden className="absolute -inset-y-1 w-px bg-black/45" style={{ left: `${m.from}%` }} />
          </div>
        </div>
      ))}
    </div>
  );
}

export default function ResumePageClient() {
  const router = useRouter();
  const lenisRef = useSmoothScroll();
  const rootRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const navWrapRef = useRef<HTMLDivElement>(null);
  const curtainRef = useRef<HTMLDivElement>(null);
  const wipeRef = useRef<HTMLDivElement>(null);
  const scanRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const expListRef = useRef<HTMLDivElement>(null);
  const progressRef = useRef<HTMLDivElement>(null);
  const periodReelRef = useRef<HTMLDivElement>(null);
  const indexReelRef = useRef<HTMLSpanElement>(null);
  const exitTlRef = useRef<gsap.core.Timeline | null>(null);
  const introTlRef = useRef<gsap.core.Timeline | null>(null);
  const exitingRef = useRef(false);
  const caseRef = useRef<CaseStudyHandle>(null);
  const caseLinkRefs = useRef<Record<string, HTMLAnchorElement | null>>({});

  // Read in the browser only (null on the server): use it in effects, never in markup.
  const [fromCover] = useState(() => takeIntroSource("resume-intro-source") === "covered");
  const [introDone, setIntroDone] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [active, setActive] = useState(0);
  const [caseOpen, setCaseOpen] = useState(false);

  /* ── Intro: the curtain lifts, then the page "prints" in under a scan line ── */
  useGSAP(
    () => {
      const root = rootRef.current!;
      const q = (s: string) => Array.from(root.querySelectorAll<HTMLElement>(s));
      const navInners = Array.from(navWrapRef.current?.querySelectorAll<HTMLElement>(".nav-mask-inner") ?? []);
      const marker = navWrapRef.current?.querySelector<HTMLElement>(".nav-marker");
      const scan = scanRef.current!;
      const paper = scan.querySelector<HTMLElement>("[data-scan-paper]")!;
      const head = scan.querySelector<HTMLElement>("[data-scan-head]")!;
      const pct = scan.querySelector<HTMLElement>("[data-scan-pct]")!;
      const reduce = window.matchMedia(REDUCED).matches;

      gsap.set(navInners, { yPercent: 120 });
      if (marker) gsap.set(marker, { opacity: 0 });
      gsap.set(q("[data-line]"), { scaleX: 0 });
      gsap.set(q(".intro-rise"), { yPercent: 140 });
      gsap.set(gridRef.current, { opacity: 0 });

      const tl = gsap.timeline({
        onComplete: () => {
          gsap.set([...navInners, ...q(".intro-rise")], { clearProps: "transform" });
          gsap.set(scan, { display: "none" });
          setIntroDone(true);
        },
      });
      introTlRef.current = tl;

      let t = 0;
      if (fromCover && curtainRef.current) {
        gsap.set(curtainRef.current, { clipPath: CURTAIN_FULL });
        retractCurtain(tl, curtainRef.current, 0.1);
        t = 0.55;
      }

      // The print head runs top to bottom; above it the paper is gone.
      const scanDur = reduce ? 0.01 : 1.45;
      const s = { p: 0 };
      tl.to(
        s,
        {
          p: 1,
          duration: scanDur,
          ease: "power2.inOut",
          onUpdate: () => {
            paper.style.clipPath = `inset(${s.p * 100}% 0% 0% 0%)`;
            head.style.transform = `translate3d(0, ${s.p * window.innerHeight}px, 0)`;
            pct.textContent = String(Math.round(s.p * 100)).padStart(3, "0");
          },
        },
        t,
      ).to(head, { autoAlpha: 0, duration: 0.3, ease: "power1.out" }, t + scanDur - 0.15);

      tl.fromTo(
        q(".res-char"),
        { y: 0, yPercent: 115, skewX: 12 },
        { yPercent: 0, skewX: 0, duration: 0.95, stagger: 0.05, ease: "expo.out" },
        t + 0.05,
      )
        .to(gridRef.current, { opacity: 1, duration: 1.4, ease: "power1.inOut" }, t + 0.1)
        .to(navInners, { yPercent: 0, duration: 0.62, stagger: 0.055, ease: "expo.out" }, t + 0.25);
      if (marker) tl.to(marker, { opacity: 1, duration: 0.4, ease: "power2.out" }, t + 0.3);
      tl.to(q("[data-line]"), { scaleX: 1, duration: 1.2, stagger: 0.06, ease: "expo.inOut" }, t + 0.25).to(
        q(".intro-rise"),
        { yPercent: 0, duration: 0.8, stagger: 0.05, ease: "expo.out" },
        t + 0.35,
      );
    },
    { scope: rootRef, dependencies: [fromCover] },
  );

  /* ── Scroll effects. What is on screen at load is revealed by the scan, so
     only content below the fold starts hidden. ── */
  useGSAP(
    () => {
      const root = rootRef.current!;
      const q = (s: string) => Array.from(root.querySelectorAll<HTMLElement>(s));
      if (window.matchMedia(REDUCED).matches) return;
      const vh = window.innerHeight;
      const below = (el: Element) => el.getBoundingClientRect().top > vh * 0.98;

      const rises = q("[data-reveal='rise']").filter(below);
      gsap.set(rises, { yPercent: 140 });
      ScrollTrigger.batch(rises, {
        start: "top 92%",
        once: true,
        onEnter: (els) => gsap.to(els, { yPercent: 0, duration: 0.9, stagger: 0.06, ease: "expo.out" }),
      });

      const fades = q("[data-reveal='fade']").filter(below);
      gsap.set(fades, { autoAlpha: 0, y: 28 });
      ScrollTrigger.batch(fades, {
        start: "top 92%",
        once: true,
        onEnter: (els) => gsap.to(els, { autoAlpha: 1, y: 0, duration: 0.8, stagger: 0.07, ease: "power3.out" }),
      });

      const lines = q("[data-reveal='line']").filter(below);
      gsap.set(lines, { scaleX: 0 });
      ScrollTrigger.batch(lines, {
        start: "top 92%",
        once: true,
        onEnter: (els) => gsap.to(els, { scaleX: 1, duration: 1.2, stagger: 0.05, ease: "expo.inOut" }),
      });

      // Profile: words light up as it scrolls through.
      const statement = root.querySelector<HTMLElement>("[data-statement]");
      if (statement) {
        gsap.fromTo(
          statement.querySelectorAll(".lit-word"),
          { opacity: 0.15 },
          {
            opacity: 1,
            stagger: 0.1,
            ease: "none",
            scrollTrigger: { trigger: statement, start: "top 85%", end: "bottom 50%", scrub: true },
          },
        );
      }

      // Numbers count up.
      q("[data-count]").forEach((el) => {
        const to = Number(el.dataset.count);
        const dec = Number(el.dataset.dec);
        const pad = Number(el.dataset.pad);
        const suffix = el.dataset.suffix ?? "";
        const o = { v: 0 };
        el.textContent = formatStat(0, dec, pad, suffix);
        ScrollTrigger.create({
          trigger: el,
          start: "top 92%",
          once: true,
          onEnter: () =>
            gsap.to(o, {
              v: to,
              duration: 1.8,
              delay: 0.15,
              ease: "expo.out",
              onUpdate: () => {
                el.textContent = formatStat(o.v, dec, pad, suffix);
              },
            }),
        });
      });

      // CourseFinder impact: the bar moves from the "before" mark to the result.
      q("[data-metric]").forEach((m) => {
        const from = Number(m.dataset.from);
        const to = Number(m.dataset.to);
        const bar = m.querySelector<HTMLElement>("[data-bar]")!;
        const num = m.querySelector<HTMLElement>("[data-num]")!;
        const o = { v: from };
        gsap.set(bar, { width: `${from}%` });
        num.textContent = String(from);
        ScrollTrigger.create({
          trigger: m,
          start: "top 85%",
          once: true,
          onEnter: () => {
            gsap.to(bar, { width: `${to}%`, duration: 1.8, delay: 0.2, ease: "expo.inOut" });
            gsap.to(o, {
              v: to,
              duration: 1.8,
              delay: 0.2,
              ease: "expo.inOut",
              onUpdate: () => {
                num.textContent = String(Math.round(o.v));
              },
            });
          },
        });
      });

      // Skills decode out of random glyphs, row by row.
      q("[data-skill-row]").forEach((row) =>
        ScrollTrigger.create({
          trigger: row,
          start: "top 90%",
          once: true,
          onEnter: () =>
            row
              .querySelectorAll<HTMLElement>("[data-scramble]")
              .forEach((el, i) => scrambleText(el, 0.65 + Math.random() * 0.45, i * 0.045)),
        }),
      );

      // Experience: which entry is being read, and how far along the list.
      q("[data-entry]").forEach((el, i) =>
        ScrollTrigger.create({
          trigger: el,
          start: "top 55%",
          end: "bottom 55%",
          onToggle: (self) => {
            if (self.isActive) setActive(i);
          },
        }),
      );
      if (progressRef.current && expListRef.current) {
        gsap.fromTo(
          progressRef.current,
          { scaleY: 0 },
          {
            scaleY: 1,
            ease: "none",
            scrollTrigger: { trigger: expListRef.current, start: "top 55%", end: "bottom 55%", scrub: true },
          },
        );
      }
    },
    { scope: rootRef },
  );

  // The sticky index rolls its period and number to the entry being read.
  useEffect(() => {
    const n = EXPERIENCE.length;
    gsap.to([periodReelRef.current, indexReelRef.current], {
      yPercent: (-100 * active) / n,
      duration: 1.1,
      ease: "expo.out",
      overwrite: "auto",
    });
  }, [active]);

  // Printing mid-animation would freeze counters and scrambles: settle them first.
  useEffect(() => {
    const settle = () => {
      const root = rootRef.current;
      if (!root) return;
      root.querySelectorAll<HTMLElement>("[data-count]").forEach((el) => {
        el.textContent = formatStat(
          Number(el.dataset.count),
          Number(el.dataset.dec),
          Number(el.dataset.pad),
          el.dataset.suffix ?? "",
        );
      });
      root.querySelectorAll<HTMLElement>("[data-scramble]").forEach((el) => {
        if (el.dataset.text) el.textContent = el.dataset.text;
      });
      root.querySelectorAll<HTMLElement>("[data-metric]").forEach((m) => {
        gsap.set(m.querySelector("[data-bar]"), { width: `${m.dataset.to}%` });
        const num = m.querySelector<HTMLElement>("[data-num]");
        if (num) num.textContent = m.dataset.to ?? "";
      });
    };
    window.addEventListener("beforeprint", settle);
    return () => window.removeEventListener("beforeprint", settle);
  }, []);

  useEffect(() => () => {
    exitTlRef.current?.kill();
  }, []);

  /* Deep link: /resume#pindot opens that case study after the intro. */
  useEffect(() => {
    if (!introDone) return;
    const hash = window.location.hash.slice(1);
    if (!ALL_PROJECTS.some((p) => p.slug === hash)) return;
    // open() uses flushSync, which React refuses inside an effect: run it next frame.
    const id = requestAnimationFrame(() => {
      const card = document.getElementById(`exp-${EXPERIENCE.find((e) => e.project === hash)?.id}`);
      caseRef.current?.open(hash, card && card.getBoundingClientRect().bottom > 0 ? card : null);
    });
    return () => cancelAnimationFrame(id);
  }, [introDone]);

  /** A case study opens over the résumé, grown out of its entry. */
  const openCase = (slug: string, card: HTMLElement | null) => caseRef.current?.open(slug, card);
  const onCaseOpenChange = (open: boolean) => {
    setCaseOpen(open);
    if (open) lenisRef.current?.stop();
    else lenisRef.current?.start();
  };

  /* Resume → Home / About / Gallery / Projects, the same hand-off as the other pages. */
  const runExit = (href: ExitHref, from: "header" | "footer" = "header", viaHistory = false) => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    const go = () => (viaHistory ? finishHistoryExit() : router.push(href));
    introTlRef.current?.kill();
    if (scanRef.current) gsap.set(scanRef.current, { display: "none" });
    setExiting(true);
    router.prefetch(href);
    lenisRef.current?.stop();
    if (href === "/") setIntroSource("home-intro-source", "resume");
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
    const q = (s: string) => Array.from(root.querySelectorAll<HTMLElement>(s)).filter(inView);
    const navInners = Array.from(navWrapRef.current?.querySelectorAll<HTMLElement>(".nav-mask-inner") ?? []).filter(
      inView,
    );
    const marker = navWrapRef.current?.querySelector<HTMLElement>(".nav-marker");

    const tl = gsap.timeline({ defaults: { overwrite: "auto" }, onComplete: go });
    exitTlRef.current = tl;
    if (navInners.length) {
      tl.to(navInners, { yPercent: 130, skewX: 8, duration: 0.55, stagger: 0.04, ease: "power3.in" }, 0);
    }
    if (marker) tl.to(marker, { opacity: 0, duration: 0.3, ease: "power2.in" }, 0);
    const chars = q(".res-char");
    if (chars.length) tl.to(chars, { yPercent: 130, skewX: 9, duration: 0.55, stagger: 0.03, ease: "power3.in" }, 0.02);
    // Labels outside the exit blocks ("(CV) Francis Sua Oliver", …) drop behind their masks.
    const rises = q(".intro-rise").filter((el) => !el.closest("[data-exit]"));
    if (rises.length) tl.to(rises, { yPercent: 140, duration: 0.5, stagger: 0.03, ease: "power3.in" }, 0.04);
    const exitLines = q("[data-exit-line]");
    if (exitLines.length) {
      tl.to(exitLines, { scaleX: 0, transformOrigin: "right center", duration: 0.7, ease: "power3.inOut" }, 0.05);
    }
    const rest = q("[data-exit]");
    if (rest.length) tl.to(rest, { y: 50, autoAlpha: 0, duration: 0.5, stagger: 0.03, ease: "power2.in" }, 0.08);
    const lines = q("[data-line]");
    if (lines.length) {
      tl.to(lines, { scaleX: 0, transformOrigin: "right center", duration: 0.7, stagger: 0.03, ease: "power3.inOut" }, 0.05);
    }
    tl.to(gridRef.current, { opacity: 0, duration: 0.5, ease: "power2.in" }, 0.05);
    // With a case study open, it is hidden with the page only once the screen is covered.
    const casePanel = root.querySelector<HTMLElement>("[role=dialog][aria-labelledby=cs-title]");
    const content = caseOpen && casePanel ? [root.querySelector("[data-content]"), casePanel] : root.querySelector("[data-content]");

    if (from === "footer" && wipeRef.current) {
      playFooterWipe(tl, wipeRef.current, href, href === "/about" ? null : curtain, 0.18, "/resume");
      if (href === "/about") tl.set(content, { autoAlpha: 0 });
      return;
    }
    riseCurtain(tl, curtain, 0.62);
    if (href === "/about") {
      tl.set(content, { autoAlpha: 0 });
      retractCurtain(tl, curtain, "+=0.06");
    }
  };

  useHistoryExit((path) => {
    // Back/Forward between /resume and /resume#slug closes or reopens a case study.
    if (path === "/resume") {
      const hash = window.location.hash.slice(1);
      if (caseRef.current?.isOpen() && !hash) {
        caseRef.current.close(true);
        return true;
      }
      const entry = EXPERIENCE.find((e) => e.project === hash);
      if (!caseRef.current?.isOpen() && entry) {
        caseRef.current?.open(hash, document.getElementById(`exp-${entry.id}`), "fill", true);
        return true;
      }
      return false;
    }
    if (!isExit(path) || exitingRef.current) return false;
    // The case study and the footer are black: use the white wipe over them.
    runExit(path, caseOpen || footerInView(rootRef.current) ? "footer" : "header", true);
    return true;
  });

  const handleNavClick = (item: { href: string }, event: React.MouseEvent<HTMLAnchorElement>) => {
    if (!isExit(item.href)) return;
    event.preventDefault();
    runExit(item.href);
  };

  const scrollToEntry = (i: number) => {
    const el = document.getElementById(`exp-${EXPERIENCE[i].id}`);
    if (el) lenisRef.current?.scrollTo(el, { offset: -window.innerHeight * 0.2, duration: 1.4 });
  };

  const footerLinks: [ExitHref, string][] = [
    ["/", "Home"],
    ["/about", "Francis Oliver"],
    ["/gallery", ".Gallery"],
    ["/projects", "Projects"],
  ];

  return (
    <div
      ref={rootRef}
      className={`resume-root relative isolate min-h-svh bg-white text-black ${exiting ? "pointer-events-none" : ""}`}
    >
      <div
        ref={curtainRef}
        aria-hidden
        className="pointer-events-none fixed inset-0 z-120 bg-black will-change-[clip-path] print:hidden"
        style={{ clipPath: CURTAIN_BELOW }}
      />
      <FooterWipe ref={wipeRef} />

      {/* Print-in overlay: white paper that a scan line wipes away. Rendered
          on the server too, so a direct load never flashes the page first. */}
      <div ref={scanRef} data-scan-root aria-hidden className="pointer-events-none fixed inset-0 z-110 print:hidden">
        <div data-scan-paper className="absolute inset-0 bg-white" />
        <div data-scan-head className="absolute inset-x-0 top-0">
          <div className="h-px bg-black" />
          <div className="h-20 bg-linear-to-b from-black/6 to-transparent" />
          <div
            className={`${PAD} absolute inset-x-0 top-2.5 flex justify-between text-[0.62rem] font-medium uppercase tracking-[-0.035em] text-black/55 sm:text-xs`}
          >
            <span>(Printing résumé)</span>
            <span className="tabular-nums">
              <span data-scan-pct>000</span>%
            </span>
          </div>
        </div>
      </div>
      <noscript>
        <style>{`[data-scan-root]{display:none!important}`}</style>
      </noscript>

      <div data-content inert={caseOpen}>
        <div
          ref={gridRef}
          aria-hidden
          className="pointer-events-none absolute inset-x-0 top-0 -z-10 h-[75svh] [--cell:clamp(18px,calc(100vw/52),32px)] print:hidden"
          style={{
            backgroundImage:
              "linear-gradient(to right, rgba(0,0,0,0.09) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.09) 1px, transparent 1px)",
            backgroundSize: "var(--cell) var(--cell)",
            maskImage: "linear-gradient(to bottom, black 0%, black 25%, transparent 100%)",
            WebkitMaskImage: "linear-gradient(to bottom, black 0%, black 25%, transparent 100%)",
          }}
        />

        {/* Header: same design as the other pages */}
        <header className={`relative ${PAD} pt-3 sm:pt-5 md:pt-6`}>
          <h1
            ref={titleRef}
            aria-label="Resume"
            className="cursor-default select-none whitespace-nowrap text-[clamp(2.5rem,12.5vw,9rem)] font-semibold uppercase tracking-[-0.06em]"
            style={{ lineHeight: 0.82 }}
          >
            {TITLE.split("").map((ch, i) => (
              <span
                key={i}
                aria-hidden
                className="inline-block overflow-hidden"
                style={{ verticalAlign: "bottom", padding: "0.06em 0.09em 0.04em", margin: "-0.06em -0.09em -0.04em" }}
              >
                <span className="res-char inline-block" style={CHAR_HIDDEN}>
                  {ch}
                </span>
              </span>
            ))}
          </h1>
          {introDone && (
            <PixelShaderOverlay
              targetRef={titleRef as RefObject<HTMLElement>}
              charSelector=".res-char"
              enabled={!exiting && !caseOpen}
              stretch
              inFlow
            />
          )}
          <div ref={navWrapRef} className="print:hidden">
            <TopRightNav
              items={NAV_ITEMS}
              onItemClick={handleNavClick}
              className="absolute right-4 top-4 z-10 sm:right-6 sm:top-6"
            />
          </div>
        </header>

        <main className={`${PAD} pb-[clamp(5rem,14vh,10rem)] pt-6 sm:pt-8 md:pt-10 print:pb-0`}>
          <div data-line className="mt-8 h-px origin-left bg-black/35 sm:mt-10 md:mt-12" />
          <div className={`flex items-start justify-between gap-6 pt-4 ${LABEL}`}>
            <p className="-my-[0.2em] overflow-hidden py-[0.2em]">
              <span className="intro-rise inline-block">(CV) {PROFILE.name}</span>
            </p>
            <p className="-my-[0.2em] hidden overflow-hidden py-[0.2em] sm:block">
              <span className="intro-rise inline-block">{PROFILE.role}</span>
            </p>
            <p className="-my-[0.2em] overflow-hidden py-[0.2em] text-right">
              <span className="intro-rise inline-block">Updated {PROFILE.updated}</span>
            </p>
          </div>

          {/* Profile */}
          <section aria-label="Profile" className="mt-[clamp(3rem,10vh,7rem)] print:mt-6 grid gap-y-8 lg:grid-cols-12 lg:gap-x-6">
            <div data-exit className="lg:col-span-3">
              <p className={`${LABEL} -my-[0.2em] overflow-hidden py-[0.2em]`}>
                <span className="intro-rise inline-block">(Profile)</span>
              </p>
              <div className="mt-6 flex flex-wrap gap-2 print:hidden">
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="group inline-flex items-center gap-2 bg-black px-3.5 py-2.5 text-xs font-medium uppercase tracking-[-0.03em] text-white transition-colors duration-300 hover:bg-black/80 sm:text-sm"
                >
                  Save as PDF
                  <span className="inline-block transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-y-0.5">
                    ↓
                  </span>
                </button>
                <a
                  href={CONTACT[0].href}
                  className="group inline-flex items-center gap-2 border border-black px-3.5 py-2.5 text-xs font-medium uppercase tracking-[-0.03em] transition-colors duration-300 hover:bg-black hover:text-white sm:text-sm"
                >
                  Email me
                  <span className="inline-block transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5">
                    ↗
                  </span>
                </a>
              </div>
            </div>
            <p
              data-statement
              data-exit
              className="text-[clamp(1.45rem,3vw,2.85rem)] leading-[1.12] tracking-[-0.045em] lg:col-span-9 print:text-[13pt] print:leading-snug"
            >
              {PROFILE.statement.split(" ").map((w, i) => (
                <span key={i} className="lit-word">
                  {w}{" "}
                </span>
              ))}
            </p>
          </section>

          {/* Contact */}
          <ul data-exit className="mt-[clamp(2.5rem,8vh,5.5rem)] print:mt-5 grid grid-cols-2 border-t border-black/15 lg:grid-cols-4">
            {CONTACT.map((c) => {
              const external = c.href.startsWith("http");
              return (
                <li key={c.label} className="border-b border-black/15 py-4 pr-4 lg:border-b-0">
                  <p className={LABEL}>{c.label}</p>
                  <a
                    href={c.href}
                    {...(external ? { target: "_blank", rel: "noopener noreferrer" } : {})}
                    className="group mt-2.5 inline-flex max-w-full items-start gap-1.5 text-[clamp(0.9rem,1.25vw,1.15rem)] tracking-[-0.03em] outline-none"
                  >
                    <span className="break-all">
                      <Underlined>{c.value}</Underlined>
                    </span>
                    <span className="inline-block transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:-translate-y-0.5 group-hover:translate-x-0.5 print:hidden">
                      ↗
                    </span>
                  </a>
                </li>
              );
            })}
          </ul>

          {/* At a glance */}
          <div data-exit-line className="mt-[clamp(4rem,12vh,8rem)] h-px origin-left bg-black print:mt-6" />
          <section aria-label="At a glance" className="grid grid-cols-2 lg:grid-cols-4">
            {STATS.map((s, i) => {
              const pad = "pad" in s ? s.pad : 1;
              return (
                <div
                  key={s.label}
                  data-exit
                  className="border-b border-black/15 py-6 pr-4 sm:py-8 print:py-3 lg:border-b-0 lg:border-l lg:pl-6 lg:first:border-l-0 lg:first:pl-0"
                >
                  <p className={LABEL}>{pad2(i + 1)}</p>
                  <p className="mt-5 print:mt-2 print:text-[26pt] text-[clamp(3rem,7.5vw,7rem)] font-semibold leading-[0.85] tracking-[-0.06em] tabular-nums">
                    <span
                      data-count={s.value}
                      data-dec={s.decimals}
                      data-pad={pad}
                      data-suffix={s.suffix}
                    >
                      {formatStat(s.value, s.decimals, pad, s.suffix)}
                    </span>
                  </p>
                  <p className="mt-4 text-xs font-medium uppercase tracking-[-0.035em] sm:text-sm">{s.label}</p>
                  <p className="mt-1 text-xs tracking-[-0.03em] text-black/50 sm:text-sm">{s.note}</p>
                </div>
              );
            })}
          </section>

          {/* Experience */}
          <section aria-labelledby="exp-title" className={SECTION_GAP}>
            <SectionHead
              id="exp-title"
              index="01"
              title="Experience"
              note={`${pad2(EXPERIENCE.length)} roles & projects`}
            />
            <div className="lg:grid lg:grid-cols-12 lg:gap-x-6">
              {/* Sticky index: what you're reading and where it sits in time */}
              <aside data-exit aria-label="Experience index" className="hidden lg:col-span-4 lg:block print:hidden">
                <div className="sticky top-[clamp(4rem,14vh,8rem)] pr-6">
                  <div className={`flex items-start justify-between ${LABEL}`}>
                    <span className="leading-[1.2em]">Now reading</span>
                    <span className="inline-flex items-start gap-[0.3em] tabular-nums leading-[1.2em] text-black">
                      <span className="block h-[1.2em] overflow-hidden">
                        <span ref={indexReelRef} className="block">
                          {EXPERIENCE.map((_, i) => (
                            <span key={i} className="block h-[1.2em]">
                              {pad2(i + 1)}
                            </span>
                          ))}
                        </span>
                      </span>
                      <span>/ {pad2(EXPERIENCE.length)}</span>
                    </span>
                  </div>
                  <div className="mt-5 h-[1.1em] overflow-hidden text-[clamp(1.35rem,2.15vw,2.1rem)] font-semibold uppercase leading-[1.1em] tracking-[-0.05em]">
                    <div ref={periodReelRef}>
                      {EXPERIENCE.map((e) => (
                        <div key={e.id} className="h-[1.1em] whitespace-nowrap">
                          {e.period}
                        </div>
                      ))}
                    </div>
                  </div>
                  <div className="relative mt-8 pl-5">
                    <div className="absolute inset-y-0 left-0 w-px bg-black/15" />
                    <div
                      ref={progressRef}
                      className="absolute inset-y-0 left-0 w-px origin-top bg-black"
                      style={{ transform: "scaleY(0)" }}
                    />
                    <ol className="space-y-3.5">
                      {EXPERIENCE.map((e, i) => (
                        <li key={e.id}>
                          <button
                            type="button"
                            onClick={() => scrollToEntry(i)}
                            aria-current={active === i ? "true" : undefined}
                            className={`group flex w-full items-center gap-3 text-left text-[clamp(1rem,1.35vw,1.3rem)] tracking-[-0.04em] outline-none transition-colors duration-500 ${
                              active === i ? "text-black" : "text-black/30 hover:text-black/60 focus-visible:text-black/60"
                            }`}
                          >
                            <span
                              aria-hidden
                              className={`h-2 w-2 shrink-0 bg-black transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                                active === i ? "rotate-45 scale-100" : "scale-0"
                              }`}
                            />
                            <span className="truncate">{e.short}</span>
                            <span className="ml-auto shrink-0 text-[0.62rem] uppercase tracking-[-0.02em] opacity-70 sm:text-xs">
                              {e.type}
                            </span>
                          </button>
                        </li>
                      ))}
                    </ol>
                  </div>
                </div>
              </aside>

              <div ref={expListRef} className="lg:col-span-8">
                {EXPERIENCE.map((e) => (
                  <article
                    key={e.id}
                    id={`exp-${e.id}`}
                    data-entry
                    data-exit
                    className="border-t border-black/15 py-[clamp(2.25rem,7vh,4.5rem)] first:border-t-0 first:pt-2 print:py-4"
                  >
                    <div className={`flex flex-wrap items-center gap-x-3 gap-y-2 ${LABEL}`}>
                      <span className="text-black/70 lg:hidden">{e.period}</span>
                      <span className="border border-black/20 px-1.5 py-1 leading-none">{e.type}</span>
                      {e.current ? (
                        <span className="inline-flex items-center gap-1.5 bg-black px-1.5 py-1 leading-none text-white">
                          <span className="relative flex h-1.5 w-1.5">
                            <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/70" />
                            <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-white" />
                          </span>
                          Now
                        </span>
                      ) : null}
                    </div>
                    <h3 className="mt-4 print:mt-2 print:text-[18pt] -mb-[0.14em] overflow-hidden pb-[0.22em] text-[clamp(2rem,4.6vw,4.25rem)] font-normal leading-[0.95] tracking-[-0.065em]">
                      <span data-reveal="rise" className="inline-block">
                        {e.role}
                      </span>
                    </h3>
                    <p className="mt-1.5 -mb-[0.14em] overflow-hidden pb-[0.2em] text-[clamp(1rem,1.5vw,1.35rem)] tracking-[-0.04em] text-black/55">
                      <span data-reveal="rise" className="inline-block">
                        {e.org}
                      </span>
                    </p>
                    <ul className="mt-7 space-y-3 print:mt-3 print:space-y-1">
                      {e.bullets.map((b, j) => (
                        <li
                          key={j}
                          data-reveal="fade"
                          className="grid grid-cols-[1.75rem_minmax(0,1fr)] print:text-[9.5pt] print:leading-snug text-[clamp(0.95rem,1.15vw,1.1rem)] leading-relaxed tracking-[-0.025em] text-black/80"
                        >
                          <span className="pt-[0.2em] text-xs tabular-nums text-black/35">{pad2(j + 1)}</span>
                          <span>{b}</span>
                        </li>
                      ))}
                    </ul>
                    {e.metrics ? <Metrics metrics={e.metrics} /> : null}
                    <div data-reveal="fade" className="mt-7 print:mt-3 flex flex-wrap items-center gap-1.5">
                      {e.stack.map((t) => (
                        <span key={t} className="border border-black/15 px-2 py-1 text-xs tracking-[-0.02em] text-black/70">
                          {t}
                        </span>
                      ))}
                    </div>
                    {e.project ? (
                      <a
                        ref={(el) => {
                          caseLinkRefs.current[e.project!] = el;
                        }}
                        href={`/projects#${e.project}`}
                        aria-haspopup="dialog"
                        onClick={(ev) => {
                          ev.preventDefault();
                          openCase(e.project!, ev.currentTarget.closest("article"));
                        }}
                        className="group mt-7 inline-flex items-center gap-2 text-xs font-medium uppercase tracking-[-0.035em] outline-none sm:text-sm print:hidden"
                      >
                        <Underlined>View case study</Underlined>
                        <span className="inline-block transition-transform duration-500 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-1.5">
                          →
                        </span>
                      </a>
                    ) : null}
                  </article>
                ))}
              </div>
            </div>
          </section>

          {/* Education */}
          <section aria-labelledby="edu-title" className={SECTION_GAP}>
            <SectionHead id="edu-title" index="02" title="Education" note="Bachelor's degree" />
            <div className="grid gap-12 lg:grid-cols-12 lg:gap-x-6">
              <div data-exit className="lg:col-span-7">
                <p className="print:text-[28pt] text-[clamp(2.6rem,7vw,6.5rem)] font-semibold uppercase leading-[0.86] tracking-[-0.065em]">
                  <span className="-mb-[0.08em] block overflow-hidden pb-[0.12em]">
                    <span data-reveal="rise" className="inline-block">
                      STI College
                    </span>
                  </span>
                  <span className="-mb-[0.08em] block overflow-hidden pb-[0.12em]">
                    <span data-reveal="rise" className="inline-block text-black/25">
                      Cubao
                    </span>
                  </span>
                </p>
                <p className="mt-6 text-[clamp(1.1rem,1.6vw,1.5rem)] tracking-[-0.04em]">{EDUCATION.degree}</p>
                <div data-reveal="fade" className="mt-5 flex flex-wrap items-center gap-3">
                  <span className="bg-black px-2 py-1.5 text-xs font-semibold uppercase leading-none tracking-[-0.02em] text-white">
                    {EDUCATION.honor}
                  </span>
                  <span className="text-sm tracking-[-0.03em] text-black/60">{EDUCATION.grade}</span>
                </div>
              </div>
              <div data-exit className="lg:col-span-5">
                <p className={LABEL}>Relevant coursework</p>
                <ul className="mt-4 border-t border-black/15">
                  {EDUCATION.coursework.map((c, i) => (
                    <li
                      key={c}
                      data-reveal="fade"
                      className="flex items-baseline justify-between gap-4 border-b border-black/15 py-3 print:py-1.5 print:text-[10pt] text-[clamp(0.95rem,1.2vw,1.15rem)] tracking-[-0.03em]"
                    >
                      <span>{c}</span>
                      <span className="text-xs tabular-nums text-black/35">{pad2(i + 1)}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </section>

          {/* Certifications */}
          <section aria-labelledby="cert-title" className={SECTION_GAP}>
            <SectionHead
              id="cert-title"
              index="03"
              title="Certifications"
              note={`${pad2(CERTIFICATIONS.length)} issued`}
            />
            <ul>
              {CERTIFICATIONS.map((c) => (
                <li
                  key={c.name}
                  data-exit
                  className="group relative grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-6 border-b border-black/15 py-[clamp(1.1rem,3vh,1.9rem)] print:py-2 lg:grid-cols-[minmax(0,1fr)_12rem_7rem]"
                >
                  <span className="-mb-[0.12em] overflow-hidden pb-[0.18em]">
                    <span
                      data-reveal="rise"
                      className="inline-block print:text-[13pt] text-[clamp(1.3rem,2.8vw,2.6rem)] leading-[1.02] tracking-[-0.055em] transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-3"
                    >
                      {c.name}
                      <span className="mt-1 block text-sm tracking-[-0.03em] text-black/50 lg:hidden">{c.issuer}</span>
                    </span>
                  </span>
                  <span className="hidden text-sm tracking-[-0.03em] text-black/55 lg:block">{c.issuer}</span>
                  <span className="text-right text-sm tabular-nums tracking-[-0.03em] text-black/55">{c.date}</span>
                  <span
                    aria-hidden
                    className="absolute inset-x-0 -bottom-px h-px origin-right scale-x-0 bg-black transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:origin-left group-hover:scale-x-100"
                  />
                </li>
              ))}
            </ul>
          </section>

          {/* Skills */}
          <section aria-labelledby="skills-title" className={SECTION_GAP}>
            <SectionHead id="skills-title" index="04" title="Skills" note="Toolbox" />
            <div>
              {SKILLS.map((g) => (
                <div key={g.group} data-skill-row data-exit className="grid gap-4 border-b border-black/15 py-6 lg:grid-cols-12 lg:gap-x-6 lg:py-8 print:gap-1 print:py-2.5">
                  <p className="text-xs font-medium uppercase tracking-[-0.035em] sm:text-sm lg:col-span-3">
                    {g.group} <span className="text-black/35">({pad2(g.items.length)})</span>
                  </p>
                  <ul className="flex flex-wrap gap-x-[clamp(1rem,2.2vw,2.25rem)] gap-y-1.5 lg:col-span-9">
                    {g.items.map((s) => (
                      <li key={s} className="print:text-[11pt] text-[clamp(1.3rem,2.5vw,2.35rem)] leading-tight tracking-[-0.05em]">
                        <span className="grid">
                          <span aria-hidden className="invisible col-start-1 row-start-1 whitespace-nowrap">
                            {s}
                          </span>
                          <span data-scramble className="col-start-1 row-start-1 overflow-hidden whitespace-nowrap">
                            {s}
                          </span>
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        </main>

        {/* Closing band */}
        <footer className="bg-black text-white print:hidden">
          <div className={`${PAD} pb-6 pt-[clamp(4rem,12vh,8rem)]`}>
            <p data-exit className={`${LABEL} text-white/45!`}>
              (Let&apos;s build something)
            </p>
            <a
              data-exit
              href={CONTACT[0].href}
              className="group mt-6 block overflow-hidden outline-none"
              aria-label={`Email ${CONTACT[0].value}`}
            >
              <span className="relative block text-[clamp(1.2rem,5.1vw,5.5rem)] font-semibold leading-[1.05] tracking-[-0.06em]">
                <span className="block pb-[0.14em] transition-transform duration-700 ease-[cubic-bezier(0.76,0,0.24,1)] group-hover:-translate-y-full group-focus-visible:-translate-y-full">
                  {CONTACT[0].value}
                </span>
                <span
                  aria-hidden
                  className="absolute inset-x-0 top-full block pb-[0.14em] text-white/55 transition-transform duration-700 ease-[cubic-bezier(0.76,0,0.24,1)] group-hover:-translate-y-full group-focus-visible:-translate-y-full"
                >
                  Say hello ↗
                </span>
              </span>
            </a>

            <nav
              aria-label="More pages"
              data-exit
              className="mt-[clamp(3rem,9vh,6rem)] grid grid-cols-2 border-t border-white/20 lg:grid-cols-4"
            >
              {footerLinks.map(([href, text]) => (
                <Link
                  key={href}
                  href={href}
                  onClick={(e) => {
                    e.preventDefault();
                    runExit(href, "footer");
                  }}
                  className="group flex items-center justify-between gap-3 border-b border-white/20 py-5 pr-4 text-[clamp(1.2rem,2.4vw,2.2rem)] font-semibold uppercase leading-none tracking-[-0.05em] outline-none lg:border-b-0"
                >
                  <span className="transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-2">
                    {text}
                  </span>
                  <span className="text-base font-normal text-white/40 transition-colors duration-300 group-hover:text-white">
                    ↗
                  </span>
                </Link>
              ))}
            </nav>

            <div
              data-exit
              className="mt-6 flex flex-wrap items-center justify-between gap-4 text-[0.62rem] font-medium uppercase leading-none tracking-[-0.035em] text-white/60 sm:text-xs md:text-sm"
            >
              <span>© 2026 {PROFILE.name}</span>
              <div className="flex gap-5">
                <button type="button" onClick={() => window.print()} className="uppercase transition-colors duration-300 hover:text-white">
                  Save as PDF ↓
                </button>
                <button
                  type="button"
                  className="group uppercase transition-colors duration-300 hover:text-white"
                  onClick={() =>
                    lenisRef.current?.scrollTo(0, {
                      duration: 1.4,
                      easing: (t) => (t < 0.5 ? 16 * t ** 5 : 1 - (-2 * t + 2) ** 5 / 2),
                    })
                  }
                >
                  Back to top{" "}
                  <span className="inline-block transition-transform duration-500 group-hover:-translate-y-1">↑</span>
                </button>
              </div>
            </div>
          </div>
        </footer>
      </div>

      <CaseStudy
        ref={caseRef}
        onOpenChange={onCaseOpenChange}
        getReturnFocus={(slug) => caseLinkRefs.current[slug] ?? null}
        pushHistory
        closeLabel="Back to resume"
      />
    </div>
  );
}
