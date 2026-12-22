---
name: portfolio-motion
description: Motion and UI conventions for this portfolio (GSAP mask-split reveals, clip-path curtains, Lenis, Framer Motion springs, the three.js pixel shader). Use when adding or changing any animation, page transition, hover effect, or visual component in this repo.
---

# Portfolio motion & UI conventions

The site is an editorial black/white Next.js 16 (App Router) + Tailwind v4 portfolio. Font: Poppins via `--font-sans`. Uppercase display type with tight negative tracking (`tracking-[-0.06em]`..`[-0.15em]`, `leading` ~0.8-1).

## Libraries and when to use each
- **GSAP** (`gsap`, plus `@gsap/react`): every timeline-based intro/outro. In new code, use `useGSAP(() => {...}, { scope: ref })` from `@gsap/react` instead of raw `useEffect`, so tweens get cleaned up automatically. All GSAP plugins (SplitText, ScrollTrigger, Flip, CustomEase) ship in the `gsap` package; register them with `gsap.registerPlugin`.
- **Framer Motion** (`framer-motion`): small interactive UI with layout animation (see `app/about/TalkButton.tsx`: spring `stiffness 300, damping 25`, `AnimatePresence mode="popLayout"`).
- **Lenis** (`lenis`): smooth scroll; see `app/gallery/GallerySmoothScroll.tsx`. Pair with ScrollTrigger via `lenis.on("scroll", ScrollTrigger.update)` if you add scroll-driven tweens.
- **three / @react-three/fiber / @react-three/drei**: WebGL. The existing `app/components/PixelShaderOverlay.tsx` uses raw three for a hover pixelation shader over DOM text; prefer R3F for new 3D scenes.
- **tw-animate-css**: Tailwind utility animations (`animate-in fade-in slide-in-from-bottom-4`, etc.) for simple enter effects.
- **cn()** in `lib/utils.ts` (clsx + tailwind-merge) for conditional class names.
- **lucide-react** for icons.

## House motion patterns (reuse these, don't invent new ones)
- **Mask-split reveal**: wrap each char/word in `overflow-hidden inline-block` (`verticalAlign: bottom`), animate the inner span from `yPercent: 110-120` (often with `skewX: 6-12`) to 0. Eases: `expo.out`; staggers 0.012 (words) to 0.055 (chars).
- **Exit**: inner spans go to `yPercent: 130` with `power2.in`/`power3.in`.
- **Clip-path curtains/wipes**: `inset(100% 0% 0% 0%)` → `inset(0%...)` with `expo.inOut`/`power3.inOut`; image reveals use `inset(0 100% 100% 0)` → `inset(0 0 0 0)`.
- **CSS-transition curve**: `cubic-bezier(0.22, 1, 0.36, 1)` (durations 450-1100ms); nav uses `cubic-bezier(0.16, 1, 0.3, 1)`.
- **Grayscale → color** on image hover/open.
- Cross-page intro handoff: landing sets `sessionStorage["about-intro-source"] = "landing"` before routing to `/about`, which then plays its full intro.

## Rules
- Animated components are client components (`"use client"`); keep `page.tsx` files as server components exporting `metadata` where possible.
- Set GSAP initial states in `useLayoutEffect`/`useGSAP` before paint to avoid a flash of unstyled content.
- Kill timelines on unmount and on re-trigger (`tlRef.current?.kill()`).
- Respect `prefers-reduced-motion` in new work (`gsap.matchMedia()` or Framer's `useReducedMotion`).
- Images go through `next/image`; allowed qualities are set in `next.config.ts` (`images.qualities`).

## Resize-safe animation (learned the hard way)
- Never bake `window.innerWidth/innerHeight` pixel values into a timeline: if the window resizes or a phone rotates mid-intro, the tween keeps animating to stale geometry (the landing strip once vanished off-screen this way). Express geometry in CSS (`%`, `calc()`, `max()`), tween a unitless CSS variable (see `STRIP_CLIP_PROGRESS` in `app/page.tsx`), or use `xPercent`/`yPercent`.
- Use `useGSAP` (registered once per file with `gsap.registerPlugin(useGSAP)`) so timelines are reverted on unmount and under Strict Mode's double mount. Use `gsap.set` inside the timeline (not `el.style.x = …`) so revert can undo it.
- Big display type that must stay on one line gets `whitespace-nowrap` plus a fluid size capped by width and height, e.g. `text-[min(16rem,calc((100vw-3rem)/6),calc(55svh-8rem))]`. Measure the word's width/em ratio in the browser before choosing the divisor.
- Full-screen layouts use `h-svh` (stable when mobile toolbars show or hide), not `h-screen`/`100vh`.
- `short:` variant (`@media (max-height: 30rem)`, defined in `globals.css`) tightens layouts on landscape phones.
- Fixed decorative layers (e.g. project preview frames) are fixed only from `lg` up; below that they go in normal flow so they can never cover text. On desktop their width comes from a CSS variable (`--pf-w`) that the text column subtracts.
- In a scrolling flex column, give content children `shrink-0`: an `overflow-*` child otherwise shrinks to zero height.
- WebGL/hover effects (`PixelShaderOverlay`) render on demand only, are skipped on `(hover: none)` touch devices and `prefers-reduced-motion`, and cap DPR at 2.

## Pixel hover (`app/components/PixelShaderOverlay.tsx`)
- Usage: `<PixelShaderOverlay targetRef={h1Ref} charSelector=".char-inner" enabled={...} />`. The selector must match one element per letter (inline spans are fine, and keep kerning).
- The canvas draws the whole heading and the DOM text gets `-webkit-text-fill-color: transparent` while it's live. It replaces the glyphs rather than overlaying them, which is what removed the old ghost/shadow. Cleanup restores the DOM text, so set `enabled={false}` (HeroText: `suspendShader`) before any exit animation moves the letters.
- Brush, not per-letter: only ink within `fontPx * 0.13` of the brush pixelates, in blocks of `max(2, fontPx/40)` css px. The brush glides after the pointer (exponential follow, ~55 ms time constant), fades in over 0.45s and out over 0.6s, and drops trail points every 0.3 radius that fade over 800 ms, so the area left behind morphs back.
- Breathing: each block is a square scaled 55–92% around its centre and dimmed to 70–100%, driven by `uTime` with a per-block phase/speed plus a slow diagonal wave. The dissolve threshold drifts too, so the brush edge shimmers.
- Render loop runs while the brush is on (breathing needs frames) or fading, and stops after leave. `busyUntil` covers tweens created this frame.

- Stretch (`stretch` prop, landing headings only): `warp()` in the shader pulls ink toward a spring point chasing the pointer (stiffness 120, damping 14), radius `0.3 * fontPx`, plus a capped velocity smear. Displacement is capped at `0.14 * fontPx`, inside the canvas padding (`0.26 * fontPx` when stretching). On leave, strength returns via `elastic.out(1, 0.45)` for a jelly settle. The pixel brush samples through the same warp.

## Shared pixel brush (`lib/pixelBrush.ts`)
- `BRUSH_GLSL` (brush strength, hash, `breathOf`, `blockSquare`, `dissolve`) and `createBrush()` (glide, 800 ms trail, fade in/out, `busy()`) are used by both overlays. Change the feel there once, not per component.

## About photo stack (`AboutPageClient.tsx`)
- `profileRef` (sized box, intro/exit clip-path, `role="button"`) holds the black card (always the back, zIndex 0) and three photo layers (`PROFILE_PHOTOS`). `stackOrderRef` maps depth → photo; zIndex is `3 - depth`.
- Poses: `STACK_HOVER[depth]`. The front leans right (`rotation 4, xPercent 7`), and layers behind fan left (−3°, −7°, black −11°) at 0.06s stagger. At rest the back layers are tucked (`scale 0.9`, `autoAlpha 0`). Visibility is a separate 0.12s `autoAlpha` tween: it pops on as a layer starts sliding out, and turns off only at the end of the tuck-in. A long fade made the layers look like they came out of a shadow.
- Click/Enter/Space cycles: the front swings out right (`xPercent 30, rotation 10`, 0.32s `power2.in`), the next photo moves to the front at 0.1s, the outgoing photo's zIndex drops at 0.32s, and it files into the back slot. Clicks during a cycle are ignored. Hover changes during a cycle are applied when it completes.
- Word masks (`.para-outer`) carry `padding/margin-inline: ±0.12em`, so tight tracking doesn't clip the last glyph. Keep the same trick on any mask-split text.

## About background grid (`AboutPageClient.tsx`)
- A static CSS grid, not a canvas: two 1px `linear-gradient`s at `rgba(0,0,0,0.09)`, cell `--cell: clamp(18px, 100vw/52, 32px)`, at `absolute inset-0 -z-10` in the `relative isolate` root. The black section paints over it.
- Home → About: the grid starts at `opacity: 0, --k: 2.6` (`--k` scales the oval). The bar-fill timeline fades it in (1.4s) and settles `--k → 1` (2.1s `power3.inOut`) from 0.3s, so the lines grow in from the edges. The bar's `.set`/`.call` are pinned at 1.02s so the longer grid tweens can't delay the hero intro. The About → Home exit fades the grid out at 0.05s.
- `--grid-mask` is a radial-gradient oval that hides the grid around the top-left content: phone `ellipse 80% 44% at 35% 30%`, `sm+` `ellipse 48% 42% at 28% 16%`. It's applied as `mask-image` and `-webkit-mask-image`.

## Page transitions (`lib/pageTransition.ts`)
- Helpers: `setIntroSource`/`takeIntroSource` (sessionStorage flags, read once by the arriving page), `riseCurtain(tl, el, at)` (the two-step bottom→46%→full rise), `retractCurtain` (leaves upward). Each page owns a `fixed inset-0 z-120 bg-black` curtain.
- Two hand-offs: **covered**, where the leaving page's curtain stays down and the arriving page starts black and retracts it (Home with `home-intro-source = about|gallery|projects`; Gallery and Projects with `COVERED_INTRO[href] = covered`); and **About**, where the leaving page retracts the curtain itself before `router.push`, because About plays its own bar-fill intro on white (`about-intro-source = landing`).
- Routes: every pair among Home, About, Gallery and Projects animates (`handleExit` in `app/page.tsx`, `runExit` in the others, from the top nav and footer links). Resume navigates normally.
- The curtain's rendered style is always `CURTAIN_BELOW`; the intro sets it FULL inside `useGSAP`. Rendering it from the sessionStorage flag causes a hydration mismatch.
- A leaving page calls `router.prefetch(href)` at the start of its exit, so the push at the end is instant.

## Gallery (`app/gallery/`)
- `GalleryPageClient`: Lenis is driven by `gsap.ticker` (`autoRaf: false`, `lenis.on("scroll", ScrollTrigger.update)`, `lagSmoothing(0)` restored on unmount); `lenis/dist/lenis.css` makes `lenis.stop()` lock scrolling. The header keeps the original `.GALLERY` + `TopRightNav` design. Title letters are split into masked `.gal-char` spans that start hidden in the server HTML (inline `translateY(115%)`, so tween `fromTo` with `y: 0`), and they get the pixel/stretch shader with `inFlow` after the intro.
- Exits drop only what's in view (`[data-exit]`, title chars, nav, the `[data-rule]` line), then the curtain rises.
- `CloudsSection`: sticky side panel (a scrubbed progress line, plus a frame counter: a 01–08 reel paced evenly by scroll, `floor(progress × n)` from page top to the wall's end, tweened with `expo.out` 1.1s, so it rolls through every number in between; per-photo triggers fired out of order because the columns are staggered; its mask has `px/-mx 0.12em` so the last digit isn't clipped) plus a staggered "sky wall". Column offsets use the CSS `translate` property (it composes with GSAP's `transform`); per-column scrub drift uses `gsap.matchMedia`, off for reduced motion. Photos reveal with `ScrollTrigger.batch` (clip rises from below, inner scale 1.35→1, then the caption), and only once the intro sets `ready`. A "VIEW 0n" cursor pill shows on fine pointers.
- `CloudLightbox`: a FLIP from the tile to a CSS-sized 3:4 stage (only x/y/scale tween, so it's resize-safe), grayscale→colour, and back to whichever tile is current (scrolling it into view first). Browsing uses a 9×12 pixel dissolve that sweeps in the direction of travel. It handles Esc/←/→, Tab trapping, swipe and a filmstrip, and puts focus back on the tile.
- `GalleryFooter`: a black band with a "LOOK UP" marquee driven by `lenis.velocity` (speed, direction, skew), running only while on screen.
- Gotcha: Tailwind v4 `scale-*`/`translate-*`/`rotate-*` set the individual CSS properties, which multiply with GSAP's `transform`. Never give a GSAP-scaled element a `scale-0` class; set its initial transform inline.

## Shader overlay gotchas
- `inFlow` prop: on a scrolling page, the canvas is `absolute` in the heading's positioned parent, so it scrolls natively. The default `fixed` canvas re-measures one frame late on scroll.
- Cleanup hides the canvas (`visibility: hidden`): a disposed WebGL canvas keeps showing its last frame, which used to leave headings painted while their DOM letters animated out.

## Projects (`app/projects/`)
- Data lives in `projects.ts` (`PROJECT_GROUPS` A Professional / B Freelance; each project has `device: "phone" | "web"` and its images). `lib/useSmoothScroll.ts` is the shared Lenis-on-ticker hook (Gallery uses it too).
- Index: masked `.row-name` rows; hovering the list dims the other rows. `HoverPreview` is a fixed black frame that follows the pointer with `quickTo`, tilts with velocity, morphs between phone and browser sizes, wipes the new cover in with clip-path, and flips left near the right edge. Fine pointers only; touch shows inline thumbnails instead.
- `CaseStudy`: a fixed `z-90` black panel that scrolls itself (`data-lenis-prevent`, ScrollTrigger `scroller: panel`). It opens with the two-step clip rise, sets `#slug` in the URL (a deep link opens it after the intro), and has Next, Esc and a Tab trap. Scroll effects run in `useGSAP` with deps `[slug]` and `revertOnUpdate`. Phone projects show a row of 3 phones and no Screens section; web projects show a browser frame plus a Screens grid.
- While it's open, the index is `inert`. Return focus in a `requestAnimationFrame` after `onOpenChange(false)`, because the row is still inert in the same tick.

## Footer exits (`app/components/FooterWipe.tsx`)
- The Gallery and Projects footers are black, so the black curtain is invisible there. Footer links call `runExit(href, "footer")`: a white panel (z-110) rises with `expo.inOut`, then a "(Next stop)" caption, a rule, and the destination name (shrunk to fit the width). After that, the black curtain rises over it for Home, Gallery and Projects (they arrive covered, as usual). For About the text lifts away and the screen stays white for About's bar-fill intro. Header nav exits are unchanged (`from` defaults to "header").

## Back/Forward (`lib/useHistoryExit.ts`)
- Browser Back/Forward (button, mouse side button, trackpad swipe) plays the same exit as clicking the link. Each page calls `useHistoryExit(path => …)`; returning true holds the `popstate` while the page runs `runExit(path, …, viaHistory = true)`, whose `go()` calls `finishHistoryExit()` (re-dispatches `popstate` with `history.state`, so Next's router renders the entry) instead of `router.push`.
- The `popstate` listener is added at module load, not in an effect: window listeners run in the order they were added (capture doesn't change that at the target), and Next's handler swaps the page synchronously, which would remove a listener added later.
- `history.scrollRestoration = "manual"`, otherwise the browser jumps the old page's scroll before `popstate`. `finishHistoryExit` scrolls to the top behind the curtain.
- On a black surface (footer filling the lower 75% of the screen, `footerInView`; or an open case study) the Back/Forward exit uses the white footer wipe. `playFooterWipe` takes the source path, because the URL already shows the destination.
- Every exit first kills the page's intro timeline (`introTlRef`). Left running, Home's long first-visit intro replayed the nav, words and shader over the exit.

## Resume (`app/resume/`)
- Content lives in `resume.ts`: the PDF résumé merged with the Projects data (Pindot lead role and Borneo Petroleum added; CourseFinder impact numbers). Keep it in step with `app/projects/projects.ts`.
- Intro ("print-in"): after the covered curtain lifts, a fixed white "paper" overlay (`[data-scan-root]`, z-110, rendered on the server so a direct load never flashes, hidden by a `<noscript>` style without JS) is wiped top to bottom by a 1px scan line with a "(Printing résumé) 000%" counter. Only content below the fold starts hidden for scroll reveals (`data-reveal="rise|fade|line"`); what's on screen is revealed by the scan.
- Experience has a sticky index (lg+) with a rolling period reel and an entry-number reel (`yPercent = -100·i/n`), a scrubbed progress line, and buttons that scroll to each entry. "View case study" exits to `/projects#slug`; Projects opens the case after its intro (next frame, because `open()` uses flushSync).
- Stats count up; CourseFinder bars move from the "before" mark to the result; skills decode with `lib/scramble.ts` (an invisible sizer copy stops the layout from jittering).
- "Save as PDF" is `window.print()`: `beforeprint` settles counters, scrambles and bars, and `print:` classes plus the `@media print` block in globals.css compact the layout. The pixel shader sets `-webkit-text-fill-color: transparent` on the h1, so print resets it.
- Every page's nav, footer and Back/Forward handlers include `/resume` (`COVERED_INTRO["/resume"]`, `home-intro-source = "resume"`).

## Masks must not clip glyphs (Poppins)
- Poppins descenders (g, p, y) and brackets/parentheses overflow tight line boxes. Every `overflow-hidden` text mask gets padding plus a matching negative margin: `-my-[0.2em] py-[0.2em]` on `leading-none` labels, `-mb-[0.14em] pb-[0.22em]` on big display lines.
- `em` resolves against the element's own font size: put the text size on the mask wrapper too, or the padding is tiny.
- Bigger masks need deeper hidden offsets: rises use `yPercent: 135–140`, not 110–120.
- Audit: the scratchpad `clipaudit.mjs` (canvas `measureText` ink bounds versus every `overflow-hidden` ancestor).

## Exits move everything visible
- Page exits must animate every visible element: `.intro-rise` labels outside `[data-exit]`, the Projects `.row-meta`, and the Resume sticky aside (`data-exit`). `[data-exit-line]` marks rules that only collapse on exit.
- Keep long word staggers short (`stagger: { amount }`) so the last word moves before the curtain arrives.
- Audit: `staticexit.mjs` (snapshot of rects and opacity at exit start versus 0.45–0.6s later).

## Case study opened from the Resume
- `CaseStudy.open(slug, origin?)`: with an origin element, black ink fills the card from its bottom edge, then expands to full screen. Closing shrinks the panel back into the card. Without an origin it uses the Projects bottom-rise.
- `closeLabel` prop. Resume deep links: `/resume#slug`.

## Home (landing)
- First visit: a black loader shows "FRANCIS OLIVER" (letters rise), a 000→100 counter and a progress line. The name then leaves upward and the black retracts with `--r` (`SEAM_CLIP`) up to the 45svh seam, where it becomes the hero band. Covered arrivals (from other pages) skip the loader and retract the curtain to the seam.
- Headline: "FULL-STACK" (white, in the band) over "DEVELOPER —" (black, below the seam). The user tried "Screen to / Server" with a per-project word roll and asked to go back to this wording; the word no longer changes on hover.
- The big word is `.dev-char` spans inside `.dev-line`. `--dev` (on the root) sizes it. `.dev-mask` clips vertically only, with its top exactly on the seam (`clip-path: inset(0.5rem -100vw -0.2em -100vw)`; 0.5rem undoes the h2's `-translate-y-2`), so letters rolling up are cut by the band instead of covering "FULL-STACK".
- No pixel shader and no liquid seam on Home (both removed by request: they fought the hover roll). The seam is a plain straight edge.
- Selected work hover: the same `HoverPreview` as /projects (`app/projects/HoverPreview.tsx`): the cover trails the cursor and wipes between projects; the caption scrambles to "kind — year". Keyboard focus shows it beside the item, but only after Tab/arrow input (`keyboardRef`), so the focus put back after a case closes doesn't pop it up. Hidden on case open and on exit. No touch auto-cycle (the preview is fine-pointer only).
- A project click opens `CaseStudy` on Home with `open(slug, heroRef, "pour")`. The band pours down the screen as a liquid polygon with drips, and closing draws it back into the band. Before the pour, `landingOut` drops every landing element behind its mask; after the close, `landingIn` brings them back (SERVER letter by letter from below). Back/Forward with a case open fades the case content, and the curtain covers before the panel is hidden.
- `CaseStudy pushHistory` (Home, Projects, Resume): opening pushes `#slug`, so browser/mouse/trackpad Back closes the case and stays on the page; Forward reopens it. The close button calls `history.back()`, and each page's `useHistoryExit` handler calls `close(true)` / `open(..., true)` for its own path. A deep link that already has `#slug` is not pushed again. Closing during the opening finishes the opening first (`openingRef`).
- Home locks page scroll and overscroll (`overflow` and `overscroll-behavior` on html and body while mounted), so it never rubber-bands.
- Top row: name, "Now — Lead developer, Pindot" and a Resume link. The clock shows Philippine Time. The black nav pill is unchanged by request.

## "Talk with me" message sheet (`app/about/ContactSheet.tsx`, `app/api/contact/route.ts`)
- Open: the black TALK WITH ME block pinches into a 56px circle (`#1c1c1e` + white hairline so it shows on the black half), swoops on a quadratic arc to the bottom-right with velocity squash/stretch, lands with an elastic squash, then the panel blooms out of it (clip-path inset+round from the circle to the full sheet, `expo.out`) while the dark "ink" layer drains. Close runs it backwards and the circle melts back into the button. Reduced motion: plain fade.
- Portalled to `<body>` (a transformed ancestor would trap `position: fixed`), z-100 (curtain is z-120). Locks html scroll while open.
- iMessage-style thread: typing dots, then greeting bubbles; sent bubbles spring up from the composer; "Sending… / Delivered". A failed send drops the bubble back into the composer. Sending or closing flushes any queued greeting so the order never interleaves.
- History: opening pushes `#talk`; Back/Forward/Escape close or reopen via the About `useHistoryExit` `/about` branch. Page exits call `dismiss()` (fade).
- Server: the Resend key is read only in the route (`RESEND_API_KEY`, `.env.local`, gitignored). Guards: same-origin, per-IP limits on every request (3/min, 6/hour, 12/day), 12KB body cap, honeypot `company`, min fill time 2.5s, validation, then per-sender email (3/hour, 5/day) and site-wide (`CONTACT_DAILY_CAP`, default 40/day, a third of that per hour) right before Resend. No Resend error details are echoed to the client. Limits live in `lib/rateLimit.ts`: fixed windows in Upstash Redis via its REST pipeline (`UPSTASH_REDIS_REST_URL`/`_TOKEN`), keys SHA-256 hashed; falls back to per-instance memory when unset or unreachable. 429s carry `Retry-After` and a human wait ("10 minutes"). Test with fake `x-forwarded-for` IPs so localhost's own budget isn't used up. `CONTACT_TO` / `CONTACT_FROM` env override the recipient/sender.

## About photo stack: interruptions
- `tweenToPose` calls `gsap.killTweensOf(el)` before tweening a layer. `overwrite: "auto"` only resolves conflicts when a tween *starts*, so a delayed hide from a quick unhover used to fire after a re-hover and blank the fanned-out photos.

## Logo and icons
- The "F" mark: black square, geometric F whose middle bar is a detached dash (the headline "—"). `app/components/Logo.tsx` (`inverted` for use on black), `app/icon.svg`, `app/favicon.ico` (16/32/48), `app/apple-icon.png` (180). Next's image pipeline rejects ICO entries that aren't RGBA PNGs: render via canvas `getImageData` and write RGBA PNGs, not plain screenshots.
- Home shows it (inverted) beside "Francis Sua Oliver" in the top row, inside the same `.top-rise` mask so it enters and exits with the name.
- Root layout metadata is the default title ("Francis Oliver — Full-Stack Developer") for pages without their own (Home is a client page).

## About social links: pixel bubble (`app/about/PixelBubble.tsx`)
- Hovering INSTAGRAM / GITHUB / LINKEDIN (fine pointers only) raises a black pixel box with a stepped tail, anchored at the cursor and trailing it (`quickTo`, leans with speed, settles upright 70ms after the pointer stops). White 2px frame + hard 6px pixel shadow so it reads over the black TALK button.
- Icons are 11×11 pixel art (`ART`): a heart ("like"), a smiley (alt frame = wink), a person (alt frame = nod). Rendered as SVG rects, `shapeRendering="crispEdges"`.
- Enter: box grows with `steps(5)`, icon renders pixel by pixel from the centre out (+ grain), one-frame 1.12 snap. Switch: old icon dissolves (random), box hops one step, new icon renders. Leave: pixels blink out randomly, box shrinks `steps(4)`. Idle: heart double-beat (`steps(1)` scale 1.09), wink/nod by swapping to the alt frame.
- Leaving waits 110ms (`hideRef`), so crossing the gap between links swaps the icon in the same box. `hide(true)` skips the wait (click, page exit).
- GSAP writes SVG `<g>` transforms to the `transform` attribute, not `style`: probe that when testing.
