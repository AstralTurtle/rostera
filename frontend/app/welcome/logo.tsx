// The Rostera mark: a ticked box in the accent color, then the name.

export function Logo({ name = "Rostera", className = "" }: { name?: string; className?: string }) {
  return (
    <span className={`inline-flex min-w-0 items-center gap-2 ${className}`}>
      <svg width="26" height="26" viewBox="0 0 32 32" fill="none" aria-hidden className="shrink-0">
        <rect x="2" y="2" width="28" height="28" fill="var(--accent)" stroke="currentColor" strokeWidth="3" />
        <path d="M9 16.5L14 21.5L23 11" stroke="currentColor" strokeWidth="3.5" strokeLinecap="square" />
      </svg>
      <span className="truncate font-display text-lg leading-none font-black tracking-tight sm:text-xl">
        {name}
      </span>
    </span>
  );
}
