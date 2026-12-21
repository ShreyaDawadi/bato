/**
 * Bato logo: a road from an orange bus stop to a location pin, "from here to
 * there". The same drawing as app/icon.svg, with the colors of the theme.
 */
export function BatoLogo({ size = 40 }: { size?: number }) {
  return (
    <span className="inline-flex items-center gap-3">
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="var(--brand)" />
        <path
          d="M17 48H31C38 48 41 46 41 39"
          fill="none"
          stroke="var(--surface)"
          strokeWidth="5"
          strokeLinecap="round"
        />
        <circle cx="17" cy="48" r="6.5" fill="var(--accent)" />
        <path d="M41 41C37 32 29 30 29 21a12 12 0 0 1 24 0c0 9-8 11-12 20z" fill="var(--primary-deep)" />
        <circle cx="41" cy="21" r="4.8" fill="var(--surface)" />
      </svg>
      <span className="flex items-baseline gap-2">
        <span className="font-heading text-2xl font-bold tracking-tight text-primary-deep">Bato</span>
        <span lang="ne" className="font-nepali text-lg text-muted max-sm:hidden">
          बाटो
        </span>
      </span>
    </span>
  );
}
