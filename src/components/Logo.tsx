import Link from "next/link";

/** SVG mark used standalone (e.g. favicon-adjacent header icon). */
export function LogoMark({ className = "h-7 w-7" }: { className?: string }) {
  return (
    <svg viewBox="0 0 32 32" fill="none" className={className} aria-hidden="true">
      <rect width="32" height="32" rx="8" className="fill-brand" />
      <path
        d="M9 22V10h6.2a4.2 4.2 0 0 1 2.9 7.2L22 22h-3.6l-3.6-4.4H12V22H9Zm3-7h3.1a1.7 1.7 0 1 0 0-3.4H12V15Z"
        className="fill-brand-foreground"
      />
    </svg>
  );
}

/** Full logo (mark + wordmark), linking home. Use inside headers/footers. */
export function Logo({
  className = "",
  withLink = true,
}: {
  className?: string;
  withLink?: boolean;
}) {
  const content = (
    <span className={`inline-flex items-center gap-2 font-semibold tracking-tight ${className}`}>
      <LogoMark />
      <span>Rezultal</span>
    </span>
  );
  if (!withLink) return content;
  return (
    <Link href="/" aria-label="Rezultal home">
      {content}
    </Link>
  );
}
