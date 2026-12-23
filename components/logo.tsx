import { cn } from "@/lib/utils";

/**
 * The mark: a photo print, set down slightly crooked, showing the new year's
 * first light coming over the horizon.
 */
export function LogoMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" aria-hidden className={cn("size-7", className)}>
      <g transform="rotate(-7 16 16)">
        <rect x="4.5" y="2.5" width="23" height="27" rx="1.5" fill="#fbf6ea" />
        <rect x="6.75" y="4.75" width="18.5" height="17.5" fill="#0b1026" />
        <path d="M10.75 15.5a5.25 5.25 0 0 1 10.5 0z" fill="#ffe9bd" />
        <rect x="6.75" y="15.5" width="18.5" height="6.75" fill="#e9b25f" />
      </g>
    </svg>
  );
}

/** The mark with the name beside it. */
export function Logo({ className }: { className?: string }) {
  return (
    <span className={cn("inline-flex items-center gap-2.5 font-medium", className)}>
      <LogoMark />
      Yearly Wrapped
    </span>
  );
}
