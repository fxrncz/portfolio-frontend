"use client";

import { useEffect, useRef, type RefObject } from "react";
import * as THREE from "three";
import gsap from "gsap";
import { BRUSH_GLSL, brushUniforms, createBrush } from "@/lib/pixelBrush";

/*
 * Cursor-brush pixel morph.
 *
 * The canvas draws the WHOLE heading (each glyph at its DOM span's position),
 * and the DOM text is made transparent while the canvas is live. So the
 * canvas replaces the letters rather than sitting on top of them: there is no
 * second copy underneath to show through as a ghost or shadow.
 *
 * Only the ink under a soft round brush around the pointer turns into small
 * pixel blocks. The brush leaves a short trail of points that fade out, so
 * the patch you just left morphs back to the original glyph instead of
 * snapping. Each block switches at its own random threshold of the brush
 * strength, so the brush edge dissolves block by block. While the brush is
 * on, every block "breathes": it pulses in size and brightness on its own
 * phase, with a slow wave across the grid, so the patch looks alive.
 *
 * Optional stretch (`stretch` prop): the glyph ink near a springy point that
 * chases the pointer is pulled toward it, plus a little along its velocity,
 * so the part of a letter nearest the cursor reaches toward it. On leave the
 * pull springs back with an elastic wobble.
 */

const vert = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const frag = /* glsl */ `
  precision highp float;
  ${BRUSH_GLSL}

  uniform sampler2D uTex;
  uniform vec2  uRes;               /* canvas size, device px                */
  uniform vec3  uColor;             /* text colour (sRGB 0-1)                */
  uniform vec2  uWarpPt;            /* spring point the ink is pulled to     */
  uniform vec2  uWarpVel;           /* its velocity term, device px          */
  uniform float uWarpS;             /* pull strength (can dip <0: wobble)    */
  uniform float uWarpR;             /* pull falloff radius, device px        */
  uniform float uWarpMax;           /* displacement cap (stays in padding)   */
  varying vec2  vUv;

  /* Inverse warp: the screen pixel p shows the glyph texel at p - disp, so
     ink between a letter and the pointer appears stretched toward it. */
  vec2 warp(vec2 p) {
    if (abs(uWarpS) < 0.0005) return p;
    vec2  d = uWarpPt - p;
    float f = exp(-dot(d, d) / (uWarpR * uWarpR));
    vec2  disp = (d * 0.5 + uWarpVel) * f * uWarpS;
    float l = length(disp);
    if (l > uWarpMax) disp *= uWarpMax / l;
    return p - disp;
  }

  float alphaAt(vec2 px) {
    vec2 q = warp(px);
    return texture2D(uTex, clamp(q, vec2(0.5), uRes - 0.5) / uRes).a;
  }

  void main() {
    vec2 px = vUv * uRes;
    float orig = alphaAt(px);

    vec2 cellId = floor(px / uBlock);
    vec2 b0     = cellId * uBlock;
    float m = brush(b0 + 0.5 * uBlock);   /* one value per block */
    if (m < 0.001) {
      if (orig < 0.004) discard;
      gl_FragColor = vec4(uColor, orig);
      return;
    }

    /* Coverage of this block: mean of a 3x3 sample grid, firmed up so blocks
       read as solid pixels rather than blur. */
    float sum = 0.0;
    for (int y = 0; y < 3; y++) {
      for (int x = 0; x < 3; x++) {
        sum += alphaAt(b0 + (vec2(float(x), float(y)) + 0.5) * (uBlock / 3.0));
      }
    }
    float pix = smoothstep(0.3, 0.55, sum / 9.0);

    float breath = breathOf(cellId);
    pix *= blockSquare(px, breath) * mix(0.7, 1.0, breath);
    float v = dissolve(cellId, m);

    float a = mix(orig, pix, v);
    if (a < 0.004) discard;
    gl_FragColor = vec4(uColor, a);
  }
`;

function parseRgb(color: string): [number, number, number] {
  const m = color.match(/[\d.]+/g);
  if (!m || m.length < 3) return [0, 0, 0];
  return [Number(m[0]) / 255, Number(m[1]) / 255, Number(m[2]) / 255];
}

interface Props {
  targetRef: RefObject<HTMLElement | null>;
  /** One element per visible character inside the target (e.g. `.char-inner`). */
  charSelector: string;
  /** If false, the shader is not mounted and the DOM text stays as-is. */
  enabled?: boolean;
  /** Letters stretch toward the pointer (landing headings). */
  stretch?: boolean;
  /**
   * For headings on a scrolling page: the canvas is positioned `absolute`
   * inside the nearest positioned ancestor (render this component next to the
   * heading), so it scrolls natively with the text instead of being
   * re-measured a frame late on every scroll event.
   */
  inFlow?: boolean;
}

export default function PixelShaderOverlay({
  targetRef,
  charSelector,
  enabled = true,
  stretch = false,
  inFlow = false,
}: Props) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    if (!enabled) return;
    /* Hover-only effect: no WebGL context on touch devices or for
       reduced-motion users; the DOM text simply stays visible. */
    if (
      !window.matchMedia("(hover: hover) and (pointer: fine)").matches ||
      window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      return;
    }

    let disposed = false;
    let cleanup: (() => void) | null = null;

    void document.fonts.ready.then(() => {
      if (disposed) return;
      const target = targetRef.current;
      const canvas = canvasRef.current;
      if (!target || !canvas) return;
      cleanup = setup(target, canvas, charSelector, stretch, inFlow);
    });

    return () => {
      disposed = true;
      cleanup?.();
    };
  }, [targetRef, charSelector, enabled, stretch, inFlow]);

  return (
    <canvas
      ref={canvasRef}
      className={`pointer-events-none z-20 ${inFlow ? "absolute" : "fixed"}`}
      aria-hidden
    />
  );
}

function setup(
  target: HTMLElement,
  canvas: HTMLCanvasElement,
  charSelector: string,
  stretch: boolean,
  inFlow: boolean,
) {
  const off = document.createElement("canvas");
  const ctx = off.getContext("2d")!;

  let dpr = 1;
  let pad = 0; // css px of breathing room so overhanging glyph ink isn't clipped
  let box = new DOMRect();
  let brushR = 40; // css px
  let fontPxNow = 16;

  const renderer = new THREE.WebGLRenderer({
    canvas,
    alpha: true,
    antialias: false,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(1);

  const scene = new THREE.Scene();
  const cam = new THREE.OrthographicCamera(-0.5, 0.5, 0.5, -0.5, 0.01, 10);
  cam.position.z = 1;

  const tex = new THREE.CanvasTexture(off);
  tex.generateMipmaps = false;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;

  const uniforms = {
    uTex: { value: tex },
    uRes: { value: new THREE.Vector2(1, 1) },
    uColor: { value: new THREE.Vector3(0, 0, 0) },
    ...brushUniforms(() => new THREE.Vector3(0, 0, 0)),
    uWarpPt: { value: new THREE.Vector2(0, 0) },
    uWarpVel: { value: new THREE.Vector2(0, 0) },
    uWarpS: { value: 0 },
    uWarpR: { value: 50 },
    uWarpMax: { value: 20 },
  };

  const mat = new THREE.ShaderMaterial({
    vertexShader: vert,
    fragmentShader: frag,
    uniforms,
    transparent: true,
  });
  const geo = new THREE.PlaneGeometry(1, 1);
  scene.add(new THREE.Mesh(geo, mat));

  /* ── layout + glyph texture, re-run whenever the heading's box changes ── */
  function layout() {
    const t = target.getBoundingClientRect();
    const cs = getComputedStyle(target);
    const fontPx = parseFloat(cs.fontSize) || 16;
    dpr = Math.min(window.devicePixelRatio || 1, 2);
    fontPxNow = fontPx;
    // Room for overhanging ink and, with stretch, for the pulled ink.
    pad = Math.ceil(fontPx * (stretch ? 0.26 : 0.2));
    box = new DOMRect(t.left - pad, t.top - pad, t.width + pad * 2, t.height + pad * 2);

    // In-flow canvases are placed relative to their positioned ancestor.
    const origin = inFlow ? canvas.offsetParent?.getBoundingClientRect() : undefined;
    canvas.style.left = `${box.left - (origin?.left ?? 0)}px`;
    canvas.style.top = `${box.top - (origin?.top ?? 0)}px`;
    canvas.style.width = `${box.width}px`;
    canvas.style.height = `${box.height}px`;

    const W = Math.max(1, Math.round(box.width * dpr));
    const H = Math.max(1, Math.round(box.height * dpr));
    if (off.width !== W || off.height !== H) {
      off.width = W;
      off.height = H;
      renderer.setSize(W, H, false);
      tex.dispose(); // size changed: let three re-allocate the GPU texture
    }

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, box.width, box.height);
    ctx.textBaseline = "alphabetic";
    ctx.fillStyle = "#000"; // only alpha is used; colour comes from uColor

    target.querySelectorAll<HTMLElement>(charSelector).forEach((span) => {
      const r = span.getBoundingClientRect();
      const scs = getComputedStyle(span);
      const raw = span.textContent ?? "";
      const ch = scs.textTransform === "uppercase" ? raw.toUpperCase() : raw;
      if (ch.trim() === "") return;
      const x = r.left - box.left;
      ctx.font = `${scs.fontStyle} ${scs.fontWeight} ${scs.fontSize} ${scs.fontFamily}`;
      const m = ctx.measureText(ch);
      const asc = m.fontBoundingBoxAscent;
      const desc = m.fontBoundingBoxDescent;
      // Same baseline the browser uses for this line box (half-leading model).
      // Browsers snap the text baseline to whole device pixels; match it.
      const baseline =
        Math.round((r.top - box.top + (r.height - (asc + desc)) / 2 + asc) * dpr) / dpr;
      ctx.fillText(ch, x, baseline);
    });
    tex.needsUpdate = true;

    uniforms.uRes.value.set(W, H);
    uniforms.uColor.value.set(...parseRgb(cs.color));
    // Small blocks: ~1/40 of the font size, never under 2 css px.
    uniforms.uBlock.value = Math.max(2, Math.round(fontPx / 40)) * dpr;
    // Small brush: touches only a part of a glyph.
    brushR = fontPx * 0.13;
    uniforms.uRadius.value = brushR * dpr;
    uniforms.uWarpR.value = fontPx * 0.3 * dpr;
    uniforms.uWarpMax.value = fontPx * 0.14 * dpr;
  }

  /* ── brush state (css px, relative to the canvas top-left) ── */
  const brush = createBrush();
  const ptr = brush.ptr;
  const t0 = performance.now();
  // Stretch: a spring (slightly underdamped, so it lives a little) chasing ptr.
  const warp = { x: 0, y: 0, vx: 0, vy: 0, s: 0 };

  /* ── render on demand: only while the brush is on or fading ── */
  let rafId = 0;
  let running = false;
  let busyUntil = 0; // the stretch's elastic return ends by this time
  let lastFrame = 0;
  const draw = () => {
    const now = performance.now();
    const dt = lastFrame ? Math.min(64, now - lastFrame) : 16;
    lastFrame = now;
    const H = uniforms.uRes.value.y;

    brush.update(now, dt, brushR);

    if (stretch) {
      // Semi-implicit Euler spring, sub-stepped so it's stable at low fps.
      const steps = Math.ceil(dt / 8);
      const h = dt / 1000 / steps;
      for (let i = 0; i < steps; i++) {
        warp.vx += ((ptr.x - warp.x) * 120 - warp.vx * 14) * h;
        warp.vy += ((ptr.y - warp.y) * 120 - warp.vy * 14) * h;
        warp.x += warp.vx * h;
        warp.y += warp.vy * h;
      }
      // Velocity smear, capped so a flick doesn't tear the glyph.
      const vs = 0.045;
      const cap = fontPxNow * 0.12;
      const vx = Math.max(-cap, Math.min(cap, warp.vx * vs));
      const vy = Math.max(-cap, Math.min(cap, warp.vy * vs));
      uniforms.uWarpPt.value.set(warp.x * dpr, H - warp.y * dpr);
      uniforms.uWarpVel.value.set(vx * dpr, -vy * dpr);
      uniforms.uWarpS.value = warp.s;
    }
    const list = brush.points(now);
    list.forEach(([x, y, st], i) => uniforms.uPts.value[i].set(x * dpr, H - y * dpr, st));
    uniforms.uPtCount.value = list.length;
    uniforms.uTime.value = (now - t0) / 1000;
    renderer.render(scene, cam);
  };
  const loop = () => {
    draw();
    // Runs while the brush is on (it breathes) or fading; stops once the
    // pointer has left and everything has morphed back. (busyUntil: a tween
    // made this frame isn't active for gsap.isTweening until the next tick.)
    const now = performance.now();
    if (
      brush.busy(now) ||
      Math.abs(warp.s) > 0.0005 ||
      gsap.isTweening(warp) ||
      now < busyUntil
    ) {
      rafId = requestAnimationFrame(loop);
    } else {
      running = false;
      lastFrame = 0;
    }
  };
  const kick = () => {
    if (running) return;
    running = true;
    rafId = requestAnimationFrame(loop);
  };

  layout();
  draw();
  canvas.style.visibility = "";
  // The canvas now shows the text, so hide the DOM glyphs (still selectable
  // and readable by screen readers). Restored on cleanup.
  target.style.setProperty("-webkit-text-fill-color", "transparent");

  let syncRaf = 0;
  const requestSync = () => {
    cancelAnimationFrame(syncRaf);
    syncRaf = requestAnimationFrame(() => {
      layout();
      draw();
    });
  };
  const ro = new ResizeObserver(requestSync);
  ro.observe(target);
  window.addEventListener("resize", requestSync);
  if (!inFlow) window.addEventListener("scroll", requestSync, true);

  /* ── hover: the brush follows the pointer ── */
  const onMove = (e: MouseEvent) => {
    // An in-flow canvas moves with the page, so read where it is now.
    const at = inFlow ? canvas.getBoundingClientRect() : box;
    const entered = brush.move(e.clientX - at.left, e.clientY - at.top);
    if (entered && stretch) {
      if (Math.abs(warp.s) < 0.0005) {
        warp.x = ptr.x;
        warp.y = ptr.y;
        warp.vx = warp.vy = 0;
      }
      gsap.to(warp, { s: 1, duration: 0.6, ease: "power2.out", overwrite: true });
    }
    kick();
  };
  const onLeave = () => {
    brush.leave();
    // Spring back with a small jelly wobble (strength dips below 0 briefly).
    if (stretch) {
      gsap.to(warp, { s: 0, duration: 1.1, ease: "elastic.out(1, 0.45)", overwrite: true });
      busyUntil = performance.now() + 1150;
    }
    kick();
  };
  target.addEventListener("mouseenter", onMove);
  target.addEventListener("mousemove", onMove);
  target.addEventListener("mouseleave", onLeave);

  return () => {
    cancelAnimationFrame(rafId);
    cancelAnimationFrame(syncRaf);
    ro.disconnect();
    window.removeEventListener("resize", requestSync);
    window.removeEventListener("scroll", requestSync, true);
    target.removeEventListener("mouseenter", onMove);
    target.removeEventListener("mousemove", onMove);
    target.removeEventListener("mouseleave", onLeave);
    brush.kill();
    gsap.killTweensOf(warp);
    target.style.removeProperty("-webkit-text-fill-color");
    // A disposed WebGL canvas keeps showing its last frame: hide it, or the
    // heading would stay painted while the DOM letters animate out.
    canvas.style.visibility = "hidden";
    renderer.dispose();
    tex.dispose();
    mat.dispose();
    geo.dispose();
  };
}
