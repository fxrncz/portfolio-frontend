"use client";

import Image from "next/image";
import { Fragment, useEffect, useImperativeHandle, useRef, useState, type Ref } from "react";
import { flushSync } from "react-dom";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { useGSAP } from "@gsap/react";
import { ALL_PROJECTS, groupOf, pad2, type Project, type ProjectImage } from "./projects";

gsap.registerPlugin(useGSAP, ScrollTrigger);

/**
 * `origin`: open out of this element (the panel grows from its box and
 * shrinks back into it on close) instead of rising from the bottom.
 */
export type CaseStudyHandle = {
  /** `fromHistory`: Back/Forward already set the URL; don't touch history. */
  open: (slug: string, origin?: HTMLElement | null, mode?: OpenMode, fromHistory?: boolean) => void;
  close: (fromHistory?: boolean) => void;
  isOpen: () => boolean;
};
/**
 * fill: black ink fills the origin's box, then the box opens to full screen.
 * pour: the origin (a black band at the top) pours down the screen like
 * liquid, drips first; closing draws it back up into the band.
 */
export type OpenMode = "fill" | "pour";

type Props = {
  ref?: Ref<CaseStudyHandle>;
  /** Called when the panel starts opening / has fully closed. */
  onOpenChange: (open: boolean) => void;
  /** Index row to focus after closing. */
  getReturnFocus: (slug: string) => HTMLElement | null;
  /** Close button text. */
  closeLabel?: string;
  /**
   * Opening adds a history entry (#slug), so Back/Forward close and reopen
   * the case study. The page's popstate handler must then call
   * `close(true)` / `open(..., true)`; the close button goes back in history.
   */
  pushHistory?: boolean;
};

const HIDDEN = "inset(100% 0% 0% 0%)";
const SHOWN = "inset(0% 0% 0% 0%)";
const GONE_UP = "inset(0% 0% 100% 0%)";

/**
 * Clip-path that shows only `el`'s box (kept on screen), in px. `fill` 0
 * is an empty sliver at the box's bottom edge, 1 the whole box.
 */
function boxClip(el: HTMLElement, fill = 1) {
  const r = el.getBoundingClientRect();
  const w = window.innerWidth;
  const h = window.innerHeight;
  const bottom = Math.max(Math.min(r.bottom, h), 2);
  const top = Math.min(Math.max(r.top, 0), bottom - 2);
  const t = bottom - (bottom - top) * fill;
  return `inset(${t}px ${Math.max(w - r.right, 0)}px ${h - bottom}px ${Math.max(r.left, 0)}px)`;
}
const FULL_PX = "inset(0px 0px 0px 0px)";

type Drip = { x: number; w: number; d: number };
/** Liquid edge: the band's bottom at `p` (0 band .. 1 past the screen), with drips. */
function pourClip(p: number, seam: number, drips: Drip[]) {
  const w = window.innerWidth;
  const h = window.innerHeight;
  const lead = Math.max(...drips.map((d) => d.d));
  const base = seam + p * (h + lead + 20 - seam);
  const swell = Math.sin(Math.PI * Math.min(p * 1.15, 1)); // drips grow, then merge
  const pts = ["0px 0px", `${w}px 0px`];
  const n = 48;
  for (let i = n; i >= 0; i--) {
    const x = (i / n) * w;
    let y = base + Math.sin(x * 0.012 + p * 6) * 6 * swell;
    for (const d of drips) y += d.d * swell * Math.exp(-(((x - d.x) / d.w) ** 2));
    pts.push(`${x.toFixed(1)}px ${y.toFixed(1)}px`);
  }
  return `polygon(${pts.join(",")})`;
}

const hostOf = (href: string) => href.replace(/^https?:\/\//, "").replace(/\/$/, "");

/** Browser-window frame for website screenshots. */
function BrowserFrame({ image, url, priority }: { image: ProjectImage; url: string; priority?: boolean }) {
  return (
    <div className="cs-frame overflow-hidden bg-neutral-900 ring-1 ring-white/10">
      <div className="flex items-center gap-1.5 border-b border-white/10 px-3 py-2 sm:px-4 sm:py-2.5">
        <span className="h-2 w-2 rounded-full bg-white/20" />
        <span className="h-2 w-2 rounded-full bg-white/20" />
        <span className="h-2 w-2 rounded-full bg-white/20" />
        <span className="ml-3 truncate text-[0.6rem] tracking-[-0.02em] text-white/40 sm:text-xs">{url}</span>
      </div>
      <div className="relative overflow-hidden" style={{ aspectRatio: `${image.width} / ${image.height}` }}>
        <div className="cs-parallax absolute inset-x-0 -top-[6%] -bottom-[6%]">
          <Image
            src={image.src}
            alt={image.alt}
            fill
            sizes="(max-width: 1023px) 94vw, 80vw"
            quality={92}
            priority={priority}
            className="object-cover object-top"
          />
        </div>
      </div>
    </div>
  );
}

/** Phone frame for the mobile app's screens. */
function PhoneFrame({ image, priority }: { image: ProjectImage; priority?: boolean }) {
  return (
    <div className="cs-frame overflow-hidden rounded-[clamp(1.4rem,3.2vw,2.6rem)] bg-neutral-800 p-[clamp(5px,0.7vw,9px)] ring-1 ring-white/10">
      <div
        className="relative overflow-hidden rounded-[clamp(1.1rem,2.7vw,2.2rem)]"
        style={{ aspectRatio: `${image.width} / ${image.height}` }}
      >
        <Image
          src={image.src}
          alt={image.alt}
          fill
          sizes="(max-width: 767px) 30vw, 24vw"
          quality={92}
          priority={priority}
          className="object-cover"
        />
      </div>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return (
    <p className="text-[0.62rem] font-medium uppercase tracking-[-0.035em] text-white/45 sm:text-xs md:text-sm">
      {children}
    </p>
  );
}

/** Case-study body for one project. Keyed by slug, so switching remounts it. */
function Body({ project, onNext, next }: { project: Project; onNext: () => void; next: Project }) {
  const group = groupOf(project.slug);
  const indexInGroup = group.projects.findIndex((p) => p.slug === project.slug);
  const [hero, ...rest] = project.images;
  const pageUrl = project.links.find((l) => !l.href.includes("github.com"))?.href;
  const url = pageUrl ? hostOf(pageUrl) : project.slug;
  const px = "px-4 sm:px-6 md:px-8 lg:px-10";

  return (
    <>
      {/* Hero */}
      <header className={`${px} pt-[clamp(1.5rem,9vh,7rem)]`}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
          <p className="inline-block overflow-hidden">
            <span className="cs-rise inline-block text-[0.62rem] font-medium uppercase tracking-[-0.035em] text-white/55 sm:text-xs md:text-sm">
              ({group.letter}.{pad2(indexInGroup + 1)}) — {project.kind}
            </span>
          </p>
          {project.current ? (
            <p className="inline-block overflow-hidden">
              <span className="cs-rise inline-flex items-center gap-2 bg-white px-2 py-1 text-[0.6rem] font-semibold uppercase tracking-[-0.02em] text-black sm:text-xs">
                <span className="relative flex h-1.5 w-1.5">
                  <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-black/60" />
                  <span className="relative inline-flex h-1.5 w-1.5 rounded-full bg-black" />
                </span>
                Current work
              </span>
            </p>
          ) : null}
        </div>

        <h2
          id="cs-title"
          aria-label={project.name}
          className="mt-4 text-[clamp(2.75rem,11.5vw,11rem)] font-semibold uppercase leading-[0.82] tracking-[-0.06em] sm:mt-6"
        >
          {project.name.split(" ").map((word, w, words) => (
            <Fragment key={w}>
              <span aria-hidden className="inline-block whitespace-nowrap">
                {[...word].map((ch, i) => (
                  <span
                    key={i}
                    className="inline-block overflow-hidden"
                    style={{ verticalAlign: "bottom", padding: "0.06em 0.06em 0.02em", margin: "-0.06em -0.06em -0.02em" }}
                  >
                    <span className="cs-char inline-block">{ch}</span>
                  </span>
                ))}
              </span>
              {w < words.length - 1 ? " " : null}
            </Fragment>
          ))}
        </h2>

        <p className="cs-fade mt-6 max-w-4xl text-[clamp(1.15rem,2.2vw,2rem)] leading-[1.15] tracking-[-0.045em] text-white/85 sm:mt-8">
          {project.summary}
        </p>

        <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-6 border-t border-white/20 pt-5 sm:mt-14 lg:grid-cols-4">
          {[
            ["Role", project.role],
            ["Timeline", project.timeline],
            ["Platform", project.platform],
          ].map(([k, v]) => (
            <div key={k} className="cs-fade">
              <dt className="text-[0.62rem] font-medium uppercase tracking-[-0.035em] text-white/45 sm:text-xs">{k}</dt>
              <dd className="mt-2 text-sm leading-snug tracking-[-0.03em] sm:text-base">{v}</dd>
            </div>
          ))}
          <div className="cs-fade">
            <dt className="text-[0.62rem] font-medium uppercase tracking-[-0.035em] text-white/45 sm:text-xs">Links</dt>
            <dd className="mt-2 flex flex-col items-start gap-1.5 text-sm tracking-[-0.03em] sm:text-base">
              {project.links.map((l) => (
                <a
                  key={l.href}
                  href={l.href}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="group/link relative inline-flex items-center gap-1.5 after:absolute after:-bottom-0.5 after:left-0 after:h-px after:w-full after:origin-right after:scale-x-0 after:bg-white after:transition-transform after:duration-300 hover:after:origin-left hover:after:scale-x-100"
                >
                  [ {l.label}
                  <span aria-hidden className="inline-block transition-transform duration-300 group-hover/link:-translate-y-0.5 group-hover/link:translate-x-0.5">
                    ↗
                  </span>{" "}
                  ]
                  <span className="sr-only">(opens in a new tab)</span>
                </a>
              ))}
            </dd>
          </div>
        </dl>
      </header>

      {/* Hero media */}
      <section className={`${px} mt-[clamp(3rem,10vh,7rem)]`}>
        {project.device === "phone" ? (
          <div className="cs-phones mx-auto grid max-w-5xl grid-cols-3 items-start gap-[clamp(0.75rem,3vw,3rem)]">
            {project.images.map((img, i) => (
              <div key={img.src} className={`cs-media ${i === 1 ? "translate-y-[12%]" : ""}`} data-drift={i === 1 ? 10 : 4}>
                <PhoneFrame image={img} priority={i === 0} />
              </div>
            ))}
          </div>
        ) : (
          <div className="cs-media">
            <BrowserFrame image={hero} url={url} priority />
          </div>
        )}
      </section>

      {/* Overview */}
      <section className={`${px} mt-[clamp(5rem,16vh,11rem)] grid gap-6 lg:grid-cols-[minmax(12rem,1fr)_minmax(0,3fr)] lg:gap-8`}>
        <SectionLabel>(Overview)</SectionLabel>
        <div className="flex flex-col gap-[1em] text-[clamp(1.25rem,2.6vw,2.5rem)] leading-[1.18] tracking-[-0.05em]">
          {project.description.map((para, i) => (
            <p key={i} className="cs-scrub">
              {para.split(" ").map((word, j) => (
                <Fragment key={j}>
                  <span className="cs-word">{word}</span>{" "}
                </Fragment>
              ))}
            </p>
          ))}
        </div>
      </section>

      {/* Highlights */}
      <section className={`${px} mt-[clamp(5rem,14vh,9rem)] grid gap-6 lg:grid-cols-[minmax(12rem,1fr)_minmax(0,3fr)] lg:gap-8`}>
        <SectionLabel>(What it does)</SectionLabel>
        <ol className="border-b border-white/15">
          {project.highlights.map((h, i) => (
            <li
              key={i}
              className="cs-row grid grid-cols-[2.5rem_minmax(0,1fr)] gap-4 border-t border-white/15 py-4 text-[clamp(1rem,1.5vw,1.35rem)] leading-snug tracking-[-0.035em] sm:grid-cols-[4rem_minmax(0,1fr)] sm:py-5"
            >
              <span className="tabular-nums text-white/40">{pad2(i + 1)}</span>
              <span className="text-white/90">{h}</span>
            </li>
          ))}
        </ol>
      </section>

      {/* Stack */}
      <section className={`${px} mt-[clamp(5rem,14vh,9rem)] grid gap-6 lg:grid-cols-[minmax(12rem,1fr)_minmax(0,3fr)] lg:gap-8`}>
        <SectionLabel>(Built with)</SectionLabel>
        <ul className="cs-stack flex flex-wrap gap-x-[0.6em] gap-y-[0.3em] text-[clamp(1.4rem,3.4vw,3.25rem)] font-medium leading-none tracking-[-0.06em]">
          {project.stack.map((t) => (
            <li key={t} className="-my-[0.14em] inline-block overflow-hidden py-[0.18em]">
              <span className="cs-chip inline-block whitespace-nowrap">
                <span className="text-white/35">[</span>
                {t}
                <span className="text-white/35">]</span>
              </span>
            </li>
          ))}
        </ul>
      </section>

      {/* More screens (websites) */}
      {project.device === "web" && rest.length ? (
        <section className={`${px} mt-[clamp(5rem,14vh,9rem)]`}>
          <SectionLabel>(Screens)</SectionLabel>
          <div className="mt-6 grid gap-[clamp(1rem,3vw,2.5rem)] md:grid-cols-12">
            {rest.map((img, i) => {
              // Editorial rhythm: wide, then two offset halves, then wide again.
              const layout = [
                "md:col-span-10 md:col-start-3",
                "md:col-span-6",
                "md:col-span-6 md:mt-[18%]",
              ][i % 3];
              return (
                <div key={img.src} className={`cs-media ${layout}`}>
                  <BrowserFrame image={img} url={url} />
                </div>
              );
            })}
          </div>
        </section>
      ) : null}

      {/* Next project */}
      <section className="mt-[clamp(6rem,18vh,12rem)] border-t border-white/20">
        <button
          type="button"
          onClick={onNext}
          className={`${px} group block w-full py-[clamp(2.5rem,9vh,6rem)] text-left outline-none focus-visible:bg-white/5`}
        >
          <span className="text-[0.62rem] font-medium uppercase tracking-[-0.035em] text-white/45 sm:text-xs md:text-sm">
            Next project — {next.kind}
          </span>
          <span className="mt-3 flex items-end justify-between gap-6">
            <span className="text-[clamp(2.5rem,9vw,8.5rem)] font-semibold uppercase leading-[0.85] tracking-[-0.06em] transition-transform duration-700 ease-[cubic-bezier(0.16,1,0.3,1)] group-hover:translate-x-4">
              {next.name}
            </span>
            <span
              aria-hidden
              className="mb-[0.6em] h-[clamp(0.9rem,2vw,1.75rem)] w-[clamp(0.9rem,2vw,1.75rem)] shrink-0 bg-white transition-transform duration-700 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:rotate-135"
            />
          </span>
        </button>
      </section>
    </>
  );
}

/**
 * Full-screen case study over the index. Opens with the site's black curtain
 * rising from the bottom, then the title letters, details and screens rise in.
 * Inside, the overview lights up word by word as you scroll, and screens
 * reveal and drift. "Next project" swaps the content in place; closing lifts
 * the curtain away upward.
 */
export default function CaseStudy({
  ref,
  onOpenChange,
  getReturnFocus,
  closeLabel = "All projects",
  pushHistory = false,
}: Props) {
  const [slug, setSlug] = useState<string | null>(null);
  const slugRef = useRef<string | null>(null);
  const busyRef = useRef(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const bodyRef = useRef<HTMLDivElement>(null);
  const closeBtnRef = useRef<HTMLButtonElement>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const originRef = useRef<HTMLElement | null>(null);
  const modeRef = useRef<OpenMode>("fill");
  const pushedRef = useRef(false);
  const openingRef = useRef(false);
  const dripsRef = useRef<Drip[]>([]);

  const project = slug ? ALL_PROJECTS.find((p) => p.slug === slug) ?? null : null;
  const index = project ? ALL_PROJECTS.indexOf(project) : 0;
  const next = ALL_PROJECTS[(index + 1) % ALL_PROJECTS.length];
  const group = project ? groupOf(project.slug) : null;

  /** Intro for the body that is currently mounted. */
  const playBodyIn = (tl: gsap.core.Timeline, at: number) => {
    const body = bodyRef.current;
    if (!body) return;
    const q = (s: string) => body.querySelectorAll<HTMLElement>(s);
    tl.fromTo(q(".cs-rise"), { yPercent: 120 }, { yPercent: 0, duration: 0.7, stagger: 0.06, ease: "expo.out" }, at)
      .fromTo(
        q(".cs-char"),
        { yPercent: 115, skewX: 10 },
        { yPercent: 0, skewX: 0, duration: 1, stagger: 0.035, ease: "expo.out" },
        at + 0.05,
      )
      .fromTo(q(".cs-fade"), { y: 28, autoAlpha: 0 }, { y: 0, autoAlpha: 1, duration: 0.8, stagger: 0.06, ease: "power3.out" }, at + 0.35);
    if (!body.querySelector(".cs-phones")) {
      // Website hero screenshot rises out of its frame.
      tl.fromTo(q(".cs-media")[0], { clipPath: HIDDEN }, { clipPath: SHOWN, duration: 1.2, ease: "expo.inOut" }, at + 0.3);
    } else {
      tl.fromTo(
        q(".cs-phones .cs-media"),
        { yPercent: 25, autoAlpha: 0 },
        { yPercent: 0, autoAlpha: 1, duration: 1.2, stagger: 0.1, ease: "expo.out" },
        at + 0.35,
      );
    }
  };

  /* Scroll-driven details inside the panel (rebuilt for each project). */
  useGSAP(
    () => {
      const panel = panelRef.current;
      const body = bodyRef.current;
      if (!slug || !panel || !body) return;
      const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const st = { scroller: panel };

      // Overview: each word brightens as it scrolls through the screen.
      body.querySelectorAll<HTMLElement>(".cs-scrub").forEach((p) => {
        gsap.fromTo(
          p.querySelectorAll(".cs-word"),
          { opacity: 0.16 },
          {
            opacity: 1,
            stagger: 0.08,
            ease: "none",
            scrollTrigger: { ...st, trigger: p, start: "top 85%", end: "bottom 50%", scrub: reduce ? false : 0.6 },
          },
        );
      });

      // Screens after the first rise out of their frames.
      const media = Array.from(body.querySelectorAll<HTMLElement>(".cs-media"));
      const phone = !!body.querySelector(".cs-phones");
      media.slice(phone ? media.length : 1).forEach((el) => {
        gsap.fromTo(
          el,
          { clipPath: HIDDEN },
          {
            clipPath: SHOWN,
            duration: 1.2,
            ease: "expo.inOut",
            scrollTrigger: { ...st, trigger: el, start: "top 88%", once: true },
          },
        );
      });

      if (!reduce) {
        // Screenshots drift inside their frames.
        body.querySelectorAll<HTMLElement>(".cs-parallax").forEach((el) => {
          gsap.fromTo(
            el,
            { yPercent: -5 },
            {
              yPercent: 5,
              ease: "none",
              scrollTrigger: { ...st, trigger: el.parentElement!, start: "top bottom", end: "bottom top", scrub: true },
            },
          );
        });
        // Phones float at different speeds.
        if (phone) {
          body.querySelectorAll<HTMLElement>(".cs-phones .cs-media").forEach((el) => {
            const d = Number(el.dataset.drift ?? 4);
            gsap.to(el.firstElementChild, {
              yPercent: -d,
              ease: "none",
              scrollTrigger: { ...st, trigger: el, start: "top bottom", end: "bottom top", scrub: true },
            });
          });
        }
      }

      // Highlights and stack rise in as they arrive.
      body.querySelectorAll<HTMLElement>(".cs-row").forEach((row) => {
        gsap.fromTo(
          row,
          { y: 30, autoAlpha: 0 },
          { y: 0, autoAlpha: 1, duration: 0.8, ease: "power3.out", scrollTrigger: { ...st, trigger: row, start: "top 92%", once: true } },
        );
      });
      const stack = body.querySelector<HTMLElement>(".cs-stack");
      if (stack) {
        gsap.fromTo(
          stack.querySelectorAll(".cs-chip"),
          { yPercent: 135 },
          {
            yPercent: 0,
            duration: 0.8,
            stagger: 0.05,
            ease: "expo.out",
            scrollTrigger: { ...st, trigger: stack, start: "top 88%", once: true },
          },
        );
      }
    },
    { dependencies: [slug], scope: bodyRef, revertOnUpdate: true },
  );

  const open = (s: string, origin?: HTMLElement | null, mode: OpenMode = "fill", fromHistory = false) => {
    const panel = panelRef.current;
    if (!panel || busyRef.current || slugRef.current) return;
    busyRef.current = true;
    openingRef.current = true;
    slugRef.current = s;
    originRef.current = origin ?? null;
    modeRef.current = mode;
    flushSync(() => setSlug(s));
    onOpenChange(true);
    if (fromHistory) pushedRef.current = pushHistory;
    // A deep link (/#slug) already has its own entry: pushing would make Close land on the same URL.
    else if (pushHistory && window.location.hash !== `#${s}`) {
      window.history.pushState(null, "", `#${s}`);
      pushedRef.current = true;
    } else {
      pushedRef.current = false;
      window.history.replaceState(null, "", `#${s}`);
    }
    panel.scrollTop = 0;

    const parts = panel.querySelectorAll<HTMLElement>(".cs-bar");
    tlRef.current?.kill();
    const tl = gsap.timeline({
      onComplete: () => {
        busyRef.current = false;
        openingRef.current = false;
        closeBtnRef.current?.focus({ preventScroll: true });
        ScrollTrigger.refresh();
      },
    });
    tlRef.current = tl;
    gsap.set(parts, { yPercent: -140 });
    if (origin && mode === "pour") {
      const w = window.innerWidth;
      dripsRef.current = Array.from({ length: 4 }, (_, i) => ({
        x: w * (0.12 + i * 0.25 + (Math.random() - 0.5) * 0.12),
        w: 30 + Math.random() * 70,
        d: 60 + Math.random() * 140,
      }));
      const seam = origin.getBoundingClientRect().bottom;
      const st = { p: 0 };
      const draw = () => {
        panel.style.clipPath = pourClip(st.p, seam, dripsRef.current);
      };
      draw();
      gsap.set(panel, { autoAlpha: 1 });
      tl.to(st, { p: 1, duration: 1.25, ease: "power3.inOut", onUpdate: draw })
        .set(panel, { clipPath: FULL_PX })
        .to(parts, { yPercent: 0, duration: 0.6, stagger: 0.05, ease: "expo.out" }, 1.0);
      playBodyIn(tl, 0.85);
      return;
    }
    if (origin) {
      // Grow out of the card that was clicked: black ink fills the card
      // from its bottom edge, then the card opens out to the whole screen.
      gsap.set(panel, { autoAlpha: 1, clipPath: boxClip(origin, 0) });
      tl.to(panel, { clipPath: boxClip(origin), duration: 0.5, ease: "power3.inOut" })
        .to(panel, { clipPath: FULL_PX, duration: 1, ease: "expo.inOut" }, 0.42)
        .to(parts, { yPercent: 0, duration: 0.6, stagger: 0.05, ease: "expo.out" }, 1.05);
      playBodyIn(tl, 0.95);
      return;
    }
    gsap.set(panel, { autoAlpha: 1, clipPath: HIDDEN });
    tl.to(panel, {
      keyframes: [
        { clipPath: "inset(46% 0% 0% 0%)", duration: 0.55, ease: "power2.out" },
        { clipPath: SHOWN, duration: 0.5, ease: "power2.inOut" },
      ],
    });
    tl.to(parts, { yPercent: 0, duration: 0.6, stagger: 0.05, ease: "expo.out" }, 0.75);
    playBodyIn(tl, 0.7);
  };

  const close = (fromHistory = false) => {
    const panel = panelRef.current;
    const body = bodyRef.current;
    const current = slugRef.current;
    if (!panel || !body || !current) return;
    // Opened with its own history entry: go back, and let the page's
    // popstate handler call close(true).
    if (!fromHistory && pushedRef.current) {
      window.history.back();
      return;
    }
    // Closed while it is still opening: finish the opening at once, then close.
    if (busyRef.current && openingRef.current) tlRef.current?.progress(1);
    if (busyRef.current && !fromHistory) return;
    busyRef.current = true;
    pushedRef.current = false;
    if (!fromHistory) window.history.replaceState(null, "", window.location.pathname + window.location.search);

    tlRef.current?.kill();
    const tl = gsap.timeline({
      onComplete: () => {
        gsap.set(panel, { autoAlpha: 0, clipPath: HIDDEN });
        slugRef.current = null;
        setSlug(null);
        busyRef.current = false;
        onOpenChange(false);
        // The index is inert until the parent re-renders; focus after that.
        requestAnimationFrame(() => getReturnFocus(current)?.focus({ preventScroll: true }));
      },
    });
    tlRef.current = tl;
    tl.to(body, { y: -60, autoAlpha: 0, duration: 0.45, ease: "power2.in" }, 0).to(
      panel.querySelectorAll(".cs-bar"),
      { yPercent: -140, duration: 0.4, stagger: 0.04, ease: "power3.in" },
      0,
    );
    const origin = originRef.current;
    if (origin?.isConnected && modeRef.current === "pour") {
      // Drawn back up into the band it poured from; the band is black too,
      // so the panel can simply go once it is there.
      const seam = origin.getBoundingClientRect().bottom;
      const st = { p: 1 };
      tl.to(
        st,
        {
          p: 0,
          duration: 1.05,
          ease: "power3.inOut",
          onUpdate: () => {
            panel.style.clipPath = pourClip(st.p, seam, dripsRef.current);
          },
        },
        0.2,
      );
    } else if (origin?.isConnected) {
      // Shrink back into the card it came from, then let it go.
      tl.fromTo(panel, { clipPath: FULL_PX }, { clipPath: boxClip(origin), duration: 0.95, ease: "expo.inOut" }, 0.2).to(
        panel,
        { autoAlpha: 0, duration: 0.35, ease: "power2.inOut" },
        "-=0.12",
      );
    } else {
      tl.to(panel, { clipPath: GONE_UP, duration: 0.85, ease: "expo.inOut" }, 0.25);
    }
    tl.set(body, { clearProps: "transform,opacity,visibility" });
  };

  /** Swap to another project inside the open panel. */
  const goTo = (s: string) => {
    const panel = panelRef.current;
    const body = bodyRef.current;
    if (!panel || !body || busyRef.current || !slugRef.current || s === slugRef.current) return;
    busyRef.current = true;
    tlRef.current?.kill();
    tlRef.current = gsap.timeline().to(body, {
      y: -50,
      autoAlpha: 0,
      duration: 0.45,
      ease: "power2.in",
      onComplete: () => {
        slugRef.current = s;
        flushSync(() => setSlug(s));
        window.history.replaceState(null, "", `#${s}`);
        panel.scrollTop = 0;
        gsap.set(body, { y: 0, autoAlpha: 1 });
        const tlIn = gsap.timeline({
          onComplete: () => {
            busyRef.current = false;
            ScrollTrigger.refresh();
          },
        });
        tlRef.current = tlIn;
        playBodyIn(tlIn, 0);
      },
    });
  };

  useImperativeHandle(ref, () => ({ open, close, isOpen: () => !!slugRef.current }));

  // Esc closes, → next project, Tab stays inside the dialog.
  useEffect(() => {
    if (!slug) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        e.preventDefault();
        close();
      } else if (e.key === "Tab") {
        const f = panelRef.current?.querySelectorAll<HTMLElement>("button, a[href]");
        if (!f?.length) return;
        const first = f[0];
        const last = f[f.length - 1];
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
    // close only reads refs, so the listener never goes stale.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug]);

  useEffect(() => () => {
    tlRef.current?.kill();
  }, []);

  const barBtn =
    "-my-[0.2em] inline-block overflow-hidden py-[0.2em] align-bottom text-[0.62rem] font-medium uppercase leading-none tracking-[-0.035em] text-white/70 transition-colors duration-300 hover:text-white focus-visible:text-white focus-visible:outline-none sm:text-xs md:text-sm";

  return (
    <div
      ref={panelRef}
      role="dialog"
      aria-modal="true"
      aria-labelledby="cs-title"
      aria-hidden={!slug}
      inert={!slug}
      data-lenis-prevent
      className="invisible fixed inset-0 z-90 overflow-y-auto overscroll-contain bg-black text-white opacity-0"
      style={{ clipPath: HIDDEN }}
    >
      {/* Top bar */}
      <div className="sticky top-0 z-10 flex items-center justify-between gap-4 bg-linear-to-b from-black via-black/80 to-transparent px-4 pb-6 pt-4 sm:px-6 sm:pt-6 md:px-8 lg:px-10">
        <button ref={closeBtnRef} type="button" onClick={() => close()} className={barBtn}>
          <span className="cs-bar inline-flex items-center gap-2">← {closeLabel}</span>
        </button>
        {group && project ? (
          <p className="-my-[0.2em] hidden overflow-hidden py-[0.2em] text-[0.62rem] font-medium uppercase leading-none tracking-[-0.035em] text-white/45 sm:block sm:text-xs md:text-sm">
            <span className="cs-bar inline-block tabular-nums">
              ({group.letter}) {group.title} — {pad2(index + 1)} / {pad2(ALL_PROJECTS.length)}
            </span>
          </p>
        ) : null}
        <button type="button" onClick={() => goTo(next.slug)} className={barBtn}>
          <span className="cs-bar inline-flex items-center gap-2">
            Next <span aria-hidden className="h-2 w-2 rotate-45 bg-current" />
          </span>
        </button>
      </div>

      <div ref={bodyRef} className="pb-4">
        {project ? <Body key={project.slug} project={project} next={next} onNext={() => goTo(next.slug)} /> : null}
      </div>
    </div>
  );
}
