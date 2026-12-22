"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
} from "react";
import gsap from "gsap";
import HeroText from "./HeroText";
import { finishHistoryExit, useHistoryExit } from "@/lib/useHistoryExit";
import TalkButton from "./TalkButton";
import type { ContactHandle } from "./ContactSheet";
import PixelBubble, { type BubbleHandle } from "./PixelBubble";
import TopRightNav from "./TopRightNav";
import {
  COVERED_INTRO,
  riseCurtain,
  setIntroSource,
  takeIntroSource,
} from "@/lib/pageTransition";

const NAV_ITEMS = [
  { label: "HOME", href: "/", active: false },
  { label: "FRANCIS OLIVER", href: "/about", active: true },
  { label: ".GALLERY", href: "/gallery", active: false },
  { label: "RESUME", href: "/resume", active: false },
  { label: "PROJECTS", href: "/projects", active: false },
] as const;

const INTRO =
  "Hey, I'm Francis! I'm a full-stack developer working professionally across web and mobile, and I love building things that feel good to use: smooth, animated websites, iOS apps in React Native on Firebase and Google Cloud, and Spring Boot APIs that keep it all running. Thanks for stopping by! If you've got an idea you'd like to bring to life, I'd love to hear about it.";
const INTRO_WORDS = INTRO.split(" ");

const SOCIAL_LINKS = [
  { label: "INSTAGRAM", href: "https://www.instagram.com/il.ahown/", bubble: "instagram" },
  { label: "GITHUB", href: "https://github.com/fxrncz", bubble: "github" },
  { label: "LINKEDIN", href: "https://www.linkedin.com/in/fxrncz/", bubble: "linkedin" },
] as const;

const PROFILE_PHOTOS = [
  "/assets/profile1.webp",
  "/assets/profile2.webp",
  "/assets/profile3.webp",
] as const;

/* Photo stack poses by depth (0 = front). While hovered, the front photo
   leans right and the layers behind fan out to the left, ending with the
   black card; at rest everything is tucked behind the front photo. */
const STACK_HOVER = [
  { rotation: 4, xPercent: 7, yPercent: -3, scale: 1 },
  { rotation: -3, xPercent: -6, yPercent: -1, scale: 0.97 },
  { rotation: -7, xPercent: -11, yPercent: 1, scale: 0.94 },
  { rotation: -11, xPercent: -15, yPercent: 3, scale: 0.91 }, // black card
] as const;
const STACK_REST_FRONT = { rotation: 0, xPercent: 0, yPercent: 0, scale: 1 };
const STACK_REST_BACK = { rotation: 0, xPercent: 0, yPercent: 0, scale: 0.9 };

/** After top-left block starts; top-right nav tweens begin here (seconds). */
const NAV_INTRO_DELAY_AFTER_LEFT = 0.48;

export default function AboutPageClient() {
  const router = useRouter();
  const bottomBarFillRef = useRef<HTMLDivElement>(null);
  const heroWrapRef = useRef<HTMLDivElement>(null);
  const curtainRef = useRef<HTMLDivElement>(null);
  const exitTlRef = useRef<ReturnType<typeof gsap.timeline> | null>(null);
  const exitingRef = useRef(false);
  const [exiting, setExiting] = useState(false);
  const navWrapRef = useRef<HTMLDivElement>(null);
  const paraRef = useRef<HTMLParagraphElement>(null);
  const profileRef = useRef<HTMLDivElement>(null);
  const photoRefs = useRef<(HTMLDivElement | null)[]>([]);
  const blackCardRef = useRef<HTMLDivElement>(null);
  const stackOrderRef = useRef<number[]>([0, 1, 2]); // photo index by depth, 0 = front
  const stackHoverRef = useRef(false);
  const stackCyclingRef = useRef(false);
  const gridRef = useRef<HTMLDivElement>(null);
  const talkBtnRef = useRef<HTMLDivElement>(null);
  const talkRef = useRef<ContactHandle>(null);
  const bubbleRef = useRef<BubbleHandle>(null);
  const socialsRef = useRef<HTMLDivElement>(null);

  // Set by the landing page and the Gallery: play the full bar-fill intro.
  const [fromLanding] = useState<boolean>(
    () => takeIntroSource("about-intro-source") === "landing",
  );
  const [playHeroIntro, setPlayHeroIntro] = useState(false);
  const contentTlRef = useRef<ReturnType<typeof gsap.timeline> | null>(null);

  useLayoutEffect(() => {
    if (!fromLanding) return;

    const profile = profileRef.current;
    const para = paraRef.current;
    const navWrap = navWrapRef.current;
    const talkBtn = talkBtnRef.current;
    const socials = socialsRef.current;

    if (profile) gsap.set(profile, { clipPath: "inset(100% 100% 0% 0%)" });
    // Background grid starts invisible with its clear oval blown up past the
    // screen; the bar-fill timeline settles it in.
    if (gridRef.current) gsap.set(gridRef.current, { opacity: 0, "--k": 2.6 });

    if (para) {
      const inners = para.querySelectorAll<HTMLElement>(".para-inner");
      gsap.set(inners, { yPercent: 100 });
    }

    if (talkBtn) gsap.set(talkBtn, { autoAlpha: 0, y: 15 });

    if (socials) {
      const outers = socials.querySelectorAll<HTMLElement>(".social-outer");
      const inners = socials.querySelectorAll<HTMLElement>(".social-inner");
      gsap.set(outers, { overflow: "hidden" });
      gsap.set(inners, { yPercent: 120 });
    }

    if (navWrap) {
      const inners = navWrap.querySelectorAll<HTMLElement>(".nav-mask-inner");
      const marker = navWrap.querySelector<HTMLElement>(".nav-marker");
      gsap.set(inners, { yPercent: 120 });
      if (marker) gsap.set(marker, { opacity: 0 });
    }
  }, [fromLanding]);

  useLayoutEffect(() => {
    if (!fromLanding) return;
    const barFill = bottomBarFillRef.current;
    if (!barFill) return;

    gsap.set(barFill, {
      clipPath: "inset(100% 0% 0% 0%)",
      willChange: "clip-path",
    });

    const tl = gsap.timeline();
    // Grid fades in while the clear oval shrinks to its resting size, so the
    // lines grow in from the edges. Runs on its own clock (not chained), so it
    // overlaps the bar fill and the content reveal.
    const grid = gridRef.current;
    if (grid) {
      tl.to(grid, { opacity: 1, duration: 1.4, ease: "power1.inOut" }, 0.3);
      tl.to(grid, { "--k": 1, duration: 2.1, ease: "power3.inOut" }, 0.3);
    }
    tl.to(barFill, {
      clipPath: "inset(0% 0% 0% 0%)",
      duration: 1.02,
      ease: "power3.out",
    }, 0)
      // Pinned to the bar's end (1.02s), not the timeline's end: the grid
      // tweens above run longer and must not delay the hero intro.
      .set(barFill, { clearProps: "willChange,clipPath" }, 1.02)
      .call(() => {
        setPlayHeroIntro(true);
      }, undefined, 1.02);

    return () => {
      tl.kill();
    };
  }, [fromLanding]);

  const handleHeroIntroMidpoint = useCallback(() => {
    if (!fromLanding || exitingRef.current) return;

    contentTlRef.current?.kill();

    const profile = profileRef.current;
    const paraOuters =
      paraRef.current?.querySelectorAll<HTMLElement>(".para-outer");
    const paraInners =
      paraRef.current?.querySelectorAll<HTMLElement>(".para-inner");
    const navInners =
      navWrapRef.current?.querySelectorAll<HTMLElement>(".nav-mask-inner");
    const navMarker =
      navWrapRef.current?.querySelector<HTMLElement>(".nav-marker");
    const socialOuters =
      socialsRef.current?.querySelectorAll<HTMLElement>(".social-outer");
    const socialInners =
      socialsRef.current?.querySelectorAll<HTMLElement>(".social-inner");
    const talkBtn = talkBtnRef.current;

    if (paraOuters?.length) {
      gsap.set(paraOuters, {
        paddingTop: "0.1em",
        marginTop: "-0.1em",
        paddingBottom: "0.12em",
        marginBottom: "-0.12em",
      });
    }

    /* t=0 aligns with ~half of HeroText letter reveal (onIntroMidpoint). */
    const tl = gsap.timeline();
    contentTlRef.current = tl;
    const leftStart = 0;
    const navStart = NAV_INTRO_DELAY_AFTER_LEFT;

    if (profile) {
      tl.to(
        profile,
        {
          clipPath: "inset(0% 0% 0% 0%)",
          duration: 0.82,
          ease: "power3.out",
        },
        leftStart
      );
    }

    if (paraInners?.length) {
      tl.to(
        paraInners,
        {
          yPercent: 0,
          duration: 0.68,
          stagger: 0.012,
          ease: "expo.out",
        },
        leftStart
      );
    }

    if (talkBtn) {
      tl.to(
        talkBtn,
        {
          autoAlpha: 1,
          y: 0,
          duration: 0.55,
          ease: "power2.out",
        },
        leftStart
      );
    }

    if (socialInners?.length) {
      tl.to(
        socialInners,
        {
          yPercent: 0,
          duration: 0.58,
          stagger: 0.04,
          ease: "expo.out",
        },
        leftStart
      );
    }

    if (navInners?.length) {
      tl.to(
        navInners,
        {
          yPercent: 0,
          duration: 0.62,
          stagger: 0.055,
          ease: "expo.out",
        },
        navStart
      );
    }

    if (navMarker) {
      tl.to(
        navMarker,
        {
          opacity: 1,
          duration: 0.4,
          ease: "power2.out",
        },
        navStart
      );
    }

    tl.call(() => {
      if (paraOuters?.length) {
        gsap.set(paraOuters, {
          clearProps: "paddingTop,paddingBottom,marginTop,marginBottom",
        });
      }
      if (paraInners?.length) {
        gsap.set(paraInners, { clearProps: "transform,yPercent" });
      }
      if (socialOuters?.length) {
        gsap.set(socialOuters, { clearProps: "overflow" });
      }
      if (socialInners?.length) {
        gsap.set(socialInners, { clearProps: "transform,yPercent" });
      }
      if (navInners?.length) {
        gsap.set(navInners, { clearProps: "transform,yPercent" });
      }
      if (profile) {
        gsap.set(profile, { clearProps: "clipPath" });
      }
    });
  }, [fromLanding]);

  useEffect(() => {
    return () => {
      contentTlRef.current?.kill();
      contentTlRef.current = null;
      exitTlRef.current?.kill();
    };
  }, []);

  /*
   * About → Home / Gallery / Projects. Mirrors the landing page's exit to About, beat for
   * beat: text masks drop out, the photo retracts upward, then a black curtain
   * rises from the bottom in two steps. The next page starts fully black and
   * retracts that curtain upward, so the two halves read as one transition.
   */
  const runExit = (href: "/" | "/gallery" | "/projects" | "/resume", viaHistory = false) => {
    if (exitingRef.current) return;
    exitingRef.current = true;
    talkRef.current?.dismiss();
    bubbleRef.current?.hide(true);
    const go = () => (viaHistory ? finishHistoryExit() : router.push(href));
    setExiting(true); // also hands the hero heading back from the shader to the DOM
    router.prefetch(href);
    if (href === "/") setIntroSource("home-intro-source", "about");
    else setIntroSource(COVERED_INTRO[href], "covered");

    contentTlRef.current?.kill();
    const curtain = curtainRef.current;
    if (!curtain) {
      go();
      return;
    }

    const q = <T extends HTMLElement>(root: HTMLElement | null, sel: string) =>
      root ? Array.from(root.querySelectorAll<T>(sel)) : [];
    const navInners = q(navWrapRef.current, ".nav-mask-inner");
    const navMarker = q(navWrapRef.current, ".nav-marker");
    const paraInners = q(paraRef.current, ".para-inner");
    const socialOuters = q(socialsRef.current, ".social-outer");
    const socialInners = q(socialsRef.current, ".social-inner");
    const heroOuters = q(heroWrapRef.current, ".char-outer");
    const heroInners = q(heroWrapRef.current, ".char-inner");
    const profile = profileRef.current;
    const talkBtn = talkBtnRef.current;

    // Re-arm the masks the intro opened up after it finished.
    gsap.set([...socialOuters, ...heroOuters], { overflow: "hidden" });

    const tl = gsap.timeline({
      defaults: { overwrite: "auto" },
      onComplete: go,
    });
    exitTlRef.current = tl;

    if (navInners.length) {
      tl.to(navInners, { yPercent: 130, skewX: 8, duration: 0.55, stagger: 0.04, ease: "power3.in" }, 0);
    }
    if (navMarker.length) tl.to(navMarker, { opacity: 0, duration: 0.3, ease: "power2.in" }, 0);
    if (gridRef.current) tl.to(gridRef.current, { opacity: 0, duration: 0.5, ease: "power2.in" }, 0.05);
    if (talkBtn) tl.to(talkBtn, { y: 70, autoAlpha: 0, duration: 0.6, ease: "power2.inOut" }, 0);
    if (socialInners.length) {
      tl.to(socialInners, { yPercent: 130, duration: 0.5, stagger: 0.03, ease: "power3.in" }, 0.02);
    }
    if (heroInners.length) {
      tl.to(heroInners, { yPercent: 130, skewX: 9, duration: 0.55, stagger: 0.03, ease: "power3.in" }, 0.02);
    }
    if (paraInners.length) {
      tl.to(paraInners, { yPercent: 130, skewX: 6, duration: 0.42, stagger: { amount: 0.26 }, ease: "power2.in" }, 0.08);
    }
    if (profile) {
      tl.to(profile, { clipPath: "inset(0% 0% 100% 0%)", duration: 0.58, ease: "expo.inOut" }, 0.14);
    }
    // Same two-step rise as the landing curtain; it stays down (black) here.
    riseCurtain(tl, curtain, 0.72);
  };

  useHistoryExit((path) => {
    // Back/Forward between /about and /about#talk closes or reopens the message sheet.
    if (path === "/about") {
      const talk = talkRef.current;
      const want = window.location.hash === "#talk";
      if (!talk || exitingRef.current || want === talk.isOpen()) return false;
      if (want) talk.open(null, true);
      else talk.close(true);
      return true;
    }
    if (path !== "/" && path !== "/gallery" && path !== "/projects" && path !== "/resume") return false;
    if (exitingRef.current) return false;
    runExit(path, true);
    return true;
  });

  const handleNavClick = (
    item: { href: string },
    event: React.MouseEvent<HTMLAnchorElement>,
  ) => {
    const href = item.href;
    if (href !== "/" && href !== "/gallery" && href !== "/projects" && href !== "/resume") return; // others navigate normally
    event.preventDefault();
    runExit(href);
  };

  /* ── Photo stack ─────────────────────────────────────────────────
     Hover fans the stack out; click sends the front photo behind the others
     (like filing a folder) so the next one becomes the main photo. The black
     card always stays at the back. Every new pose kills the layer's queued
     tweens first, so quick hover/unhover changes take over from wherever the
     layer is instead of a stale delayed tween firing later. */
  const stackLayer = (depth: number) =>
    depth < 3 ? photoRefs.current[stackOrderRef.current[depth]] : blackCardRef.current;

  const tweenToPose = (depth: number, hovered: boolean, delay = 0) => {
    const el = stackLayer(depth);
    if (!el) return;
    const pose = hovered ? STACK_HOVER[depth] : depth === 0 ? STACK_REST_FRONT : STACK_REST_BACK;
    const duration = hovered ? 0.7 : 0.55;
    // Kill everything still queued on this layer first. overwrite: "auto" only
    // resolves conflicts once a tween starts, so a delayed hide from a quick
    // unhover would otherwise fire later and blank the fanned-out photos.
    gsap.killTweensOf(el);
    gsap.to(el, {
      ...pose,
      duration,
      ease: hovered ? "power3.out" : "power3.inOut",
      delay,
    });
    // Visibility is a quick, separate tween so layers don't look like they
    // emerge from a shadow: they pop to full opacity as they start sliding
    // out, and on the way back they only vanish once tucked behind the front.
    const visible = hovered || depth === 0;
    gsap.to(el, {
      autoAlpha: visible ? 1 : 0,
      duration: 0.12,
      ease: "power1.out",
      delay: visible ? delay : delay + duration - 0.12,
    });
  };

  const handleProfileEnter = () => {
    stackHoverRef.current = true;
    if (stackCyclingRef.current) return; // the cycle settles poses itself
    // Front leans first; the layers behind slide out one after another.
    for (let d = 0; d < 4; d++) tweenToPose(d, true, d * 0.06);
  };

  const handleProfileLeave = () => {
    stackHoverRef.current = false;
    if (stackCyclingRef.current) return;
    // Back layers tuck in first, front straightens last.
    for (let d = 0; d < 4; d++) tweenToPose(d, false, (3 - d) * 0.03);
  };

  const handleProfileCycle = () => {
    if (stackCyclingRef.current) return;
    stackCyclingRef.current = true;
    const order = stackOrderRef.current;
    const outgoing = photoRefs.current[order[0]];
    stackOrderRef.current = [order[1], order[2], order[0]];

    const tl = gsap.timeline({
      onComplete: () => {
        stackCyclingRef.current = false;
        // Hover may have changed during the cycle: settle to the right poses.
        const hovered = stackHoverRef.current;
        for (let d = 0; d < 4; d++) tweenToPose(d, hovered);
      },
    });
    // 1) The front photo swings out to the right, like pulling a folder out…
    tl.to(outgoing, {
      xPercent: 30,
      yPercent: -6,
      rotation: 10,
      scale: 0.97,
      duration: 0.32,
      ease: "power2.in",
      overwrite: "auto",
    }, 0);
    // …while the next photo moves up into the front slot underneath it.
    tl.call(() => {
      tweenToPose(0, stackHoverRef.current);
      tweenToPose(1, stackHoverRef.current, 0.04);
    }, undefined, 0.1);
    // 2) At its furthest point it drops behind the stack and files in at the
    //    back photo slot.
    tl.call(() => {
      stackOrderRef.current.forEach((photo, d) => {
        gsap.set(photoRefs.current[photo], { zIndex: 3 - d });
      });
      tweenToPose(2, stackHoverRef.current);
    }, undefined, 0.32);
    tl.to({}, { duration: 0.6 }, 0.32); // let it settle before accepting another click
  };

  return (
    <div
      className={`relative isolate flex h-svh flex-col overflow-hidden bg-white ${exiting ? "pointer-events-none" : ""}`}
    >
      {/* Static grid of faint black pixel outlines behind the content. An oval
          mask fades it out around the top-left block (photo, intro, buttons),
          so that area stays clean. The black section below covers it. */}
      <div
        ref={gridRef}
        aria-hidden
        // --k scales the clear oval (1 = resting size; the intro tweens it down from 2.6).
        className="pointer-events-none absolute inset-0 -z-10 [--k:1] [--cell:clamp(18px,calc(100vw/52),32px)]
                   [--grid-mask:radial-gradient(ellipse_calc(80%*var(--k))_calc(44%*var(--k))_at_35%_30%,transparent_0%,transparent_55%,black_100%)]
                   sm:[--grid-mask:radial-gradient(ellipse_calc(48%*var(--k))_calc(42%*var(--k))_at_28%_16%,transparent_0%,transparent_45%,black_100%)]"
        style={{
          backgroundImage:
            "linear-gradient(to right, rgba(0,0,0,0.09) 1px, transparent 1px), linear-gradient(to bottom, rgba(0,0,0,0.09) 1px, transparent 1px)",
          backgroundSize: "var(--cell) var(--cell)",
          // Phones stack the photo above the text, so their oval is taller.
          maskImage: "var(--grid-mask)",
          WebkitMaskImage: "var(--grid-mask)",
        }}
      />
      <div
        ref={curtainRef}
        className="pointer-events-none fixed inset-0 z-120 bg-black will-change-[clip-path]"
        style={{ clipPath: "inset(100% 0% 0% 0%)" }}
        aria-hidden
      />
      <div className="relative flex w-full shrink-0 flex-col px-4 pt-4 sm:px-6 sm:pt-6 md:px-8 lg:px-10">
        <div ref={navWrapRef}>
          <TopRightNav
            items={NAV_ITEMS}
            onItemClick={handleNavClick}
            className="absolute right-4 top-4 z-10 sm:right-6 sm:top-6"
          />
        </div>

        <div className="pl-3 max-w-[calc(100vw-8rem)] sm:pl-4 sm:max-w-none sm:pr-28 md:pr-36 lg:max-w-[min(72rem,calc(100vw-18rem))] lg:pr-48 xl:pr-56">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:gap-6 md:gap-7 lg:gap-8 xl:gap-10">
            <div
              ref={profileRef}
              role="button"
              tabIndex={0}
              aria-label="Photo of Francis Oliver. Show the next photo"
              onMouseEnter={handleProfileEnter}
              onMouseLeave={handleProfileLeave}
              onClick={handleProfileCycle}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  handleProfileCycle();
                }
              }}
              className="relative h-32 w-32 shrink-0 cursor-pointer outline-none focus-visible:ring-2 focus-visible:ring-black focus-visible:ring-offset-4
                         sm:h-40 sm:w-40 md:h-48 md:w-48 lg:h-44 lg:w-44 xl:h-72 xl:w-72"
            >
              {/* Black card: always the back layer */}
              <div
                ref={blackCardRef}
                className="absolute inset-0 origin-bottom bg-black"
                style={{ zIndex: 0, opacity: 0, visibility: "hidden", transform: "scale(0.9)" }}
                aria-hidden
              />
              {PROFILE_PHOTOS.map((src, i) => (
                <div
                  key={src}
                  ref={(el) => {
                    photoRefs.current[i] = el;
                  }}
                  className="absolute inset-0 origin-bottom overflow-hidden will-change-transform"
                  style={
                    i === 0
                      ? { zIndex: 3 }
                      : { zIndex: 3 - i, opacity: 0, visibility: "hidden", transform: "scale(0.9)" }
                  }
                >
                  <Image
                    src={src}
                    alt=""
                    fill
                    className="object-cover grayscale"
                    sizes="(max-width: 640px) 128px, (max-width: 768px) 160px, (max-width: 1024px) 192px, (max-width: 1280px) 176px, 288px"
                    priority={i === 0}
                  />
                </div>
              ))}
            </div>
            <div className="flex min-w-0 flex-1 flex-col gap-2 sm:gap-3 sm:self-stretch sm:min-h-40 md:min-h-48 lg:min-h-44 xl:min-h-72">
              <p
                ref={paraRef}
                className="max-w-5xl leading-snug tracking-[-0.04em] text-black lg:max-w-none text-xs sm:text-sm md:text-sm lg:text-sm xl:text-lg xl:leading-relaxed xl:tracking-[-0.08em]"
              >
                {INTRO_WORDS.map((word, i) => (
                  <Fragment key={i}>
                    <span
                      className="para-outer inline-block overflow-hidden"
                      // Tight tracking lets the last glyph's ink overhang the
                      // word box; widen the mask by a hair on each side (and
                      // pull it back with margins) so nothing gets clipped.
                      style={{
                        verticalAlign: "bottom",
                        paddingLeft: "0.12em",
                        paddingRight: "0.12em",
                        marginLeft: "-0.12em",
                        marginRight: "-0.12em",
                      }}
                    >
                      <span className="para-inner inline-block">{word}</span>
                    </span>
                    {i < INTRO_WORDS.length - 1 ? " " : null}
                  </Fragment>
                ))}
              </p>
              <div ref={talkBtnRef}>
                <TalkButton ref={talkRef} />
              </div>
              <div
                ref={socialsRef}
                className="flex flex-wrap gap-3 sm:mt-auto sm:gap-4 xl:gap-6"
              >
                {SOCIAL_LINKS.map(({ label, href, bubble }) => (
                  <span
                    key={label}
                    className="social-outer inline-block"
                    style={{ verticalAlign: "bottom" }}
                  >
                    <Link
                      href={href}
                      target="_blank"
                      rel="noopener noreferrer"
                      onPointerEnter={(e) => {
                        if (e.pointerType === "mouse") bubbleRef.current?.show(bubble, e.clientX, e.clientY);
                      }}
                      onPointerLeave={() => bubbleRef.current?.hide()}
                      onClick={() => bubbleRef.current?.hide(true)}
                      className="social-inner relative inline-block text-[0.65rem] font-medium uppercase tracking-tight text-black sm:text-xs xl:text-sm after:absolute after:left-0 after:top-[calc(100%+2px)] after:h-px after:w-full after:origin-right after:scale-x-0 after:bg-black after:transition-transform after:duration-300 after:ease-out hover:after:origin-left hover:after:scale-x-100"
                    >
                      {label}
                    </Link>
                  </span>
                ))}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="min-h-8 flex-1" />
      <PixelBubble ref={bubbleRef} />

      <div ref={heroWrapRef} className="shrink-0">
        <HeroText
          playIntro={playHeroIntro}
          holdForIntro={fromLanding}
          onIntroMidpoint={handleHeroIntroMidpoint}
          suspendShader={exiting}
        />
      </div>

      <section
        className="relative w-full shrink-0 overflow-hidden"
        style={{ height: "30vh" }}
        aria-hidden
      >
        <div
          ref={bottomBarFillRef}
          className="absolute inset-0 bg-black"
        />
      </section>
    </div>
  );
}
