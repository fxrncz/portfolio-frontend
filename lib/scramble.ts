import gsap from "gsap";

const GLYPHS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789#%&*+/<>=";

/**
 * Decodes an element's text: characters resolve left to right out of random
 * glyphs. The final text is kept in `data-text`, so it can run again.
 */
export function scrambleText(el: HTMLElement, duration = 0.9, delay = 0) {
  const final = el.dataset.text ?? el.textContent ?? "";
  el.dataset.text = final;
  const state = { p: 0 };
  return gsap.to(state, {
    p: 1,
    duration,
    delay,
    ease: "power2.out",
    onUpdate() {
      const solved = Math.floor(state.p * final.length);
      let out = final.slice(0, solved);
      for (let i = solved; i < final.length; i++) {
        out += final[i] === " " ? " " : GLYPHS[(Math.random() * GLYPHS.length) | 0];
      }
      el.textContent = out;
    },
    onComplete() {
      el.textContent = final;
    },
  });
}
