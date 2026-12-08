import { ArrowUpRight, Link2, ShieldCheck, Wallet } from "lucide-react";
import { Brand, Eyebrow } from "@/components/brand";
import { CreateTab } from "@/components/create-tab";

const features = [
  {
    icon: Link2,
    title: "One link, no accounts",
    text: "The split lives in the link. No sign-up, no database, no custody.",
  },
  {
    icon: Wallet,
    title: "Pay from any token",
    text: "SOL, USDC or any SPL token. Exact fiat value, one approval.",
  },
  {
    icon: ShieldCheck,
    title: "A check before you sign",
    text: "Plain-English warnings built from on-chain token data.",
  },
];

export default function HomePage() {
  return (
    <main className="min-h-dvh">
      <div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-5 sm:px-8">
        <header className="flex items-center justify-between py-6">
          <Brand />
          <div className="flex items-center gap-5">
            <span className="hidden font-mono text-[10px] uppercase tracking-[0.18em] text-muted sm:inline">
              Consumer app · Solana
            </span>
            <a
              href="#how"
              className="text-sm text-muted transition-colors hover:text-ink"
            >
              How it works
            </a>
          </div>
        </header>

        <section className="grid flex-1 items-start gap-12 py-8 lg:grid-cols-[1.05fr_0.95fr] lg:gap-16 lg:py-14">
          <div className="max-w-xl lg:sticky lg:top-10">
            <Eyebrow>Split anything · settle in USDC</Eyebrow>
            <h1 className="mt-5 font-display text-[44px] leading-[0.98] tracking-tightest sm:text-6xl lg:text-[66px]">
              One bill.
              <br />
              Everyone pays in the coin they{" "}
              <span className="italic text-accent">already hold</span>.
            </h1>
            <p className="mt-6 max-w-md text-[17px] leading-relaxed text-muted">
              Tab splits the check and settles it on Solana. You get USDC. Your
              friends pay with whatever is in their wallet, after a
              plain-English safety check.
            </p>

            <ul className="mt-8 max-w-md space-y-4">
              {features.map((feature) => (
                <li key={feature.title} className="flex gap-3.5">
                  <span className="mt-0.5 grid h-8 w-8 shrink-0 place-items-center rounded-full border border-line bg-cream text-ink">
                    <feature.icon size={15} strokeWidth={1.8} />
                  </span>
                  <div>
                    <p className="text-sm font-medium text-ink">
                      {feature.title}
                    </p>
                    <p className="mt-0.5 text-sm leading-relaxed text-muted">
                      {feature.text}
                    </p>
                  </div>
                </li>
              ))}
            </ul>

            <div
              id="how"
              className="mt-10 grid max-w-md grid-cols-3 gap-4 border-t border-line pt-6"
            >
              {[
                ["01", "Create", "Total, currency, friends."],
                ["02", "Share", "Send the link or QR."],
                ["03", "Settle", "USDC lands in your wallet."],
              ].map(([step, title, text]) => (
                <div key={step}>
                  <p className="font-mono text-[10px] text-accent">{step}</p>
                  <p className="mt-1.5 text-sm font-medium">{title}</p>
                  <p className="mt-1 text-xs leading-relaxed text-muted">{text}</p>
                </div>
              ))}
            </div>
          </div>

          <div className="lg:sticky lg:top-10">
            <CreateTab />
          </div>
        </section>

        <footer className="flex flex-col gap-2 border-t border-line py-6 text-xs text-muted sm:flex-row sm:items-center sm:justify-between">
          <p>Data by CoinGecko · Settles on Solana · MIT</p>
          <p className="inline-flex items-center gap-1">
            No custody. Funds move wallet to wallet.
            <ArrowUpRight size={12} />
          </p>
        </footer>
      </div>
    </main>
  );
}
