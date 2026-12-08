import Link from "next/link";
import { cn } from "@/lib/cn";

export function Brand({
  className,
  href = "/",
  size = "sm",
}: {
  className?: string;
  href?: string;
  size?: "sm" | "lg";
}) {
  return (
    <Link
      href={href}
      aria-label="Tab home"
      className={cn(
        "font-sans font-semibold leading-none tracking-[-0.03em] text-ink",
        size === "sm" ? "text-[17px]" : "text-[24px]",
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
    <p className={cn("text-[13px] font-medium text-accent", className)}>
      {children}
    </p>
  );
}
