"use client";

import { useEffect, useRef } from "react";

/*
 * Browser Back/Forward (toolbar button, mouse side button, trackpad swipe).
 *
 * The browser changes the URL first and then fires `popstate`; Next's router
 * listens for it on window and swaps the page synchronously. Listeners on
 * window run in the order they were added (capture or not), and Next adds its
 * own in an effect after hydration, so ours is added when this module first
 * loads, which is earlier. It holds the event while the current page plays its
 * normal exit to the new URL, then `finishHistoryExit()` hands the same
 * history state to Next.
 */

type Handler = (pathname: string) => boolean;

let active: { current: Handler } | null = null;
let replaying = false;

if (typeof window !== "undefined") {
  // With "auto", the browser jumps the old page to the target entry's scroll
  // position before popstate, so the exit would start from the wrong place.
  window.history.scrollRestoration = "manual";
  window.addEventListener("popstate", (event) => {
    if (replaying || !active) return;
    if (active.current(window.location.pathname)) event.stopImmediatePropagation();
  });
}

/** Lets Next's router render the history entry the browser already moved to. */
export function finishHistoryExit() {
  replaying = true;
  // The screen is covered by now; the new page starts at the top, as on a click.
  window.scrollTo(0, 0);
  try {
    window.dispatchEvent(new PopStateEvent("popstate", { state: window.history.state }));
  } finally {
    replaying = false;
  }
}

/**
 * `onExit(pathname)` runs when the user goes Back/Forward to another page.
 * Return true if the page started its exit (it must then call
 * `finishHistoryExit()` when done); return false to let Next handle it as usual.
 */
export function useHistoryExit(onExit: Handler) {
  const handlerRef = useRef(onExit);
  useEffect(() => {
    handlerRef.current = onExit;
  });

  useEffect(() => {
    active = handlerRef;
    return () => {
      if (active === handlerRef) active = null;
    };
  }, []);
}
