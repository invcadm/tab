"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowUpRight,
  Check,
  Clock,
  Copy,
  RefreshCw,
  TriangleAlert,
} from "lucide-react";
import { decodeTab, type TabPayload } from "@/lib/tab";
import { formatFiat, formatUsdc, toCents, usdcMicroToFiatCents } from "@/lib/money";
import { cn } from "@/lib/cn";
import { Brand, Eyebrow } from "./brand";
import { Badge, Button, Card, Spinner, buttonClasses } from "./ui";

type Status = {
  currency: string;
  hostAta: string;
  balance: string;
  baseline: string | null;
  collected: string | null;
  collectedFiatCents: string | null;
  matchedFiatCents: string;
  totalFiatCents: string;
  usdcPriceFiat: number | null;
  priceStale: boolean;
  participants: {
    index: number;
    name: string;
    shareFiatCents: string;
    paid: boolean;
    signature: string | null;
  }[];
  partial: boolean;
  updatedAt: number;
};

function ProgressRing({
  percent,
  label = "collected",
}: {
  percent: number;
  label?: string;
}) {
  const radius = 54;
  const circumference = 2 * Math.PI * radius;
  const clamped = Math.max(0, Math.min(100, percent));

  return (
    <div className="relative h-[132px] w-[132px] shrink-0">
      <svg viewBox="0 0 132 132" className="h-full w-full -rotate-90">
        <circle
          cx="66"
          cy="66"
          r={radius}
          fill="none"
          stroke="#E2DACB"
          strokeWidth="9"
        />
        <circle
          cx="66"
          cy="66"
          r={radius}
          fill="none"
          stroke="#E4572E"
          strokeWidth="9"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={circumference * (1 - clamped / 100)}
          className="transition-all duration-700 ease-out"
        />
      </svg>
      <div className="absolute inset-0 grid place-items-center text-center">
        <div>
          <p className="font-display text-[32px] leading-none tracking-tight tnum">
            {Math.round(clamped)}%
          </p>
          <p className="mt-1 font-mono text-[8px] uppercase tracking-[0.16em] text-muted">
            {label}
          </p>
        </div>
      </div>
    </div>
  );
}

export function Host({ payload }: { payload: string }) {
  const decoded = useMemo(() => {
    try {
      return { tab: decodeTab(payload), error: null as string | null };
    } catch (error) {
      return {
        tab: null,
        error:
          error instanceof Error ? error.message : "This tab link is not valid.",
      };
    }
  }, [payload]);

  const [status, setStatus] = useState<Status | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [nonce, setNonce] = useState(0);

  const load = useCallback(async () => {
    try {
      setError(null);
      const response = await fetch("/api/status", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ payload }),
      });
      const data = await response.json();
      if (!response.ok) {
        throw new Error(
          typeof data.error === "string" ? data.error : "Couldn't load status.",
        );
      }
      setStatus(data as Status);
    } catch (statusError) {
      setError(
        statusError instanceof Error
          ? statusError.message
          : "Couldn't reach Solana.",
      );
    } finally {
      setLoading(false);
    }
  }, [payload]);

  useEffect(() => {
    if (!decoded.tab) {
      setLoading(false);
      return;
    }
    void load();
    const timer = setInterval(() => void load(), 15_000);
    return () => clearInterval(timer);
  }, [decoded.tab, load, nonce]);

  async function copyLink() {
    const url =
      typeof window !== "undefined"
        ? `${window.location.origin}/t/${payload}`
        : `/t/${payload}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      // Clipboard can be unavailable; the link is visible in the address bar.
    }
  }

  if (!decoded.tab) {
    return (
      <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-4 pb-8 pt-5 sm:px-6">
        <Brand />
        <Card className="mt-8 p-6 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-amber-soft text-amber">
            <TriangleAlert size={22} />
          </div>
          <h1 className="mt-4 font-display text-2xl">This link doesn&apos;t work</h1>
          <p className="mt-2 text-sm text-muted">{decoded.error}</p>
          <a href="/" className={buttonClasses({ variant: "outline", className: "mt-5" })}>
            Go home
          </a>
        </Card>
      </main>
    );
  }

  const tab = decoded.tab;

  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-lg flex-col px-4 pb-8 pt-5 sm:px-6">
      <header className="flex items-center justify-between">
        <Brand />
        <Badge variant="ink">Organizer</Badge>
      </header>

      <div className="mt-6 flex-1">
        <Eyebrow>Tab status</Eyebrow>
        <h1 className="mt-2 font-display text-[40px] leading-[0.95] tracking-tightest">
          {formatFiat(status ? BigInt(status.totalFiatCents) : toCents(tab.total), tab.currency)}
          <span className="text-muted"> split {tab.participants.length} ways.</span>
        </h1>

        {loading && !status && (
          <Card className="mt-6 flex items-center gap-2 p-6 text-sm text-muted">
            <Spinner /> Reading the chain…
          </Card>
        )}

        {error && !status && (
          <Card className="mt-6 border-amber/25 bg-amber-soft/50 p-5">
            <p className="flex items-center gap-2 text-sm font-medium text-amber">
              <TriangleAlert size={15} /> Couldn&apos;t reach Solana
            </p>
            <p className="mt-1 text-xs leading-relaxed text-amber/90">{error}</p>
            <Button
              variant="outline"
              size="sm"
              className="mt-3 bg-cream/70"
              onClick={() => {
                setLoading(true);
                setNonce((value) => value + 1);
              }}
            >
              <RefreshCw size={13} /> Try again
            </Button>
          </Card>
        )}

        {status && <StatusView tab={tab} status={status} />}

        {error && status && (
          <p className="mt-2 px-1 text-[10px] text-amber">
            Couldn&apos;t refresh just now. Showing the last update.
          </p>
        )}

        <Card className="mt-4 p-4">
          <div className="flex items-center justify-between gap-3">
            <div className="min-w-0">
              <Eyebrow className="text-[9px]">Share</Eyebrow>
              <p className="mt-1 truncate font-mono text-[11px] text-muted">
                /t/{payload.slice(0, 18)}…
              </p>
            </div>
            <div className="flex shrink-0 gap-2">
              <Button variant="outline" size="sm" onClick={() => void copyLink()}>
                {copied ? <Check size={13} /> : <Copy size={13} />}
                {copied ? "Copied" : "Copy"}
              </Button>
              <a
                href={`/t/${payload}`}
                target="_blank"
                rel="noreferrer"
                className={buttonClasses({ size: "sm" })}
              >
                Payer view <ArrowUpRight size={13} />
              </a>
            </div>
          </div>
        </Card>

        <p className="mt-4 px-1 text-[10px] leading-relaxed text-muted">
          Received since this tab was created. Other USDC sent to your wallet can
          inflate the total; per-person checks use unique on-chain references.
        </p>
      </div>

      <footer className="mt-8 text-center font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
        Settles in USDC · Prices by CoinGecko · No custody
      </footer>
    </main>
  );
}

function StatusView({
  tab,
  status,
}: {
  tab: TabPayload;
  status: Status;
}) {
  const totalFiat = BigInt(status.totalFiatCents);
  const matchedFiat = BigInt(status.matchedFiatCents);

  const collectedFiat = status.collectedFiatCents
    ? BigInt(status.collectedFiatCents)
    : status.collected !== null && status.usdcPriceFiat
      ? usdcMicroToFiatCents(BigInt(status.collected), status.usdcPriceFiat)
      : null;

  const shownFiat = collectedFiat ?? matchedFiat;
  const percent =
    totalFiat > 0n ? Number((shownFiat * 10_000n) / totalFiat) / 100 : 0;

  const collectedUsdc =
    status.collected !== null ? BigInt(status.collected) : null;
  const otherFiat =
    collectedFiat !== null && collectedFiat > matchedFiat
      ? collectedFiat - matchedFiat
      : null;

  return (
    <>
      <Card className="mt-6 p-5">
        <div className="flex items-center gap-5">
          <ProgressRing
            percent={percent}
            label={collectedFiat !== null ? "collected" : "matched"}
          />
          <div className="min-w-0">
            <p className="font-mono text-[9px] uppercase tracking-[0.16em] text-muted">
              {collectedFiat !== null ? "Collected" : "Matched payments"}
            </p>
            <p className="mt-1 font-display text-[34px] leading-none tracking-tight tnum">
              {formatFiat(shownFiat, status.currency)}
            </p>
            <p className="mt-1 text-[11px] text-muted">
              of {formatFiat(totalFiat, status.currency)}
            </p>
            {collectedUsdc !== null && (
              <p className="mt-2 font-mono text-[10px] text-muted">
                {formatUsdc(collectedUsdc)} USDC received
              </p>
            )}
          </div>
        </div>

        {status.baseline === null && (
          <p className="mt-4 rounded-xl bg-amber-soft px-3 py-2 text-[10px] leading-relaxed text-amber">
            This link has no starting balance. Total received can&apos;t be
            calculated, so progress uses matched payments. Per-person status
            below still works.
          </p>
        )}

        {status.collected === null && status.usdcPriceFiat === null && (
          <p className="mt-4 rounded-xl bg-amber-soft px-3 py-2 text-[10px] leading-relaxed text-amber">
            The USDC price is unavailable, so the total is shown in matched fiat
            only.
          </p>
        )}

        <div className="mt-4 flex items-center justify-between border-t border-line pt-3 font-mono text-[9px] uppercase tracking-[0.14em] text-muted">
          <span>
            {status.partial
              ? "Some people couldn't be checked"
              : status.priceStale
                ? "Price may be a moment old"
                : "Live from Solana"}
          </span>
          <span>
            {new Date(status.updatedAt).toLocaleTimeString([], {
              hour: "2-digit",
              minute: "2-digit",
              second: "2-digit",
            })}
          </span>
        </div>
      </Card>

      <Card className="mt-4 overflow-hidden">
        <div className="flex items-center justify-between border-b border-line px-4 py-3">
          <Eyebrow className="text-[9px]">People</Eyebrow>
          <span className="font-mono text-[9px] text-muted">
            {status.participants.filter((participant) => participant.paid).length}{" "}
            of {status.participants.length} paid
          </span>
        </div>
        <div className="px-4 py-1">
          {status.participants.map((participant) => (
            <div
              key={participant.index}
              className="flex items-center gap-3 border-b border-line py-3 last:border-0"
            >
              <span
                className={cn(
                  "grid h-9 w-9 shrink-0 place-items-center rounded-full font-display text-sm",
                  participant.paid
                    ? "bg-green-soft text-green"
                    : "bg-paper text-muted",
                )}
              >
                {participant.name.slice(0, 1).toUpperCase()}
              </span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm font-medium">{participant.name}</p>
                <p className="font-mono text-[10px] text-muted">
                  {formatFiat(BigInt(participant.shareFiatCents), status.currency)}
                </p>
              </div>
              {participant.paid ? (
                <Badge variant="good">
                  <Check size={10} /> Paid
                </Badge>
              ) : (
                <Badge variant="neutral">
                  <Clock size={10} /> Pending
                </Badge>
              )}
              {participant.signature && (
                <a
                  href={`https://solscan.io/tx/${participant.signature}`}
                  target="_blank"
                  rel="noreferrer"
                  aria-label={`View ${participant.name}'s payment`}
                  className="rounded-full p-1 text-muted transition-colors hover:bg-paper hover:text-ink"
                >
                  <ArrowUpRight size={14} />
                </a>
              )}
            </div>
          ))}
        </div>
      </Card>

      {otherFiat !== null && otherFiat > 0n && (
        <div className="mt-3 rounded-2xl border border-line bg-paper/60 px-4 py-3 text-[10px] leading-relaxed text-muted">
          <span className="font-medium text-ink">
            {formatFiat(otherFiat, status.currency)} other USDC
          </span>{" "}
          received since the tab was created. This can be a swap payment (no
          per-person reference) or unrelated money sent to the organizer.
        </div>
      )}

      <p className="mt-3 px-1 font-mono text-[9px] text-muted">
        Organizer {tab.host.slice(0, 4)}…{tab.host.slice(-4)} · auto-refreshes
        every 15s
      </p>
    </>
  );
}
