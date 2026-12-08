"use client";

import { Brand } from "@/components/brand";
import { Button } from "@/components/ui";

export default function ErrorPage({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="w-full max-w-md text-center">
        <Brand className="inline-block" />
        <p className="mt-8 font-mono text-[11px] uppercase tracking-[0.18em] text-muted">
          Something went wrong
        </p>
        <h1 className="mt-3 font-display text-5xl tracking-tightest">
          The tab slipped.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Nothing was charged. Try again, or head back home.
        </p>
        {error.digest && (
          <p className="mt-2 font-mono text-[10px] text-muted">ref {error.digest}</p>
        )}
        <div className="mt-6 flex items-center justify-center gap-2">
          <Button onClick={reset}>Try again</Button>
          <a href="/" className="text-sm text-muted underline underline-offset-4 hover:text-ink">
            Home
          </a>
        </div>
      </div>
    </main>
  );
}
