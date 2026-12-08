import Link from "next/link";
import { Brand } from "@/components/brand";
import { buttonClasses } from "@/components/ui";

export default function NotFound() {
  return (
    <main className="grid min-h-dvh place-items-center px-6">
      <div className="w-full max-w-md text-center">
        <Brand className="inline-block" size="lg" />
        <p className="mt-10 text-[13px] font-medium text-accent">
          404 · Page not found
        </p>
        <h1 className="mt-4 text-[44px] font-semibold leading-[1.04] tracking-[-0.035em]">
          This tab closed.
        </h1>
        <p className="mt-3 text-sm leading-relaxed text-muted">
          The page you&apos;re looking for doesn&apos;t exist. Maybe the link was
          mistyped?
        </p>
        <Link href="/" className={buttonClasses({ className: "mt-6" })}>
          Back to Tab
        </Link>
      </div>
    </main>
  );
}
