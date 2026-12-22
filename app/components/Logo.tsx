/**
 * The "F" mark: a black square with a geometric F whose middle bar is a
 * detached dash (the same "—" that ends the site's big headlines). Same
 * drawing as app/icon.svg, the browser tab icon.
 *
 * `inverted` draws a white square with a black F, for use on black.
 */
export default function Logo({
  size = 20,
  inverted = false,
  className = "",
  title,
}: {
  size?: number | string;
  inverted?: boolean;
  className?: string;
  /** Accessible name; omit when the logo sits beside the same text. */
  title?: string;
}) {
  const bg = inverted ? "#fff" : "#000";
  const fg = inverted ? "#000" : "#fff";
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 64 64"
      className={className}
      role={title ? "img" : undefined}
      aria-label={title}
      aria-hidden={title ? undefined : true}
    >
      <rect width="64" height="64" fill={bg} />
      <path fill={fg} d="M18 12h28v8H26v32h-8z" />
      <path fill={fg} d="M30 28h12v8H30z" />
    </svg>
  );
}
