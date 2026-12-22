"use client";

import gsap from "gsap";
import type { Ref } from "react";
import { CURTAIN_BELOW, CURTAIN_FULL } from "@/lib/pageTransition";

const DESTINATION: Record<string, string> = {
  "/": "Home",
  "/about": "Francis Oliver",
  "/gallery": ".Gallery",
  "/projects": "Projects",
  "/resume": "Resume",
};

/**
 * White panel for exits that start in a black footer, where the black
 * curtain alone would be invisible. It rises over the footer, names the
 * destination, then either hands over to the black curtain (pages that
 * start covered) or clears to plain white (About, which starts on white).
 */
export default function FooterWipe({ ref }: { ref: Ref<HTMLDivElement> }) {
  return (
    <div
      ref={ref}
      aria-hidden
      className="pointer-events-none fixed inset-0 z-110 flex flex-col justify-end bg-white px-3 pb-[clamp(1.5rem,7vh,4.5rem)] text-black sm:px-6 md:px-8 lg:px-10"
      style={{ clipPath: CURTAIN_BELOW, visibility: "hidden" }}
    >
      <div className="overflow-hidden">
        <p
          data-wipe="caption"
          className="flex justify-between text-[0.62rem] font-medium uppercase leading-[1.2] tracking-[-0.035em] text-black/50 sm:text-xs md:text-sm"
        >
          <span>(Next stop)</span>
          <span data-wipe="from" />
        </p>
      </div>
      <div data-wipe="rule" className="mt-3 h-px w-full origin-left bg-black/25" />
      <div className="-mx-[0.08em] overflow-hidden px-[0.08em] pb-[0.04em] pt-[0.1em]">
        <p
          data-wipe="label"
          className="whitespace-nowrap text-[clamp(3.25rem,14.5vw,14rem)] font-semibold uppercase leading-[0.84] tracking-[-0.06em]"
        />
      </div>
    </div>
  );
}

/**
 * Adds the footer exit to `tl`, starting at `at`. With `curtain`, the black
 * curtain rises over the panel at the end (the arriving page lifts it);
 * without it, the panel's text leaves and the screen ends plain white.
 */
export function playFooterWipe(
  tl: gsap.core.Timeline,
  panel: HTMLElement,
  href: string,
  curtain: HTMLElement | null,
  at: number,
  /** The page being left (the URL may already show the destination on Back/Forward). */
  source: string,
) {
  const part = (k: string) => panel.querySelector<HTMLElement>(`[data-wipe="${k}"]`)!;
  const label = part("label");
  const caption = part("caption");
  const rule = part("rule");
  label.textContent = DESTINATION[href] ?? "";
  part("from").textContent = `From ${DESTINATION[source] ?? "here"} ◆`;

  gsap.set(panel, { visibility: "visible", clipPath: CURTAIN_BELOW });
  // Long names (FRANCIS OLIVER) shrink to fit the width instead of clipping.
  label.style.fontSize = "";
  const room = label.parentElement!.clientWidth * 0.97;
  if (label.scrollWidth > room) {
    const size = parseFloat(getComputedStyle(label).fontSize);
    label.style.fontSize = `${(size * room) / label.scrollWidth}px`;
  }
  gsap.set([caption, label], { yPercent: 115 });
  gsap.set(rule, { scaleX: 0, transformOrigin: "left center" });

  // The panel rises over the footer, then the destination name comes up.
  tl.to(panel, { clipPath: CURTAIN_FULL, duration: 0.95, ease: "expo.inOut" }, at)
    .to(caption, { yPercent: 0, duration: 0.7, ease: "expo.out" }, at + 0.55)
    .to(rule, { scaleX: 1, duration: 1, ease: "expo.inOut" }, at + 0.5)
    .to(label, { yPercent: 0, duration: 1, ease: "expo.out" }, at + 0.62);

  const leave = at + 1.6;
  if (curtain) {
    // Black takes over from the bottom while the name lifts away under it.
    gsap.set(curtain, { clipPath: CURTAIN_BELOW });
    tl.to(curtain, { clipPath: CURTAIN_FULL, duration: 0.9, ease: "expo.inOut" }, leave)
      .to([label, caption], { yPercent: -40, duration: 0.9, ease: "expo.inOut" }, leave);
  } else {
    tl.to([label, caption], { yPercent: -115, duration: 0.6, stagger: 0.04, ease: "power3.in" }, leave)
      .to(rule, { scaleX: 0, transformOrigin: "right center", duration: 0.6, ease: "power3.in" }, leave);
  }
}
