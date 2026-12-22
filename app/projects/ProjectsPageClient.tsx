"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useRef, useState, type RefObject } from "react";
import { useRouter } from "next/navigation";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import TopRightNav from "../about/TopRightNav";
import PixelShaderOverlay from "../components/PixelShaderOverlay";
import CaseStudy, { type CaseStudyHandle } from "./CaseStudy";
import HoverPreview, { type PreviewHandle } from "./HoverPreview";
import { ALL_PROJECTS, PROJECT_GROUPS, pad2 } from "./projects";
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
import { useSmoothScroll } from "@/lib/useSmoothScroll";
import FooterWipe, { playFooterWipe } from "../components/FooterWipe";
import { finishHistoryExit, useHistoryExit } from "@/lib/useHistoryExit";

gsap.registerPlugin(useGSAP, ScrollTrigger);

const NAV_ITEMS = [
  { label: "HOME", href: "/", active: false },
  { label: "FRANCIS OLIVER", href: "/about", active: false },
  { label: ".GALLERY", href: "/gallery", active: false },
  { label: "RESUME", href: "/resume", active: false },
  { label: "PROJECTS", href: "/projects", active: true },
] as const;

const TITLE = "PROJECTS";
/* Letters start below their masks in the server HTML too, so a hard reload
   never flashes the title before the intro runs. */
const CHAR_HIDDEN = { transform: "translateY(115%)" } as const;

type ExitHref = "/" | "/about" | "/gallery" | "/resume";

export default function ProjectsPageClient() {
  const router = useRouter();
  const lenisRef = useSmoothScroll();
  const rootRef = useRef<HTMLDivElement>(null);
  const titleRef = useRef<HTMLHeadingElement>(null);
  const navWrapRef = useRef<HTMLDivElement>(null);
  const curtainRef = useRef<HTMLDivElement>(null);
  const wipeRef = useRef<HTMLDivElement>(null);
  const gridRef = useRef<HTMLDivElement>(null);
  const previewRef = useRef<PreviewHandle>(null);
  const caseRef = useRef<CaseStudyHandle>(null);
  const rowRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const exitTlRef = useRef<gsap.core.Timeline | null>(null);
  const exitingRef = useRef(false);
  const introTlRef = useRef<gsap.core.Timeline | null>(null);

  // Arriving under the previous page's curtain. Read in the browser only
  // (null on the server): use it in effects, never in markup.
  const [fromCover] = useState(() => takeIntroSource("projects-intro-source") === "covered");
  const [introDone, setIntroDone] = useState(false);
  const [exiting, setExiting] = useState(false);
  const [caseOpen, setCaseOpen] = useState(false);

  /* ── Intro ─────────────────────────────────────────────────────────── */
  useGSAP(
    () => {
      const root = rootRef.current!;
      const q = (s: string) => Array.from(root.querySelectorAll<HTMLElement>(s));
      const navInners = Array.from(
        navWrapRef.current?.querySelectorAll<HTMLElement>(".nav-mask-inner") ?? [],
      );
      const marker = navWrapRef.current?.querySelector<HTMLElement>(".nav-marker");

      gsap.set(navInners, { yPercent: 120 });
      if (marker) gsap.set(marker, { opacity: 0 });
      gsap.set(q("[data-line]"), { scaleX: 0 });
      gsap.set(q(".intro-rise"), { yPercent: 140 });
      gsap.set(q(".row-name"), { yPercent: 135 });
      gsap.set(q(".row-meta"), { autoAlpha: 0, y: 12 });
      gsap.set(gridRef.current, { opacity: 0 });

      const tl = gsap.timeline({
        onComplete: () => {
          gsap.set([...navInners, ...q(".intro-rise"), ...q(".row-name")], { clearProps: "transform" });
          setIntroDone(true);
        },
      });
      introTlRef.current = tl;

      let t = 0;
      if (fromCover && curtainRef.current) {
        gsap.set(curtainRef.current, { clipPath: CURTAIN_FULL });
        retractCurtain(tl, curtainRef.current, 0.1);
        t = 0.45;
      }

      tl.fromTo(
        q(".proj-char"),
        { y: 0, yPercent: 115, skewX: 12 },
        { yPercent: 0, skewX: 0, duration: 0.95, stagger: 0.05, ease: "expo.out" },
        t,
      )
        .to(gridRef.current, { opacity: 1, duration: 1.4, ease: "power1.inOut" }, t)
        .to(navInners, { yPercent: 0, duration: 0.62, stagger: 0.055, ease: "expo.out" }, t + 0.3);
      if (marker) tl.to(marker, { opacity: 1, duration: 0.4, ease: "power2.out" }, t + 0.3);
      tl.to(q("[data-line]"), { scaleX: 1, duration: 1.2, stagger: 0.06, ease: "expo.inOut" }, t + 0.15)
        .to(q(".intro-rise"), { yPercent: 0, duration: 0.8, stagger: 0.05, ease: "expo.out" }, t + 0.35)
        .to(q(".row-name"), { yPercent: 0, duration: 0.9, stagger: 0.07, ease: "expo.out" }, t + 0.45)
        .to(q(".row-meta"), { autoAlpha: 1, y: 0, duration: 0.6, stagger: 0.04, ease: "power3.out" }, t + 0.7);
    },
    { scope: rootRef, dependencies: [fromCover] },
  );

  /* Deep link: /projects#pindot opens that case study after the intro. */
  useEffect(() => {
    if (!introDone) return;
    const hash = window.location.hash.slice(1);
    if (!ALL_PROJECTS.some((p) => p.slug === hash)) return;
    // open() uses flushSync, which React refuses inside an effect: run it next frame.
    const id = requestAnimationFrame(() => caseRef.current?.open(hash));
    return () => cancelAnimationFrame(id);
  }, [introDone]);

  useEffect(() => () => {
    exitTlRef.current?.kill();
  }, []);

  /*
   * Projects → Home / About / Gallery. Visible content drops out, then the
   * black curtain rises. Home and the Gallery start covered and lift it
   * themselves; for About the curtain lifts here first, because About plays
   * its own bar-fill intro on white.
   */
  const runExit = (href: ExitHref, from: "header" | "footer" = "header", viaHistory = false) => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    const go = () => (viaHistory ? finishHistoryExit() : router.push(href));
    // An unfinished intro would clear the nav's transforms mid-exit.
    introTlRef.current?.kill();
    setExiting(true); // hands the title back from the shader to the DOM
    previewRef.current?.hide();
    router.prefetch(href);
    lenisRef.current?.stop();
    if (href === "/") setIntroSource("home-intro-source", "projects");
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
    const navInners = Array.from(
      navWrapRef.current?.querySelectorAll<HTMLElement>(".nav-mask-inner") ?? [],
    ).filter(inView);
    const marker = navWrapRef.current?.querySelector<HTMLElement>(".nav-marker");

    const tl = gsap.timeline({ defaults: { overwrite: "auto" }, onComplete: go });
    exitTlRef.current = tl;
    if (navInners.length) {
      tl.to(navInners, { yPercent: 130, skewX: 8, duration: 0.55, stagger: 0.04, ease: "power3.in" }, 0);
    }
    if (marker) tl.to(marker, { opacity: 0, duration: 0.3, ease: "power2.in" }, 0);
    const chars = q(".proj-char");
    if (chars.length) tl.to(chars, { yPercent: 130, skewX: 9, duration: 0.55, stagger: 0.03, ease: "power3.in" }, 0.02);
    const names = q(".row-name");
    if (names.length) tl.to(names, { yPercent: 135, duration: 0.5, stagger: 0.035, ease: "power3.in" }, 0.06);
    // Labels ("Selected work", group titles) drop back behind their masks.
    const rises = q(".intro-rise");
    if (rises.length) tl.to(rises, { yPercent: 140, duration: 0.5, stagger: 0.025, ease: "power3.in" }, 0.04);
    // Row details: number, kind, year, thumbnail, square.
    const metas = q(".row-meta");
    if (metas.length) tl.to(metas, { y: 14, autoAlpha: 0, duration: 0.4, stagger: 0.015, ease: "power2.in" }, 0.08);
    const rest = q("[data-exit]");
    if (rest.length) tl.to(rest, { y: 50, autoAlpha: 0, duration: 0.5, stagger: 0.03, ease: "power2.in" }, 0.08);
    const lines = q("[data-line]");
    if (lines.length) {
      tl.to(lines, { scaleX: 0, transformOrigin: "right center", duration: 0.7, stagger: 0.03, ease: "power3.inOut" }, 0.05);
    }
    tl.to(gridRef.current, { opacity: 0, duration: 0.5, ease: "power2.in" }, 0.05);
    // Back/Forward with a case study open: the curtain rises over it; it is
    // hidden with the page only once the screen is covered.
    const casePanel = root.querySelector<HTMLElement>("[role=dialog][aria-labelledby=cs-title]");
    const hidden = caseOpen && casePanel ? [root.querySelector("[data-content]"), casePanel] : root.querySelector("[data-content]");

    if (from === "footer" && wipeRef.current) {
      // The footer is black, so a black curtain would be invisible there:
      // a white panel names the destination first.
      playFooterWipe(tl, wipeRef.current, href, href === "/about" ? null : curtain, 0.18, "/projects");
      if (href === "/about") tl.set(hidden, { autoAlpha: 0 });
      return;
    }
    riseCurtain(tl, curtain, 0.62);
    if (href === "/about") {
      tl.set(hidden, { autoAlpha: 0 });
      retractCurtain(tl, curtain, "+=0.06");
    }
  };

  useHistoryExit((path) => {
    // Back/Forward between /projects and /projects#slug closes or reopens a case study.
    if (path === "/projects") {
      const hash = window.location.hash.slice(1);
      if (caseRef.current?.isOpen() && !hash) {
        caseRef.current.close(true);
        return true;
      }
      if (!caseRef.current?.isOpen() && ALL_PROJECTS.some((p) => p.slug === hash)) {
        previewRef.current?.hide();
        caseRef.current?.open(hash, null, "fill", true);
        return true;
      }
      return false;
    }
    if (path !== "/" && path !== "/about" && path !== "/gallery" && path !== "/resume") return false;
    if (exitingRef.current) return false;
    // The case study and the footer are black: use the white wipe over them.
    runExit(path, caseOpen || footerInView(rootRef.current) ? "footer" : "header", true);
    return true;
  });

  const handleNavClick = (item: { href: string }, event: React.MouseEvent<HTMLAnchorElement>) => {
    const href = item.href;
    if (href !== "/" && href !== "/about" && href !== "/gallery" && href !== "/resume") return; // others navigate normally
    event.preventDefault();
    runExit(href);
  };

  const openCase = (slug: string) => {
    previewRef.current?.hide();
    caseRef.current?.open(slug);
  };

  const onCaseOpenChange = (open: boolean) => {
    setCaseOpen(open);
    if (open) lenisRef.current?.stop();
    else lenisRef.current?.start();
  };

  const footerLink =
    "group flex items-end justify-between gap-6 border-t border-white/20 py-[clamp(1.25rem,4vh,2.5rem)] outline-none focus-visible:bg-white/5";

  return (
    <div
      ref={rootRef}
      className={`relative isolate min-h-svh bg-white text-black ${exiting ? "pointer-events-none" : ""}`}
    >
      <div
        ref={curtainRef}
        aria-hidden
        className="pointer-events-none fixed inset-0 z-120 bg-black will-change-[clip-path]"
        style={{ clipPath: CURTAIN_BELOW }}
      />
      <FooterWipe ref={wipeRef} />

      <div data-content inert={caseOpen}>
        {/* Faint pixel grid behind the header (same grid as About and the Gallery) */}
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

        {/* Header: same design as before */}
        <header className="relative px-3 pt-3 sm:px-6 sm:pt-5 md:px-8 md:pt-6 lg:px-10">
          <h1
            ref={titleRef}
            aria-label="Projects"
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
                <span className="proj-char inline-block" style={CHAR_HIDDEN}>
                  {ch}
                </span>
              </span>
            ))}
          </h1>
          {introDone && (
            <PixelShaderOverlay
              targetRef={titleRef as RefObject<HTMLElement>}
              charSelector=".proj-char"
              enabled={!exiting && !caseOpen}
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

        {/* Index */}
        <main className="px-3 pb-[clamp(5rem,14vh,10rem)] pt-6 sm:px-6 sm:pt-8 md:px-8 md:pt-10 lg:px-10">
          <div data-line className="mt-8 h-px origin-left bg-black/35 sm:mt-10 md:mt-12" />
          <div className="flex items-start justify-between gap-6 pt-4 text-[0.62rem] font-medium uppercase leading-none tracking-[-0.035em] text-[#979797] sm:text-xs md:text-sm">
            <p className="-my-[0.2em] inline-block overflow-hidden py-[0.2em]">
              <span className="intro-rise inline-block">({pad2(ALL_PROJECTS.length)}) Selected work</span>
            </p>
            <p className="-my-[0.2em] hidden max-w-xs overflow-hidden py-[0.2em] text-right normal-case leading-snug tracking-[-0.03em] sm:block">
              <span className="intro-rise inline-block">
                Apps and websites I&apos;ve designed and built, for companies and on my own. Pick one to see the full story.
              </span>
            </p>
            <p className="-my-[0.2em] inline-block overflow-hidden py-[0.2em]">
              <span className="intro-rise inline-block">2025 — Present</span>
            </p>
          </div>

          {PROJECT_GROUPS.map((group) => (
            <section
              key={group.id}
              aria-labelledby={`group-${group.id}`}
              className="mt-[clamp(3rem,9vh,6.5rem)]"
            >
              <div className="flex items-end justify-between gap-4 pb-3 sm:pb-4">
                <h2
                  id={`group-${group.id}`}
                  className="-my-[0.14em] inline-block overflow-hidden py-[0.14em] text-[clamp(1.05rem,2vw,1.75rem)] font-semibold uppercase leading-none tracking-[-0.04em]"
                >
                  <span className="intro-rise inline-block">
                    <span className="text-[#979797]">({group.letter})</span> {group.title}
                  </span>
                </h2>
                <p className="-my-[0.2em] inline-block overflow-hidden py-[0.2em] text-[0.62rem] font-medium uppercase leading-none tracking-[-0.035em] text-[#979797] sm:text-xs md:text-sm">
                  <span className="intro-rise inline-block">
                    {group.note} — {pad2(group.projects.length)}
                  </span>
                </p>
              </div>
              <div data-line className="h-px origin-left bg-black" />

              <ul className="group/list" onPointerLeave={() => previewRef.current?.hide()}>
                {group.projects.map((p) => {
                  const n = ALL_PROJECTS.indexOf(p) + 1;
                  return (
                    <li key={p.slug} className="relative">
                      <button
                        ref={(el) => {
                          rowRefs.current[p.slug] = el;
                        }}
                        type="button"
                        aria-label={`${p.name}: ${p.kind}, ${p.year}. Open case study`}
                        onPointerEnter={(e) => {
                          if (e.pointerType === "mouse") previewRef.current?.show(p.slug, e.clientX, e.clientY);
                        }}
                        onClick={() => openCase(p.slug)}
                        className="group relative grid w-full grid-cols-[2rem_minmax(0,1fr)_auto] items-center gap-x-3 py-[clamp(0.85rem,2.2vh,1.6rem)] text-left outline-none sm:grid-cols-[3rem_minmax(0,1fr)_auto] lg:grid-cols-[4.5rem_minmax(0,1fr)_15rem_8rem_1.25rem] lg:gap-x-6"
                      >
                        <span className="row-meta self-start pt-[0.45em] text-[0.7rem] tabular-nums text-black/45 sm:text-sm">
                          {pad2(n)}
                        </span>
                        <span className="min-w-0">
                          <span className="-mb-[0.2em] flex overflow-hidden pb-[0.26em] text-[clamp(1.9rem,5.6vw,5.25rem)] leading-[0.95]">
                            <span className="row-name inline-flex max-w-full items-start gap-3 text-[clamp(1.9rem,5.6vw,5.25rem)] font-normal leading-[0.95] tracking-[-0.075em] transition-[color,translate] duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover/list:text-black/20 group-hover:translate-x-3 group-hover:text-black! group-focus-visible:translate-x-3 group-focus-visible:text-black! lg:group-hover:translate-x-5">
                              <span className="-mb-[0.2em] truncate pb-[0.2em]">{p.name}</span>
                              {p.current ? (
                                <span className="mt-[0.35em] inline-flex shrink-0 items-center gap-1.5 bg-black px-1.5 py-1 text-[0.55rem] font-semibold uppercase leading-none tracking-[-0.02em] text-white sm:text-[0.62rem]">
                                  <span className="relative flex h-1.5 w-1.5">
                                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-white/70" />
                                    <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-white" />
                                  </span>
                                  Now
                                </span>
                              ) : null}
                            </span>
                          </span>
                          {/* Phones and tablets: kind + year under the name */}
                          <span className="row-meta mt-1.5 block text-[0.65rem] uppercase tracking-[-0.035em] text-black/50 sm:text-xs lg:hidden">
                            {p.kind} · {p.year}
                          </span>
                        </span>
                        {/* Touch screens get a thumbnail instead of the hover preview */}
                        <span className="row-meta relative block h-12 w-16 overflow-hidden bg-black sm:h-16 sm:w-24 lg:hidden [@media(hover:hover)_and_(pointer:fine)]:hidden">
                          <Image src={p.images[0].src} alt="" fill sizes="96px" className="object-cover object-top" />
                        </span>
                        <span className="row-meta hidden text-sm leading-snug tracking-[-0.03em] text-black/55 lg:block">
                          {p.kind}
                        </span>
                        <span className="row-meta hidden text-sm tabular-nums tracking-[-0.03em] text-black/55 lg:block">
                          {p.year}
                        </span>
                        <span
                          aria-hidden
                          className="row-meta hidden h-2.5 w-2.5 justify-self-end bg-black transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-135 lg:block"
                        />
                        {/* Underline that draws in on hover */}
                        <span
                          aria-hidden
                          className="absolute inset-x-0 bottom-0 h-px origin-right scale-x-0 bg-black transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:origin-left group-hover:scale-x-100 group-focus-visible:scale-x-100"
                        />
                      </button>
                      <div data-line className="h-px origin-left bg-black/15" />
                    </li>
                  );
                })}
              </ul>
            </section>
          ))}
        </main>

        {/* Closing band */}
        <footer className="bg-black text-white">
          <div className="px-3 pb-6 pt-[clamp(3.5rem,10vh,7rem)] sm:px-6 md:px-8 lg:px-10">
            <p data-exit className="text-[0.62rem] font-medium uppercase tracking-[-0.035em] text-white/45 sm:text-xs md:text-sm">
              (Keep exploring)
            </p>
            <nav aria-label="More pages" className="mt-6 border-b border-white/20" data-exit>
              {(
                [
                  ["/about", "Francis Oliver", "Who's behind the work"],
                  ["/gallery", ".Gallery", "Sky shots, off the clock"],
                  ["/resume", "Resume", "Experience, skills & education"],
                ] as const
              ).map(([href, label, note]) => (
                <Link
                  key={href}
                  href={href}
                  onClick={(e) => {
                    e.preventDefault();
                    runExit(href, "footer");
                  }}
                  className={footerLink}
                >
                  <span className="text-[clamp(2.25rem,8vw,7.5rem)] font-semibold uppercase leading-[0.85] tracking-[-0.06em] transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-4">
                    {label}
                  </span>
                  <span className="mb-[0.4em] hidden text-right text-xs uppercase tracking-[-0.035em] text-white/50 transition-colors duration-300 group-hover:text-white sm:block md:text-sm">
                    {note} ↗
                  </span>
                </Link>
              ))}
            </nav>
            <div
              data-exit
              className="mt-6 flex items-center justify-between text-[0.62rem] font-medium uppercase leading-none tracking-[-0.035em] sm:text-xs md:text-sm"
            >
              <Link
                href="/"
                onClick={(e) => {
                  e.preventDefault();
                  runExit("/", "footer");
                }}
                className="text-white/60 transition-colors duration-300 hover:text-white"
              >
                Home
              </Link>
              <button
                type="button"
                className="group uppercase text-white/60 transition-colors duration-300 hover:text-white"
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
        </footer>
      </div>

      <HoverPreview ref={previewRef} />
      <CaseStudy
        ref={caseRef}
        onOpenChange={onCaseOpenChange}
        getReturnFocus={(slug) => rowRefs.current[slug]}
        pushHistory
      />
    </div>
  );
}
