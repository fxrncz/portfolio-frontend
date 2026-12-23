"use client";

import Image from "next/image";
import { useImperativeHandle, useRef, type Ref } from "react";
import gsap from "gsap";
import { useGSAP } from "@gsap/react";
import { ALL_PROJECTS } from "./projects";

gsap.registerPlugin(useGSAP);

export type PreviewHandle = {
  show: (slug: string, x: number, y: number) => void;
  hide: () => void;
};

/** Black border around the cover, in px (matches the frame's `p-2.5`). */
const FRAME_PAD = 10;

/**
 * Frame size before the first hover. The frame is invisible then, but its covers
 * load ahead of time, so it needs a real box: at 0×0 next/image warns that each
 * `fill` image has no height. `show()` sets the exact size before revealing it.
 */
const INITIAL_FRAME = { width: 460 + FRAME_PAD * 2, height: 288 + FRAME_PAD * 2 };

/**
 * Index hover preview (fine pointers only). A black frame trails the cursor,
 * tilting with its speed. Switching projects wipes the new cover up from the
 * bottom over the old one, and the frame itself morphs between landscape
 * (websites) and portrait (the phone app).
 */
export default function HoverPreview({ ref }: { ref?: Ref<PreviewHandle> }) {
  const rootRef = useRef<HTMLDivElement>(null);
  const frameRef = useRef<HTMLDivElement>(null);
  const layerRefs = useRef<Record<string, HTMLDivElement | null>>({});
  const state = useRef({ active: "", z: 1, visible: false, enabled: false });
  const movers = useRef<{
    x: (v: number) => void;
    y: (v: number) => void;
    r: (v: number) => void;
  } | null>(null);

  useGSAP(() => {
    const root = rootRef.current;
    if (!root) return;
    state.current.enabled =
      window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (!state.current.enabled) return;

    // The covers are fully clipped, so lazy loading would wait for the first
    // hover and flash an empty frame. Load them now, only where they're used.
    root.querySelectorAll("img").forEach((img) => {
      img.loading = "eager";
    });

    gsap.set(root, { autoAlpha: 0, scale: 0.85 });
    const x = gsap.quickTo(root, "x", { duration: 0.65, ease: "power3" });
    const y = gsap.quickTo(root, "y", { duration: 0.65, ease: "power3" });
    const r = gsap.quickTo(root, "rotation", { duration: 0.9, ease: "power3" });
    movers.current = { x, y, r };

    let lastX = 0;
    let lastT = performance.now();
    const onMove = (e: PointerEvent) => {
      const now = performance.now();
      const vx = (e.clientX - lastX) / Math.max(1, now - lastT);
      lastX = e.clientX;
      lastT = now;
      const frame = frameRef.current;
      if (!frame) return;
      const w = frame.offsetWidth;
      const h = frame.offsetHeight;
      // Sit to the right of the cursor, flip to the left near the edge.
      const right = e.clientX + 36 + w < window.innerWidth - 16;
      x(right ? e.clientX + 36 : e.clientX - 36 - w);
      y(gsap.utils.clamp(16, window.innerHeight - h - 16, e.clientY - h / 2));
      r(gsap.utils.clamp(-7, 7, vx * 6));
    };
    window.addEventListener("pointermove", onMove);
    return () => window.removeEventListener("pointermove", onMove);
  });

  useImperativeHandle(ref, () => ({
    show(slug, px, py) {
      const s = state.current;
      const root = rootRef.current;
      const frame = frameRef.current;
      if (!s.enabled || !root || !frame) return;
      const project = ALL_PROJECTS.find((p) => p.slug === slug);
      if (!project) return;

      // Frame size: landscape for websites, a phone for the app.
      const vw = window.innerWidth;
      const cover = project.images[0];
      const w = project.device === "phone" ? Math.min(vw * 0.13, 190) : Math.min(vw * 0.3, 460);
      const h = (w * cover.height) / cover.width;
      const pad = FRAME_PAD;
      if (!s.visible) {
        gsap.set(frame, { width: w + pad * 2, height: h + pad * 2 });
        const fw = w + pad * 2;
        const fh = h + pad * 2;
        const right = px + 36 + fw < vw - 16;
        gsap.set(root, {
          x: right ? px + 36 : px - 36 - fw,
          y: gsap.utils.clamp(16, window.innerHeight - fh - 16, py - fh / 2),
          rotation: 0,
        });
        gsap.to(root, { autoAlpha: 1, scale: 1, duration: 0.45, ease: "power3.out", overwrite: "auto" });
        s.visible = true;
      } else {
        gsap.to(frame, {
          width: w + pad * 2,
          height: h + pad * 2,
          duration: 0.7,
          ease: "expo.out",
          overwrite: "auto",
        });
      }

      if (s.active === slug) return;
      s.active = slug;
      const layer = layerRefs.current[slug];
      if (!layer) return;
      s.z += 1;
      gsap.set(layer, { zIndex: s.z });
      gsap.fromTo(
        layer,
        { clipPath: "inset(100% 0% 0% 0%)" },
        { clipPath: "inset(0% 0% 0% 0%)", duration: 0.7, ease: "expo.out", overwrite: true },
      );
      gsap.fromTo(
        layer.firstElementChild,
        { scale: 1.3 },
        { scale: 1, duration: 1, ease: "expo.out", overwrite: true },
      );
    },
    hide() {
      const s = state.current;
      if (!s.enabled || !s.visible) return;
      s.visible = false;
      s.active = "";
      gsap.to(rootRef.current, {
        autoAlpha: 0,
        scale: 0.85,
        duration: 0.35,
        ease: "power3.in",
        overwrite: "auto",
      });
    },
  }));

  return (
    <div
      ref={rootRef}
      aria-hidden
      className="pointer-events-none fixed left-0 top-0 z-50 hidden opacity-0 [@media(hover:hover)_and_(pointer:fine)]:block"
    >
      <div ref={frameRef} className="relative bg-black p-2.5" style={INITIAL_FRAME}>
        <div className="relative h-full w-full overflow-hidden">
          {ALL_PROJECTS.map((p) => (
            <div
              key={p.slug}
              ref={(el) => {
                layerRefs.current[p.slug] = el;
              }}
              className="absolute inset-0"
              style={{ clipPath: "inset(100% 0% 0% 0%)" }}
            >
              <div className="absolute inset-0">
                <Image
                  src={p.images[0].src}
                  alt=""
                  fill
                  sizes="460px"
                  className="object-cover object-top"
                />
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
