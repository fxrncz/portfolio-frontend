import gsap from "gsap";

/*
 * Cursor "pixel brush" used by PixelShaderOverlay (the hover headings).
 *
 * JS side (`createBrush`): a brush head that glides after the pointer, fades
 * in on enter and out on leave, and drops trail points that fade over 800 ms
 * so the area left behind morphs back. `points()` gives the head + trail as
 * [x, y, strength] in the caller's css-px space.
 *
 * GLSL side (`BRUSH_GLSL`): brush strength at a point, per-block hash, the
 * "breathing" pulse and the block square mask, and the dissolving edge.
 */

export const MAX_PTS = 40; // brush head + trail

export const BRUSH_GLSL = /* glsl */ `
  #define MAX_PTS ${MAX_PTS}
  uniform float uBlock;             /* pixel block size, device px           */
  uniform float uRadius;            /* brush radius, device px               */
  uniform float uTime;              /* seconds, drives the breathing         */
  uniform int   uPtCount;
  uniform vec3  uPts[MAX_PTS];      /* brush points: x, y (device px), strength */

  float hash(vec2 p) {
    return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453);
  }

  /* Brush strength at p: the strongest of the head and the fading trail. */
  float brush(vec2 p) {
    float m = 0.0;
    for (int i = 0; i < MAX_PTS; i++) {
      if (i >= uPtCount) break;
      vec3 q = uPts[i];
      float d = distance(p, q.xy);
      m = max(m, q.z * (1.0 - smoothstep(uRadius * 0.45, uRadius, d)));
    }
    return m;
  }

  /* Breathing, 0..1: each block pulses on its own phase and speed, mixed
     with a slow diagonal wave travelling across the grid. */
  float breathOf(vec2 cellId) {
    float h  = hash(cellId);
    float h2 = hash(cellId + 17.31);
    float own  = sin(uTime * (1.8 + 1.2 * h2) + h * 6.2832);
    float wave = sin(uTime * 1.4 - dot(cellId, vec2(0.45, 0.3)));
    return 0.5 + 0.5 * (0.65 * own + 0.35 * wave);
  }

  /* 1 inside the block's square (which grows and shrinks with the breath
     around the block centre), 0 in the gap around it. */
  float blockSquare(vec2 px, float breath) {
    vec2  local = (fract(px / uBlock) - 0.5) * uBlock;
    float half_ = 0.5 * uBlock * mix(0.55, 0.92, breath);
    return 1.0 - smoothstep(half_ - 0.5, half_ + 0.5, max(abs(local.x), abs(local.y)));
  }

  /* How far this block has flipped to pixels, 0..1. Each block flips at its
     own threshold that drifts over time: a dissolving, shimmering edge. */
  float dissolve(vec2 cellId, float m) {
    float h  = hash(cellId);
    float h2 = hash(cellId + 17.31);
    float t = h * 0.55 + 0.08 * sin(uTime * 2.1 + h2 * 6.2832);
    return smoothstep(t, t + 0.45, m);
  }
`;

type TrailPt = { x: number; y: number; s0: number; t0: number };

export function createBrush() {
  const ptr = { x: 0, y: 0 }; // where the pointer is
  const head = { x: 0, y: 0, s: 0 }; // where the brush is: glides after ptr
  let trail: TrailPt[] = [];
  let lastDrop = { x: 0, y: 0 };
  let inside = false;
  let busyUntil = 0; // a fade-in/out tween ends by this time
  const TRAIL_FADE = 800; // ms for a trail point to morph back
  const fadeEase = gsap.parseEase("sine.inOut");

  return {
    ptr,
    head,
    get inside() {
      return inside;
    },
    /** Pointer moved to (x, y) in the caller's css-px space. Returns true on enter. */
    move(x: number, y: number) {
      ptr.x = x;
      ptr.y = y;
      if (inside) return false;
      inside = true;
      // Start where the pointer enters, unless still fading out nearby.
      if (head.s === 0) {
        head.x = x;
        head.y = y;
        lastDrop = { x, y };
      }
      gsap.to(head, { s: 1, duration: 0.45, ease: "power2.out", overwrite: true });
      busyUntil = performance.now() + 500;
      return true;
    },
    leave() {
      inside = false;
      gsap.to(head, { s: 0, duration: 0.6, ease: "power2.inOut", overwrite: true });
      busyUntil = performance.now() + 650;
    },
    /** Advance the glide and trail. `radius` is the brush radius in css px. */
    update(now: number, dt: number, radius: number) {
      const k = 1 - Math.exp(-dt / 55); // frame-rate independent glide
      head.x += (ptr.x - head.x) * k;
      head.y += (ptr.y - head.y) * k;
      // Dense trail from the smoothed path, so the morph-back is continuous.
      if (head.s > 0 && Math.hypot(head.x - lastDrop.x, head.y - lastDrop.y) > radius * 0.3) {
        trail.push({ x: head.x, y: head.y, s0: head.s, t0: now });
        if (trail.length > MAX_PTS - 1) trail.shift();
        lastDrop = { x: head.x, y: head.y };
      }
      trail = trail.filter((p) => now - p.t0 < TRAIL_FADE);
    },
    /** Head + trail as [x, y, strength], at most MAX_PTS. */
    points(now: number): [number, number, number][] {
      const pts: [number, number, number][] = trail.map((p) => [
        p.x,
        p.y,
        p.s0 * (1 - fadeEase((now - p.t0) / TRAIL_FADE)),
      ]);
      if (head.s > 0) pts.push([head.x, head.y, head.s]);
      return pts.slice(-MAX_PTS);
    },
    /** True while frames are needed (brush on, fading, or trail alive). */
    busy(now: number) {
      // busyUntil: a tween made this frame isn't active for gsap.isTweening
      // until the next tick.
      return head.s > 0 || trail.length > 0 || now < busyUntil || gsap.isTweening(head);
    },
    kill() {
      gsap.killTweensOf(head);
    },
  };
}

/** Uniform values for BRUSH_GLSL. */
export function brushUniforms<V3>(makeVec3: () => V3) {
  return {
    uBlock: { value: 4 },
    uRadius: { value: 40 },
    uTime: { value: 0 },
    uPtCount: { value: 0 },
    uPts: { value: Array.from({ length: MAX_PTS }, makeVec3) },
  };
}
