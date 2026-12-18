/**
 * Bato logo: a dotted road leaving an orange bus stop and ending at a
 * location pin — "from here to there". First version; refined in Phase 5.
 */
type Props = { size?: number; showWordmark?: boolean };

export function BatoLogo({ size = 40, showWordmark = true }: Props) {
  return (
    <span className="inline-flex items-center gap-3">
      <svg width={size} height={size} viewBox="0 0 64 64" aria-hidden="true">
        <rect width="64" height="64" rx="16" fill="var(--primary)" />
        <path
          d="M20 46 C20 34, 44 38, 44 26 C44 19, 38 16, 32 16"
          fill="none"
          stroke="var(--mint)"
          strokeWidth="5"
          strokeLinecap="round"
          strokeDasharray="0.1 9"
        />
        <circle cx="20" cy="46" r="5.5" fill="var(--accent)" />
        <path d="M32 9a8 8 0 0 0-8 8c0 6 8 13 8 13s8-7 8-13a8 8 0 0 0-8-8z" fill="#fff" />
        <circle cx="32" cy="17" r="3" fill="var(--primary)" />
      </svg>
      {showWordmark && (
        <span className="flex items-baseline gap-2">
          <span className="font-heading text-2xl font-bold tracking-tight text-primary-deep">Bato</span>
          <span lang="ne" className="font-nepali text-lg text-muted max-sm:hidden">
            बाटो
          </span>
        </span>
      )}
    </span>
  );
}
