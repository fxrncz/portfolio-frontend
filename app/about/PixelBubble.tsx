"use client";

import { useEffect, useImperativeHandle, useRef, useSyncExternalStore, type Ref } from "react";
import { createPortal } from "react-dom";
import gsap from "gsap";

export type BubbleKind = "instagram" | "github" | "linkedin";
export type BubbleHandle = {
  show: (kind: BubbleKind, x: number, y: number) => void;
  /** `now`: skip the short grace period (page exit, click). */
  hide: (now?: boolean) => void;
};

/*
 * Pixel art, 11 × 11. "X" is lit. Each icon has a base drawing plus an
 * optional idle frame that is swapped in for a beat (a wink, a nod).
 */
const ART: Record<BubbleKind, { base: string[]; alt?: string[] }> = {
  // A "like".
  instagram: {
    base: [
      "...........",
      "..XX...XX..",
      ".XXXX.XXXX.",
      "XXXXXXXXXXX",
      "XXXXXXXXXXX",
      "XXXXXXXXXXX",
      ".XXXXXXXXX.",
      "..XXXXXXX..",
      "...XXXXX...",
      "....XXX....",
      ".....X.....",
    ],
  },
  // Happy, and it winks.
  github: {
    base: [
      "...XXXXX...",
      "..X.....X..",
      ".X.......X.",
      "X..X...X..X",
      "X..X...X..X",
      "X.........X",
      "X.X.....X.X",
      "X..X...X..X",
      ".X..XXX..X.",
      "..X.....X..",
      "...XXXXX...",
    ],
    alt: [
      "...XXXXX...",
      "..X.....X..",
      ".X.......X.",
      "X..X......X",
      "X..X..XXX.X",
      "X.........X",
      "X.X.....X.X",
      "X..X...X..X",
      ".X..XXX..X.",
      "..X.....X..",
      "...XXXXX...",
    ],
  },
  // A person, who nods.
  linkedin: {
    base: [
      "....XXX....",
      "...XXXXX...",
      "...XXXXX...",
      "...XXXXX...",
      "....XXX....",
      "...........",
      "..XXXXXXX..",
      ".XXXXXXXXX.",
      "XXXXXXXXXXX",
      "XXXXXXXXXXX",
      "XXXXXXXXXXX",
    ],
    alt: [
      "...........",
      "....XXX....",
      "...XXXXX...",
      "...XXXXX...",
      "...XXXXX...",
      "....XXX....",
      "..XXXXXXX..",
      ".XXXXXXXXX.",
      "XXXXXXXXXXX",
      "XXXXXXXXXXX",
      "XXXXXXXXXXX",
    ],
  },
};

const N = 11;
const CELL = 5; // px per art pixel
const PAD = 10; // px of black around the art
const BOX = N * CELL + PAD * 2;
const KINDS = Object.keys(ART) as BubbleKind[];

const cells = (rows: string[]) =>
  rows.flatMap((row, y) => [...row].flatMap((c, x) => (c === "X" ? [{ x, y }] : [])));

/**
 * The social links' hover bubble. A black pixel box with a stepped tail rises
 * out of the cursor in chunky steps, its icon renders in pixel by pixel from
 * the middle out, then idles (a heartbeat, a wink, a nod). It trails the
 * pointer and leans with its speed. Moving to another link dissolves the icon
 * and renders the next one in the same box; leaving dissolves it all.
 */
export default function PixelBubble({ ref }: { ref?: Ref<BubbleHandle> }) {
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const rootRef = useRef<HTMLDivElement>(null);
  const boxRef = useRef<HTMLDivElement>(null);
  const iconRefs = useRef<Record<string, SVGGElement | null>>({});
  const state = useRef({ kind: "" as BubbleKind | "", visible: false, enabled: false });
  const movers = useRef<{ x: (v: number) => void; y: (v: number) => void; r: (v: number) => void } | null>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const idleRef = useRef<gsap.core.Timeline | null>(null);
  // Leaving waits a beat, so sliding across the gap to the next link swaps
  // the icon in the same box instead of closing and reopening it.
  const hideTimerRef = useRef(0);
  const hideRef = useRef<(now?: boolean) => void>(() => {});

  // Follow the pointer and lean with its horizontal speed.
  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    const fine = window.matchMedia("(hover: hover) and (pointer: fine)").matches;
    state.current.enabled = fine;
    if (!fine) return;
    gsap.set(root, { autoAlpha: 0 });
    movers.current = {
      x: gsap.quickTo(root, "x", { duration: 0.38, ease: "power3" }),
      y: gsap.quickTo(root, "y", { duration: 0.38, ease: "power3" }),
      r: gsap.quickTo(root, "rotation", { duration: 0.6, ease: "power3" }),
    };
    let lastX = 0;
    let lastT = performance.now();
    let settle = 0;
    const onMove = (e: PointerEvent) => {
      const now = performance.now();
      const vx = (e.clientX - lastX) / Math.max(1, now - lastT);
      lastX = e.clientX;
      lastT = now;
      if (!state.current.visible) return;
      movers.current?.x(e.clientX);
      movers.current?.y(e.clientY - 16);
      movers.current?.r(gsap.utils.clamp(-12, 12, vx * 9));
      // Pointer stopped: swing back upright.
      window.clearTimeout(settle);
      settle = window.setTimeout(() => movers.current?.r(0), 70);
    };
    window.addEventListener("pointermove", onMove);
    return () => {
      window.removeEventListener("pointermove", onMove);
      window.clearTimeout(settle);
      tlRef.current?.kill();
      idleRef.current?.kill();
    };
  }, [mounted]);

  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const pixelsOf = (kind: BubbleKind, layer: "base" | "alt" = "base") =>
    Array.from(iconRefs.current[`${kind}-${layer}`]?.querySelectorAll<SVGRectElement>("rect") ?? []);

  /** Render order: from the middle outwards, with a little grain so it isn't a perfect ring. */
  const buildIn = (tl: gsap.core.Timeline, kind: BubbleKind, at: number, span = 0.3) => {
    const px = pixelsOf(kind);
    const c = (N - 1) / 2;
    const max = Math.hypot(c, c);
    px.forEach((p) => {
      const x = Number(p.getAttribute("x"));
      const y = Number(p.getAttribute("y"));
      const t = (Math.hypot(x - c, y - c) / max) * span + Math.random() * 0.06;
      tl.set(p, { opacity: 1 }, at + t);
    });
    // A one-frame flash of the whole icon, like a sprite snapping into place.
    tl.to(iconRefs.current[`${kind}-base`], { scale: 1.12, duration: 0.07, ease: "steps(1)" }, at + span + 0.06)
      .to(iconRefs.current[`${kind}-base`], { scale: 1, duration: 0.07, ease: "steps(1)" });
  };
  /** Pixels blink out in random order. */
  const dissolve = (tl: gsap.core.Timeline, kind: BubbleKind, at: number, span = 0.16) => {
    [...pixelsOf(kind), ...pixelsOf(kind, "alt")].forEach((p) =>
      tl.set(p, { opacity: 0 }, at + Math.random() * span),
    );
  };

  const startIdle = (kind: BubbleKind) => {
    idleRef.current?.kill();
    if (reduced()) return;
    const base = iconRefs.current[`${kind}-base`];
    const alt = iconRefs.current[`${kind}-alt`];
    const tl = gsap.timeline({ repeat: -1, delay: 0.5 });
    if (kind === "instagram") {
      // Two quick beats, then a rest.
      tl.to(base, { scale: 1.09, duration: 0.12, ease: "steps(1)" })
        .to(base, { scale: 1, duration: 0.12, ease: "steps(1)" })
        .to(base, { scale: 1.09, duration: 0.12, ease: "steps(1)" })
        .to(base, { scale: 1, duration: 0.7, ease: "steps(1)" });
    } else if (alt) {
      // Swap to the alt frame for a beat (wink / nod), then back.
      const swap = (on: boolean) => {
        gsap.set(base, { opacity: on ? 0 : 1 });
        gsap.set(alt, { opacity: on ? 1 : 0 });
        gsap.set(pixelsOf(kind, "alt"), { opacity: 1 });
      };
      tl.call(() => swap(true), undefined, kind === "github" ? 0.9 : 0.6)
        .call(() => swap(false), undefined, kind === "github" ? 1.15 : 0.9)
        .to({}, { duration: kind === "github" ? 1.3 : 1.1 });
    }
    idleRef.current = tl;
  };

  const resetIcon = (kind: BubbleKind) => {
    const base = iconRefs.current[`${kind}-base`];
    const alt = iconRefs.current[`${kind}-alt`];
    if (base) gsap.set(base, { opacity: 1, scale: 1 });
    if (alt) gsap.set(alt, { opacity: 0 }); // the heart has no second frame
  };

  useImperativeHandle(ref, () => {
    const handle: BubbleHandle = {
    show(kind, x, y) {
      window.clearTimeout(hideTimerRef.current);
      const s = state.current;
      const root = rootRef.current;
      const box = boxRef.current;
      if (!s.enabled || !root || !box) return;
      if (s.visible && s.kind === kind) return;
      const prev = s.kind;
      s.kind = kind;
      idleRef.current?.kill();
      tlRef.current?.kill();
      const tl = gsap.timeline({ onComplete: () => startIdle(kind) });
      tlRef.current = tl;

      // Clean slate for every icon but the one leaving.
      KINDS.forEach((k) => {
        if (k !== prev) {
          resetIcon(k);
          gsap.set([...pixelsOf(k), ...pixelsOf(k, "alt")], { opacity: 0 });
        }
      });

      if (reduced()) {
        if (prev) gsap.set([...pixelsOf(prev), ...pixelsOf(prev, "alt")], { opacity: 0 });
        gsap.set(pixelsOf(kind), { opacity: 1 });
        gsap.set(root, { x, y: y - 16, rotation: 0 });
        tl.to(root, { autoAlpha: 1, duration: 0.15 });
        s.visible = true;
        return;
      }

      if (!s.visible) {
        // Rise out of the cursor in chunky steps, tail first.
        s.visible = true;
        gsap.set(root, { x, y: y - 16, rotation: 0, autoAlpha: 1 });
        tl.fromTo(
          box,
          { scaleX: 0.08, scaleY: 0.08, y: 10 },
          { scaleX: 1, scaleY: 1, y: 0, duration: 0.26, ease: "steps(5)" },
          0,
        );
        buildIn(tl, kind, 0.2);
      } else {
        // Already up: the old icon dissolves while the box gives a one-step hop.
        if (prev) {
          resetIcon(prev);
          dissolve(tl, prev, 0, 0.12);
        }
        tl.to(box, { y: -4, duration: 0.08, ease: "steps(1)" }, 0).to(box, { y: 0, duration: 0.08, ease: "steps(1)" });
        buildIn(tl, kind, 0.1, 0.24);
      }
    },
    hide(now = false) {
      window.clearTimeout(hideTimerRef.current);
      if (!now) {
        hideTimerRef.current = window.setTimeout(() => hideRef.current(true), 110);
        return;
      }
      const s = state.current;
      if (!s.enabled || !s.visible) return;
      s.visible = false;
      const kind = s.kind;
      s.kind = "";
      idleRef.current?.kill();
      tlRef.current?.kill();
      const box = boxRef.current;
      const tl = gsap.timeline({
        onComplete: () => {
          gsap.set(rootRef.current, { autoAlpha: 0 });
        },
      });
      tlRef.current = tl;
      if (reduced()) {
        tl.to(rootRef.current, { autoAlpha: 0, duration: 0.15 });
        return;
      }
      if (kind) {
        resetIcon(kind);
        dissolve(tl, kind, 0, 0.14);
      }
      tl.to(box, { scaleX: 0.08, scaleY: 0.08, y: 10, duration: 0.2, ease: "steps(4)" }, 0.12);
    },
    };
    hideRef.current = handle.hide;
    return handle;
  });

  if (!mounted) return null;
  return createPortal(
    <div
      ref={rootRef}
      aria-hidden
      className="pointer-events-none fixed left-0 top-0 z-90 hidden [@media(hover:hover)_and_(pointer:fine)]:block"
      style={{ opacity: 0, visibility: "hidden" }}
    >
      {/* Anchored at its tail tip: the box sits above and centred on the cursor. */}
      <div className="absolute bottom-0 left-0 -translate-x-1/2">
        <div ref={boxRef} className="relative" style={{ transformOrigin: "50% 100%" }}>
          <div
            className="bg-black"
            style={{
              width: BOX,
              height: BOX,
              padding: PAD,
              // A white pixel frame keeps it distinct over black (the TALK button),
              // then a hard pixel shadow instead of a soft one.
              boxShadow: "0 0 0 2px #fff, 6px 6px 0 0 rgba(0,0,0,0.16)",
            }}
          >
            <svg
              width={N * CELL}
              height={N * CELL}
              viewBox={`0 0 ${N} ${N}`}
              shapeRendering="crispEdges"
              className="block overflow-visible"
            >
              {KINDS.map((kind) =>
                (["base", "alt"] as const).map((layer) => {
                  const rows = ART[kind][layer];
                  if (!rows) return null;
                  return (
                    <g
                      key={`${kind}-${layer}`}
                      ref={(el) => {
                        iconRefs.current[`${kind}-${layer}`] = el;
                      }}
                      style={{ transformOrigin: "50% 50%", transformBox: "fill-box", opacity: layer === "alt" ? 0 : 1 }}
                    >
                      {cells(rows).map(({ x, y }) => (
                        <rect key={`${x}-${y}`} x={x} y={y} width={1.02} height={1.02} fill="#fff" opacity={0} />
                      ))}
                    </g>
                  );
                }),
              )}
            </svg>
          </div>
          {/* Stepped pixel tail pointing down at the cursor. */}
          <div className="relative mx-auto bg-black" style={{ width: CELL * 3, height: CELL, boxShadow: "2px 0 0 #fff, -2px 0 0 #fff" }} />
          <div className="relative mx-auto bg-black" style={{ width: CELL, height: CELL, boxShadow: "2px 0 0 #fff, -2px 0 0 #fff, 0 2px 0 #fff" }} />
        </div>
      </div>
    </div>,
    document.body,
  );
}
