"use client";

import { useEffect, useState } from "react";
import {
  CircleHelp,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
} from "lucide-react";
import type { TrustLevel, TrustReport } from "@/lib/trust";
import { cn } from "@/lib/cn";
import { Badge, Button, Spinner } from "./ui";

const styles: Record<
  TrustLevel,
  { box: string; icon: string; badge: "good" | "warn" | "bad"; label: string }
> = {
  good: {
    box: "border-green/20 bg-green-soft/50",
    icon: "text-green",
    badge: "good",
    label: "Low risk",
  },
  warn: {
    box: "border-amber/25 bg-amber-soft/60",
    icon: "text-amber",
    badge: "warn",
    label: "Caution",
  },
  bad: {
    box: "border-red/25 bg-red-soft/60",
    icon: "text-red",
    badge: "bad",
    label: "High risk",
  },
};

function compactUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

export function TrustCard({
  mint,
  onUseUsdc,
  onLevel,
}: {
  mint: string;
  onUseUsdc: () => void;
  onLevel?: (level: TrustLevel) => void;
}) {
  const [report, setReport] = useState<TrustReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setFailed(false);
    setReport(null);

    fetch(`/api/token/${mint}`, { signal: controller.signal })
      .then(async (response) => {
        if (!response.ok) throw new Error("Token check failed");
        return (await response.json()) as TrustReport;
      })
      .then((data) => {
        if (controller.signal.aborted) return;
        setReport(data);
        onLevel?.(data.level);
      })
      .catch(() => {
        if (controller.signal.aborted) return;
        setFailed(true);
        onLevel?.("warn");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });

    return () => controller.abort();
    // onLevel is a stable setState in the payer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mint]);

  if (loading) {
    return (
      <div className="flex items-center gap-2 rounded-2xl border border-line bg-cream px-4 py-3 text-xs text-muted">
        <Spinner size={14} /> Checking this token…
      </div>
    );
  }

  if (failed || !report) {
    return (
      <div className="rounded-2xl border border-amber/25 bg-amber-soft/60 p-4">
        <div className="flex items-center gap-2 text-[13px] font-medium text-amber">
          <CircleHelp size={15} /> Couldn&apos;t check this token
        </div>
        <p className="mt-1 text-[12px] leading-snug text-amber/90">
          No safety data is available. Only pay what you can afford to lose.
        </p>
        <Button
          variant="outline"
          size="sm"
          className="mt-3 w-full"
          onClick={onUseUsdc}
        >
          Use USDC instead
        </Button>
      </div>
    );
  }

  const style = styles[report.level];
  const Icon =
    report.level === "good"
      ? ShieldCheck
      : report.level === "bad"
        ? ShieldX
        : ShieldAlert;

  const metrics: string[] = [];
  if (report.metrics.liquidityUsd !== null) {
    metrics.push(`Liquidity ${compactUsd(report.metrics.liquidityUsd)}`);
  }
  if (report.metrics.top10Pct !== null) {
    metrics.push(`Top 10 hold ${Math.round(report.metrics.top10Pct)}%`);
  }
  if (report.metrics.holders !== null) {
    metrics.push(
      `${new Intl.NumberFormat("en-US", { notation: "compact" }).format(report.metrics.holders)} holders`,
    );
  }

  return (
    <div className={cn("rounded-2xl border p-4", style.box)}>
      <div className="flex items-start gap-2.5">
        <Icon size={16} className={cn("mt-0.5 shrink-0", style.icon)} />
        <div className="min-w-0 flex-1">
          <p className="text-[13px] font-semibold leading-snug text-ink">
            {report.headline}
          </p>
          <p className="mt-0.5 truncate text-[11px] text-muted">
            {report.symbol}
            {report.name ? ` · ${report.name}` : ""}
          </p>
        </div>
        <Badge variant={style.badge}>{style.label}</Badge>
      </div>

      <ul className="mt-3 space-y-1.5">
        {report.reasons.slice(0, 4).map((reason) => (
          <li
            key={reason.text}
            className="flex gap-2 text-[12px] leading-snug text-ink/80"
          >
            <span
              className={cn(
                "mt-[6px] h-1 w-1 shrink-0 rounded-full",
                reason.level === "bad"
                  ? "bg-red"
                  : reason.level === "warn"
                    ? "bg-amber"
                    : "bg-green",
              )}
            />
            {reason.text}
          </li>
        ))}
      </ul>

      {metrics.length > 0 && (
        <p className="mt-3 border-t border-ink/10 pt-2 font-mono text-[10px] text-muted">
          {metrics.join(" · ")}
        </p>
      )}

      {report.level !== "good" && (
        <Button
          variant="outline"
          size="sm"
          className="mt-3 w-full bg-cream/70"
          onClick={onUseUsdc}
        >
          Use USDC instead
        </Button>
      )}

      <p className="mt-2.5 text-[10px] leading-snug text-muted">
        Based on on-chain data from CoinGecko
        {report.stale ? " · may be a moment old" : ""}. Never a guarantee.
      </p>
    </div>
  );
}
