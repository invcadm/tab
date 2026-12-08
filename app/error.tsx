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
        <Brand className="inline-block" size="lg" />
        <p className="mt-10 text-[13px] font-medium text-accent">
          Something went wrong
        </p>
        <h1 className="mt-4 text-[44px] font-semibold leading-[1.04] tracking-[-0.035em]">
          The tab slipped.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          Nothing was charged. Try again, or head back home.
        </p>
        {error.digest && (
          <p className="mt-2 font-mono text-[10px] text-muted">ref {error.digest}</p>
        )}
        <div className="mt-6 flex items-center justify-center gap-3">
          <Button onClick={reset}>Try again</Button>
          <a
            href="/"
            className="text-sm text-muted underline underline-offset-4 hover:text-ink"
          >
            Home
          </a>
        </div>
      </div>
    </main>
  );
}
