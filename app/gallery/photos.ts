export type CloudPhoto = { src: string; alt: string };

/** All 3:4 portraits (1840×2462), so tiles and the viewer share one aspect. */
export const CLOUD_PHOTOS: readonly CloudPhoto[] = [
  { src: "/assets/img16.webp", alt: "Towering cumulus clouds lit gold by a low sun" },
  { src: "/assets/img15.webp", alt: "Clouds glowing orange beneath a darkening sky" },
  { src: "/assets/img14.webp", alt: "A bright white cumulus cloud rising into blue sky" },
  { src: "/assets/img13.webp", alt: "A passenger jet crossing a pale overcast sky" },
  { src: "/assets/img09.webp", alt: "A plane passing overhead against a clear blue sky" },
  { src: "/assets/img10.webp", alt: "The soft white edge of a cloud against deep blue" },
  { src: "/assets/img11.webp", alt: "Wispy clouds catching the evening light" },
  { src: "/assets/img12.webp", alt: "An orange glow low on the horizon under a hazy sky" },
];

/** Same `sizes` for the tile and the viewer's first layer, so the viewer
 *  opens on the already-downloaded tile image (no blank frame). */
export const TILE_SIZES = "(max-width: 1023px) 46vw, 24vw";

export const pad2 = (n: number) => String(n).padStart(2, "0");
