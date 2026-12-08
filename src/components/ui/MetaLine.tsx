/**
 * Small uppercase meta line, parts split by a grey "|" (never a dot), e.g.
 * "DECEMBER 8, 2026 | CAMP REPORT". Used on report and news pages so dates
 * and labels read the same everywhere.
 */
export function MetaLine({
  parts,
  className = "text-ink-soft",
}: {
  parts: (string | undefined | null | false)[];
  className?: string;
}) {
  const shown = parts.filter((p): p is string => Boolean(p));
  if (!shown.length) return null;
  return (
    <p className={`text-[11px] font-bold uppercase tracking-[0.12em] ${className}`}>
      {shown.map((p, i) => (
        <span key={`${i}-${p}`}>
          {i > 0 && (
            <span className="px-2 opacity-50" aria-hidden>
              |
            </span>
          )}
          {p}
        </span>
      ))}
    </p>
  );
}
