import * as React from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/cn";

const buttonVariants = {
  primary:
    "bg-ink text-cream hover:bg-ink-soft active:translate-y-px shadow-[0_1px_0_rgba(255,255,255,0.08)_inset]",
  accent:
    "bg-accent text-white hover:bg-[#cf4a25] active:translate-y-px shadow-[0_1px_0_rgba(255,255,255,0.18)_inset]",
  outline:
    "border border-line-strong bg-cream text-ink hover:bg-paper active:translate-y-px",
  ghost: "text-ink hover:bg-ink/[0.06]",
  soft: "bg-accent-soft text-accent hover:bg-[#f8ded1]",
  danger: "bg-red text-white hover:bg-[#98201a]",
} as const;

const buttonSizes = {
  sm: "h-9 px-3.5 text-[13px] gap-1.5",
  md: "h-11 px-5 text-sm gap-2",
  lg: "h-[52px] px-6 text-[15px] gap-2",
  icon: "h-10 w-10",
} as const;

export type ButtonProps = React.ComponentProps<"button"> & {
  variant?: keyof typeof buttonVariants;
  size?: keyof typeof buttonSizes;
};

const buttonBase =
  "inline-flex select-none items-center justify-center rounded-full font-medium transition-colors disabled:pointer-events-none disabled:opacity-45";

export function buttonClasses({
  className,
  variant = "primary",
  size = "md",
}: {
  className?: string;
  variant?: keyof typeof buttonVariants;
  size?: keyof typeof buttonSizes;
} = {}): string {
  return cn(buttonBase, buttonVariants[variant], buttonSizes[size], className);
}

export function Button({
  className,
  variant = "primary",
  size = "md",
  type = "button",
  ...props
}: ButtonProps) {
  return (
    <button
      type={type}
      className={buttonClasses({ className, variant, size })}
      {...props}
    />
  );
}

export function Card({
  className,
  ...props
}: React.ComponentProps<"div">) {
  return (
    <div
      className={cn(
        "rounded-3xl border border-line bg-cream shadow-card",
        className,
      )}
      {...props}
    />
  );
}

export function Input({
  className,
  ...props
}: React.ComponentProps<"input">) {
  return (
    <input
      className={cn(
        "h-11 w-full rounded-xl border border-line bg-cream px-3.5 text-[15px] text-ink placeholder:text-muted/55 focus:border-ink focus:outline-none focus:ring-4 focus:ring-ink/[0.05] disabled:opacity-50",
        className,
      )}
      {...props}
    />
  );
}

export function Select({
  className,
  children,
  ...props
}: React.ComponentProps<"select">) {
  return (
    <div className={cn("relative", className)}>
      <select
        className="h-11 w-full appearance-none rounded-xl border border-line bg-cream pl-3 pr-9 text-[14px] font-medium text-ink focus:border-ink focus:outline-none focus:ring-4 focus:ring-ink/[0.05]"
        {...props}
      >
        {children}
      </select>
      <ChevronDown
        aria-hidden="true"
        className="pointer-events-none absolute right-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-muted"
      />
    </div>
  );
}

export function Label({
  className,
  ...props
}: React.ComponentProps<"label">) {
  return (
    <label
      className={cn(
        "font-mono text-[10px] uppercase tracking-[0.16em] text-muted",
        className,
      )}
      {...props}
    />
  );
}

const badgeVariants = {
  neutral: "bg-paper text-muted border-line",
  ink: "bg-ink text-cream border-ink",
  accent: "bg-accent-soft text-accent border-transparent",
  good: "bg-green-soft text-green border-transparent",
  warn: "bg-amber-soft text-amber border-transparent",
  bad: "bg-red-soft text-red border-transparent",
} as const;

export function Badge({
  className,
  variant = "neutral",
  ...props
}: React.ComponentProps<"span"> & {
  variant?: keyof typeof badgeVariants;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full border px-2.5 py-[5px] text-[11px] font-medium leading-none",
        badgeVariants[variant],
        className,
      )}
      {...props}
    />
  );
}

export function Spinner({
  className,
  size = 16,
}: {
  className?: string;
  size?: number;
}) {
  return (
    <svg
      className={cn("animate-spin", className)}
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      aria-hidden="true"
    >
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity="0.25" strokeWidth="3" />
      <path
        d="M21 12a9 9 0 0 0-9-9"
        stroke="currentColor"
        strokeWidth="3"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Divider({ className }: { className?: string }) {
  return <div className={cn("h-px w-full bg-line", className)} />;
}
