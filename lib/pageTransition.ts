import gsap from "gsap";

/*
 * Cross-page transition hand-off.
 *
 * Every page that leaves via the black curtain writes a flag for the page it
 * is going to; the arriving page reads it once (and removes it) to decide how
 * to start:
 *   home-intro-source     "about" | "gallery" | "projects" | "resume" → Home starts covered, retracts the curtain
 *   gallery-intro-source  "covered"            → Gallery starts covered, retracts the curtain
 *   projects-intro-source "covered"            → Projects starts covered, retracts the curtain
 *   resume-intro-source   "covered"            → Resume starts covered, retracts the curtain, then prints in
 *   about-intro-source    "landing"            → About plays its bar-fill intro on white
 */
export type IntroKey =
  | "home-intro-source"
  | "about-intro-source"
  | "gallery-intro-source"
  | "projects-intro-source"
  | "resume-intro-source";

/** Pages that start covered by the previous page's curtain. */
export const COVERED_INTRO: Record<string, IntroKey> = {
  "/gallery": "gallery-intro-source",
  "/projects": "projects-intro-source",
  "/resume": "resume-intro-source",
};

export function setIntroSource(key: IntroKey, value: string) {
  try {
    window.sessionStorage.setItem(key, value);
  } catch {
    // Storage blocked: the next page just plays its default intro.
  }
}

/** Reads and clears the flag. Safe during SSR (returns null). */
export function takeIntroSource(key: IntroKey): string | null {
  if (typeof window === "undefined") return null;
  try {
    const value = window.sessionStorage.getItem(key);
    if (value !== null) window.sessionStorage.removeItem(key);
    return value;
  } catch {
    return null;
  }
}

export const CURTAIN_BELOW = "inset(100% 0% 0% 0%)";
export const CURTAIN_FULL = "inset(0% 0% 0% 0%)";
export const CURTAIN_ABOVE = "inset(0% 0% 100% 0%)";

/** The site's two-step curtain rise: slows near the middle, then covers. */
export function riseCurtain(tl: gsap.core.Timeline, curtain: HTMLElement, at: number) {
  gsap.set(curtain, { clipPath: CURTAIN_BELOW });
  tl.to(
    curtain,
    {
      keyframes: [
        { clipPath: "inset(46% 0% 0% 0%)", duration: 0.86, ease: "power2.out" },
        { clipPath: CURTAIN_FULL, duration: 0.78, ease: "power2.inOut" },
      ],
    },
    at,
  );
}

/** Curtain leaves upward (used both to reveal an arriving page and before About). */
export function retractCurtain(
  tl: gsap.core.Timeline,
  curtain: HTMLElement,
  at: number | string,
) {
  tl.to(curtain, { clipPath: CURTAIN_ABOVE, duration: 0.72, ease: "power3.inOut" }, at);
}

/** True when the page's black footer covers the lower part of the screen
 *  (where the black curtain starts), so a Back/Forward exit should use the
 *  white footer wipe instead. */
export function footerInView(root: HTMLElement | null) {
  const footer = root?.querySelector("footer");
  if (!footer) return false;
  const r = footer.getBoundingClientRect();
  return r.top < window.innerHeight * 0.75 && r.bottom > 0;
}
