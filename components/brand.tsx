import Link from "next/link";
import { cn } from "@/lib/cn";

export function Brand({
  className,
  href = "/",
}: {
  className?: string;
  href?: string;
}) {
  return (
    <Link
      href={href}
      aria-label="Tab home"
      className={cn(
        "font-display text-[26px] leading-none tracking-tightest text-ink",
        className,
      )}
    >
      Tab<span className="text-accent">.</span>
    </Link>
  );
}

export function Eyebrow({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return (
    <p
      className={cn(
        "font-mono text-[11px] uppercase tracking-[0.18em] text-muted",
        className,
      )}
    >
      {children}
    </p>
  );
}
