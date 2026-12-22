"use client";

import { useEffect, useImperativeHandle, useRef, useState, useSyncExternalStore, type Ref } from "react";
import { createPortal } from "react-dom";
import Image from "next/image";
import gsap from "gsap";

export type ContactHandle = {
  /** `origin`: the button the orb peels off. `fromHistory`: Back/Forward already set the URL. */
  open: (origin: HTMLElement | null, fromHistory?: boolean) => void;
  close: (fromHistory?: boolean) => void;
  /** Page exit: fade away at once, no flight. */
  dismiss: () => void;
  isOpen: () => boolean;
};

type Bubble = { id: number; from: "me" | "you"; text: string; status?: "sending" | "sent" | "failed" };

const ORB = 56;
const HASH = "#talk";
const GREETING = [
  "Hi, I'm Francis.",
  "Got a project, a role, or just want to say hi? Write it here. It lands straight in my inbox.",
];

/**
 * "Talk with me": the black button pinches off a circle, the circle swoops
 * down to the bottom-right corner, lands, and blooms into a message sheet
 * (iOS-style). Closing runs it backwards: the sheet folds into the circle and
 * the circle flies home into the button.
 */
export default function ContactSheet({ ref }: { ref?: Ref<ContactHandle> }) {
  // The sheet is portalled to <body> (a transformed ancestor would trap `fixed`), so client only.
  const mounted = useSyncExternalStore(
    () => () => {},
    () => true,
    () => false,
  );
  const [bubbles, setBubbles] = useState<Bubble[]>([]);
  const [typing, setTyping] = useState(false);
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [message, setMessage] = useState("");
  const [trap, setTrap] = useState("");
  const [error, setError] = useState<{ text: string; field?: string } | null>(null);
  const [sending, setSending] = useState(false);

  const rootRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const orbRef = useRef<HTMLDivElement>(null);
  const panelRef = useRef<HTMLDivElement>(null);
  const inkRef = useRef<HTMLDivElement>(null);
  const threadRef = useRef<HTMLDivElement>(null);
  const composerRef = useRef<HTMLFormElement>(null);
  const textRef = useRef<HTMLTextAreaElement>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const emailRef = useRef<HTMLInputElement>(null);

  const openRef = useRef(false);
  const pushedRef = useRef(false);
  const originRef = useRef<HTMLElement | null>(null);
  const tlRef = useRef<gsap.core.Timeline | null>(null);
  const openedAtRef = useRef(0);
  const greetedRef = useRef(false);
  const idRef = useRef(0);
  const timersRef = useRef<number[]>([]);
  /** Greeting/reply lines queued but not shown yet. */
  const pendingRef = useRef<string[]>([]);

  useEffect(
    () => () => {
      tlRef.current?.kill();
      timersRef.current.forEach((t) => window.clearTimeout(t));
      document.documentElement.style.overflow = "";
    },
    [],
  );

  const later = (fn: () => void, ms: number) => {
    timersRef.current.push(window.setTimeout(fn, ms));
  };
  const reduced = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* ── Geometry ─────────────────────────────────────────────────── */
  /** Centre of the landing circle: the panel's bottom-right corner, inset by a radius. */
  const corner = () => {
    const r = panelRef.current!.getBoundingClientRect();
    return { x: r.right - ORB / 2, y: r.bottom - ORB / 2 };
  };
  /** The panel clipped down to the landing circle (t = 0) or fully open (t = 1). */
  const panelClip = (t: number) => {
    const p = panelRef.current!;
    const w = p.offsetWidth;
    const h = p.offsetHeight;
    const top = (h - ORB) * (1 - t);
    const left = (w - ORB) * (1 - t);
    const round = ORB / 2 + (26 - ORB / 2) * t;
    return `inset(${top}px 0px 0px ${left}px round ${round}px)`;
  };

  /**
   * Fly the orb along a swooping arc (out sideways first, then down), and
   * stretch it along its velocity so it reads like a drop of ink in flight.
   */
  const fly = (
    tl: gsap.core.Timeline,
    from: { x: number; y: number },
    to: { x: number; y: number },
    at: number,
    duration: number,
  ) => {
    const orb = orbRef.current!;
    const ctrl = { x: to.x, y: from.y - Math.min(120, Math.abs(to.y - from.y) * 0.35) };
    const st = { t: 0 };
    let px = from.x;
    let py = from.y;
    tl.to(
      st,
      {
        t: 1,
        duration,
        ease: "power3.inOut",
        onUpdate: () => {
          const t = st.t;
          const u = 1 - t;
          const x = u * u * from.x + 2 * u * t * ctrl.x + t * t * to.x;
          const y = u * u * from.y + 2 * u * t * ctrl.y + t * t * to.y;
          const vx = x - px;
          const vy = y - py;
          px = x;
          py = y;
          const speed = Math.hypot(vx, vy);
          const s = 1 + Math.min(0.38, speed / 55);
          gsap.set(orb, {
            x,
            y,
            rotation: speed > 0.5 ? (Math.atan2(vy, vx) * 180) / Math.PI : 0,
            scaleX: s,
            scaleY: 1 / s,
          });
        },
      },
      at,
    );
  };

  /* ── Chat ─────────────────────────────────────────────────────── */
  const push = (b: Omit<Bubble, "id">) => {
    idRef.current += 1;
    const id = idRef.current;
    setBubbles((list) => [...list, { ...b, id }]);
    return id;
  };
  /** Francis "types" for a moment, then the bubble pops in. */
  const reply = (texts: string[], startMs: number) => {
    pendingRef.current.push(...texts);
    let t = startMs;
    texts.forEach((text) => {
      later(() => setTyping(true), t);
      t += 650 + Math.min(900, text.length * 12);
      later(() => {
        setTyping(false);
        pendingRef.current = pendingRef.current.filter((x) => x !== text);
        push({ from: "you", text });
      }, t);
      t += 250;
    });
  };
  /** Show whatever is still queued right away (a send or a close cuts the typing short). */
  const flush = () => {
    timersRef.current.forEach((t) => window.clearTimeout(t));
    timersRef.current = [];
    setTyping(false);
    pendingRef.current.forEach((text) => push({ from: "you", text }));
    pendingRef.current = [];
  };

  // New bubbles spring up from the composer; the thread follows to the bottom.
  useEffect(() => {
    const thread = threadRef.current;
    if (!thread) return;
    const all = thread.querySelectorAll<HTMLElement>("[data-bubble]");
    const last = all[all.length - 1];
    if (last && !last.dataset.shown) {
      last.dataset.shown = "1";
      if (!reduced()) {
        const mine = last.dataset.from === "me";
        gsap.fromTo(
          last,
          { y: mine ? 46 : 14, scale: mine ? 0.92 : 0.6, opacity: 0, transformOrigin: mine ? "100% 100%" : "0% 100%" },
          { y: 0, scale: 1, opacity: 1, duration: mine ? 0.55 : 0.5, ease: "back.out(1.6)" },
        );
      }
    }
    thread.scrollTo({ top: thread.scrollHeight, behavior: reduced() ? "auto" : "smooth" });
  }, [bubbles, typing]);

  const shake = () => {
    if (reduced() || !composerRef.current) return;
    gsap.fromTo(
      composerRef.current,
      { x: 0 },
      { keyframes: { x: [0, -8, 7, -5, 3, 0] }, duration: 0.42, ease: "power2.out" },
    );
  };

  const fail = (text: string, field?: string) => {
    setError({ text, field });
    shake();
    const el = field === "name" ? nameRef.current : field === "email" ? emailRef.current : textRef.current;
    el?.focus();
  };

  const send = async () => {
    if (sending) return;
    const n = name.trim();
    const e = email.trim();
    const m = message.trim();
    if (!n) return fail("Add your name so I know who's writing.", "name");
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e)) return fail("Add an email I can reply to.", "email");
    if (m.length < 2) return fail("Write a message first.", "message");
    setError(null);
    setSending(true);
    flush();
    const id = push({ from: "me", text: m, status: "sending" });
    setMessage("");
    if (textRef.current) textRef.current.style.height = "";
    const status = (s: Bubble["status"]) =>
      setBubbles((list) => list.map((b) => (b.id === id ? { ...b, status: s } : b)));
    // Not sent: the bubble drops back into the composer, text and all.
    const takeBack = () => {
      const el = threadRef.current?.querySelector<HTMLElement>(`[data-bubble-id="${id}"]`);
      const done = () => {
        setBubbles((list) => list.filter((b) => b.id !== id));
        setMessage(m);
      };
      if (!el || reduced()) return done();
      gsap.to(el, { y: 40, scale: 0.9, opacity: 0, duration: 0.35, ease: "power2.in", onComplete: done });
    };
    try {
      const res = await fetch("/api/contact", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: n,
          email: e,
          message: m,
          company: trap,
          elapsed: Date.now() - openedAtRef.current,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { ok?: boolean; error?: string; field?: string };
      if (!res.ok || !data.ok) {
        status("failed");
        takeBack();
        fail(data.error ?? "Couldn't send that one. Please try again.", data.field);
        return;
      }
      status("sent");
      reply([`Got it, ${n.split(" ")[0]}. I'll reply to ${e}.`], 500);
    } catch {
      status("failed");
      takeBack();
      fail("You seem to be offline. Try again in a moment.");
    } finally {
      setSending(false);
    }
  };

  /* ── Open / close ─────────────────────────────────────────────── */
  const lockScroll = (on: boolean) => {
    document.documentElement.style.overflow = on ? "hidden" : "";
  };

  const open = (origin: HTMLElement | null, fromHistory = false) => {
    const root = rootRef.current;
    const panel = panelRef.current;
    const orb = orbRef.current;
    const ink = inkRef.current;
    const backdrop = backdropRef.current;
    if (!root || !panel || !orb || !ink || !backdrop || openRef.current) return;
    openRef.current = true;
    originRef.current = origin;
    openedAtRef.current = Date.now();
    if (fromHistory) pushedRef.current = true;
    else if (window.location.hash !== HASH) {
      window.history.pushState(window.history.state, "", HASH);
      pushedRef.current = true;
    }
    lockScroll(true);
    setError(null);
    root.style.pointerEvents = "auto";

    const parts = panel.querySelectorAll<HTMLElement>("[data-part]");
    tlRef.current?.kill();
    const tl = gsap.timeline({
      onComplete: () => {
        textRef.current?.focus({ preventScroll: true });
        if (!greetedRef.current) {
          greetedRef.current = true;
          reply(GREETING, 150);
        }
      },
    });
    tlRef.current = tl;
    tl.to(backdrop, { autoAlpha: 1, duration: 0.6, ease: "power2.out" }, 0);

    if (reduced() || !origin) {
      gsap.set(panel, { autoAlpha: 0, clipPath: panelClip(1) });
      gsap.set(ink, { opacity: 0 });
      tl.to(panel, { autoAlpha: 1, duration: 0.3 }, 0).set(parts, { y: 0, opacity: 1 }, 0);
      return;
    }

    // 1. The button pinches off a circle of ink.
    const b = origin.getBoundingClientRect();
    const start = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    const end = corner();
    gsap.set(panel, { autoAlpha: 0, clipPath: panelClip(0) });
    gsap.set(ink, { opacity: 1 });
    gsap.set(parts, { y: 18, opacity: 0 });
    gsap.set(orb, {
      autoAlpha: 1,
      xPercent: -50,
      yPercent: -50,
      x: start.x,
      y: start.y,
      width: b.width,
      height: b.height,
      borderRadius: 0,
      rotation: 0,
      scaleX: 1,
      scaleY: 1,
    });
    tl.to(orb, { width: ORB, height: ORB, borderRadius: ORB / 2, duration: 0.42, ease: "expo.inOut" }, 0)
      .to(origin, { scale: 0.94, duration: 0.18, ease: "power2.out", yoyo: true, repeat: 1 }, 0);

    // 2. It swoops down to the corner...
    fly(tl, start, end, 0.26, 0.72);

    // 3. ...lands with a little squash...
    tl.set(orb, { x: end.x, y: end.y, rotation: 0 }, 0.98)
      .fromTo(orb, { scaleX: 1.16, scaleY: 0.86 }, { scaleX: 1, scaleY: 1, duration: 0.42, ease: "elastic.out(1, 0.45)" }, 0.98);

    // 4. ...and blooms into the sheet.
    const st = { t: 0 };
    tl.set(panel, { autoAlpha: 1, clipPath: panelClip(0) }, 1.06)
      .set(orb, { autoAlpha: 0 }, 1.08)
      .to(
        st,
        { t: 1, duration: 0.85, ease: "expo.out", onUpdate: () => { panel.style.clipPath = panelClip(st.t); } },
        1.06,
      )
      .to(ink, { opacity: 0, duration: 0.45, ease: "power2.out" }, 1.2)
      .to(parts, { y: 0, opacity: 1, duration: 0.7, stagger: 0.06, ease: "expo.out" }, 1.28);
  };

  const reset = () => {
    const root = rootRef.current;
    if (root) root.style.pointerEvents = "none";
    gsap.set([panelRef.current, orbRef.current, backdropRef.current], { autoAlpha: 0 });
    setTyping(false);
    lockScroll(false);
  };

  const close = (fromHistory = false) => {
    if (!openRef.current) return;
    // Opened with its own history entry: go back, and let the page's
    // popstate handler call close(true).
    if (!fromHistory && pushedRef.current) {
      window.history.back();
      return;
    }
    openRef.current = false;
    pushedRef.current = false;
    if (!fromHistory && window.location.hash === HASH) {
      window.history.replaceState(window.history.state, "", window.location.pathname + window.location.search);
    }
    flush();

    const panel = panelRef.current!;
    const orb = orbRef.current!;
    const ink = inkRef.current!;
    const origin = originRef.current;
    const parts = panel.querySelectorAll<HTMLElement>("[data-part]");
    tlRef.current?.kill();
    const tl = gsap.timeline({
      onComplete: () => {
        reset();
        origin?.focus({ preventScroll: true });
      },
    });
    tlRef.current = tl;
    tl.to(backdropRef.current, { autoAlpha: 0, duration: 0.6, ease: "power2.inOut" }, 0.2);

    const b = origin?.getBoundingClientRect();
    const onScreen = b && b.bottom > 0 && b.top < window.innerHeight;
    if (reduced() || !b || !onScreen || Number(gsap.getProperty(panel, "autoAlpha")) < 1) {
      tl.to([panel, orb], { autoAlpha: 0, duration: 0.3, ease: "power2.in" }, 0);
      return;
    }

    // Fold the sheet back into the circle...
    const st = { t: 1 };
    const end = corner();
    tl.to(parts, { y: 12, opacity: 0, duration: 0.22, stagger: { amount: 0.08, from: "end" }, ease: "power2.in" }, 0)
      .to(ink, { opacity: 1, duration: 0.3, ease: "power2.in" }, 0.08)
      .to(
        st,
        { t: 0, duration: 0.55, ease: "expo.inOut", onUpdate: () => { panel.style.clipPath = panelClip(st.t); } },
        0.08,
      )
      .set(orb, { autoAlpha: 1, x: end.x, y: end.y, width: ORB, height: ORB, borderRadius: ORB / 2, rotation: 0, scaleX: 1, scaleY: 1 }, 0.6)
      .set(panel, { autoAlpha: 0 }, 0.62);

    // ...then fly it home and melt it back into the button.
    const home = { x: b.left + b.width / 2, y: b.top + b.height / 2 };
    fly(tl, end, home, 0.62, 0.68);
    tl.set(orb, { rotation: 0, scaleX: 1, scaleY: 1 }, 1.3)
      .to(orb, { width: b.width, height: b.height, borderRadius: 0, duration: 0.34, ease: "expo.out" }, 1.3)
      .to(orb, { autoAlpha: 0, duration: 0.2, ease: "power1.out" }, 1.5);
  };

  const dismiss = () => {
    if (!openRef.current) return;
    openRef.current = false;
    pushedRef.current = false;
    tlRef.current?.kill();
    flush();
    tlRef.current = gsap.timeline({ onComplete: reset }).to(
      [panelRef.current, orbRef.current, backdropRef.current],
      { autoAlpha: 0, duration: 0.35, ease: "power2.in" },
    );
  };

  useImperativeHandle(ref, () => ({ open, close, dismiss, isOpen: () => openRef.current }));

  // Escape closes from anywhere (focus may still be on the page while it opens).
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && openRef.current) close();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // close only reads refs.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Tab stays inside the sheet.
  const onKeyDown = (e: React.KeyboardEvent) => {
    if (e.key !== "Tab") return;
    const items = Array.from(
      panelRef.current?.querySelectorAll<HTMLElement>("button:not([disabled]), input:not([tabindex='-1']), textarea") ?? [],
    );
    if (!items.length) return;
    const first = items[0];
    const last = items[items.length - 1];
    if (e.shiftKey && document.activeElement === first) {
      e.preventDefault();
      last.focus();
    } else if (!e.shiftKey && document.activeElement === last) {
      e.preventDefault();
      first.focus();
    }
  };

  const field =
    "h-10 w-full min-w-0 rounded-full bg-black/[0.05] px-4 text-sm text-black outline-none transition-shadow placeholder:text-black/35 focus:ring-1 focus:ring-black";
  const bad = (f: string) => (error?.field === f ? " ring-1 ring-red-500" : "");

  if (!mounted) return null;
  return createPortal(
    <div ref={rootRef} className="fixed inset-0 z-100" style={{ pointerEvents: "none" }}>
      <div
        ref={backdropRef}
        className="absolute inset-0 bg-black/25 opacity-0 backdrop-blur-[2px]"
        style={{ visibility: "hidden" }}
        onClick={() => close()}
        aria-hidden
      />

      <div
        ref={orbRef}
        aria-hidden
        className="pointer-events-none fixed left-0 top-0 bg-[#1c1c1e] shadow-[0_0_0_1px_rgba(255,255,255,0.14),0_12px_30px_-8px_rgba(0,0,0,0.5)] will-change-transform"
        style={{ visibility: "hidden", width: ORB, height: ORB, borderRadius: ORB / 2 }}
      />

      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-labelledby="talk-title"
        onKeyDown={onKeyDown}
        className="fixed bottom-3 right-3 flex flex-col overflow-hidden bg-white shadow-[0_30px_80px_-20px_rgba(0,0,0,0.45)] sm:bottom-6 sm:right-6"
        style={{
          visibility: "hidden",
          width: "min(25rem, calc(100vw - 1.5rem))",
          height: "min(38rem, calc(100svh - 1.5rem))",
        }}
      >
        {/* Header */}
        <div className="flex shrink-0 items-center gap-3 bg-black px-4 pb-4 pt-4 text-white">
          <div data-part className="relative">
            <div className="relative h-10 w-10 overflow-hidden rounded-full bg-white/10">
              <Image src="/assets/profile1.webp" alt="" fill sizes="40px" className="object-cover" />
            </div>
            <span className="absolute bottom-0 right-0 h-2.5 w-2.5 rounded-full bg-[#34c759] ring-2 ring-black" />
          </div>
          <div data-part className="min-w-0 flex-1">
            <p id="talk-title" className="truncate text-[0.95rem] font-medium leading-tight tracking-tight">
              Francis Oliver
            </p>
            <p className="truncate text-xs leading-tight text-white/50">Replies by email</p>
          </div>
          <button
            data-part
            type="button"
            onClick={() => close()}
            aria-label="Close"
            className="flex h-9 w-9 items-center justify-center rounded-full bg-white/10 text-white transition-colors hover:bg-white/20 focus-visible:outline focus-visible:outline-1 focus-visible:outline-white"
          >
            <svg width="12" height="12" viewBox="0 0 12 12" aria-hidden>
              <path d="M1 1l10 10M11 1L1 11" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
            </svg>
          </button>
        </div>

        {/* Thread */}
        <div
          ref={threadRef}
          data-part
          className="flex min-h-0 flex-1 flex-col gap-1.5 overflow-y-auto overscroll-contain px-4 py-4"
          aria-live="polite"
        >
          <p className="mb-2 text-center text-[0.65rem] uppercase tracking-wide text-black/35">Today</p>
          {bubbles.map((b) => (
            <div
              key={b.id}
              data-bubble
              data-bubble-id={b.id}
              data-from={b.from}
              className={`flex flex-col ${b.from === "me" ? "items-end" : "items-start"}`}
            >
              <p
                className={`max-w-[82%] whitespace-pre-wrap break-words px-3.5 py-2 text-sm leading-snug ${
                  b.from === "me"
                    ? "rounded-[18px] rounded-br-md bg-black text-white"
                    : "rounded-[18px] rounded-bl-md bg-black/[0.06] text-black"
                } ${b.status === "failed" ? "opacity-50" : ""}`}
              >
                {b.text}
              </p>
              {b.status && (
                <span
                  className={`mt-1 px-1 text-[0.65rem] ${b.status === "failed" ? "text-red-500" : "text-black/40"}`}
                >
                  {b.status === "sending" ? "Sending…" : b.status === "sent" ? "Delivered" : "Not delivered"}
                </span>
              )}
            </div>
          ))}
          {typing && (
            <div data-typing className="flex items-start" aria-label="Francis is typing">
              <div className="flex items-center gap-1 rounded-[18px] rounded-bl-md bg-black/[0.06] px-3.5 py-3">
                {[0, 1, 2].map((i) => (
                  <span
                    key={i}
                    className="h-1.5 w-1.5 animate-[talk-dot_1.1s_ease-in-out_infinite] rounded-full bg-black/40"
                    style={{ animationDelay: `${i * 0.15}s` }}
                  />
                ))}
              </div>
            </div>
          )}
        </div>

        {/* Composer */}
        <form
          ref={composerRef}
          data-part
          noValidate
          onSubmit={(e) => {
            e.preventDefault();
            void send();
          }}
          className="shrink-0 border-t border-black/10 bg-white px-3 pb-3 pt-3"
        >
          {/* Honeypot: hidden from people, filled in by bots. */}
          <input
            type="text"
            name="company"
            tabIndex={-1}
            autoComplete="off"
            value={trap}
            onChange={(e) => setTrap(e.target.value)}
            className="absolute -left-[9999px] h-px w-px opacity-0"
            aria-hidden
          />
          <div className="mb-2 flex gap-2">
            <input
              ref={nameRef}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="Your name"
              autoComplete="name"
              maxLength={80}
              aria-label="Your name"
              aria-invalid={error?.field === "name"}
              className={field + bad("name")}
            />
            <input
              ref={emailRef}
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="Email"
              type="email"
              inputMode="email"
              autoComplete="email"
              maxLength={254}
              aria-label="Your email"
              aria-invalid={error?.field === "email"}
              className={field + bad("email")}
            />
          </div>
          <div
            className={`flex items-end gap-2 rounded-[22px] bg-black/[0.05] py-1.5 pl-4 pr-1.5 transition-shadow focus-within:ring-1 focus-within:ring-black${bad("message")}`}
          >
            <textarea
              ref={textRef}
              value={message}
              rows={1}
              maxLength={5000}
              placeholder="Message"
              aria-label="Message"
              aria-invalid={error?.field === "message"}
              onChange={(e) => {
                setMessage(e.target.value);
                const t = e.target;
                t.style.height = "";
                t.style.height = `${Math.min(t.scrollHeight, 132)}px`;
              }}
              onKeyDown={(e) => {
                // Enter sends (desktop); Shift+Enter, or any Enter on a phone, adds a line.
                if (e.key === "Enter" && !e.shiftKey && window.matchMedia("(pointer: fine)").matches) {
                  e.preventDefault();
                  void send();
                }
              }}
              className="max-h-[132px] min-h-[28px] flex-1 resize-none bg-transparent py-1 text-sm leading-[20px] text-black outline-none placeholder:text-black/35"
            />
            <button
              type="submit"
              disabled={sending}
              aria-label="Send"
              className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-black text-white transition-[transform,opacity] duration-300 ease-out disabled:opacity-40 ${
                message.trim() ? "scale-100 opacity-100" : "scale-90 opacity-30"
              }`}
            >
              <svg width="14" height="14" viewBox="0 0 14 14" aria-hidden>
                <path d="M7 12V2M2.5 6.5L7 2l4.5 4.5" stroke="currentColor" strokeWidth="1.8" fill="none" strokeLinecap="round" strokeLinejoin="round" />
              </svg>
            </button>
          </div>
          <p
            role="alert"
            className={`overflow-hidden px-2 text-xs text-red-500 transition-[max-height,opacity,margin] duration-300 ${
              error ? "mt-2 max-h-10 opacity-100" : "mt-0 max-h-0 opacity-0"
            }`}
          >
            {error?.text}
          </p>
        </form>

        {/* The ink the circle was made of; it drains as the sheet blooms. */}
        <div ref={inkRef} aria-hidden className="pointer-events-none absolute inset-0 bg-[#1c1c1e]" />
      </div>
    </div>,
    document.body,
  );
}
