import {
  ArrowRight,
  Check,
  Coins,
  ShieldAlert,
  ShieldCheck,
  Split,
  TrendingUp,
  Wallet,
  Zap,
} from "lucide-react";
import { Brand, Eyebrow } from "@/components/brand";
import { CreateTab } from "@/components/create-tab";
import { buttonClasses } from "@/components/ui";

type FloatKind = "check" | "arrow" | "coins" | "shield" | "split" | "zap" | "wallet";

type FloatCard = {
  label: string;
  sub: string;
  value: string;
  icon: FloatKind;
  progress?: number;
  fade?: boolean;
};

type PositionedCard = FloatCard & {
  position: string;
  rotation: number;
  opacity: number;
  delay: number;
};

const icons: Record<
  FloatKind,
  React.ComponentType<{ size?: number; strokeWidth?: number; className?: string }>
> = {
  check: Check,
  arrow: ArrowRight,
  coins: Coins,
  shield: ShieldAlert,
  split: Split,
  zap: Zap,
  wallet: Wallet,
};

const desktopCards: PositionedCard[] = [
  {
    label: "Maria",
    sub: "paid her share",
    value: "$18.80",
    icon: "check",
    position: "left:8%;top:9%",
    rotation: -3,
    opacity: 0.75,
    delay: 340,
  },
  {
    label: "You send",
    sub: "0.31 SOL",
    value: "≈ $18.80",
    icon: "arrow",
    fade: true,
    position: "left:5%;top:42%",
    rotation: 2,
    opacity: 1,
    delay: 435,
  },
  {
    label: "Ama",
    sub: "still pending",
    value: "$18.80",
    icon: "split",
    position: "left:10%;top:74%",
    rotation: -1.5,
    opacity: 0.85,
    delay: 530,
  },
  {
    label: "They get",
    sub: "USDC on Solana",
    value: "18.80 USDC",
    icon: "coins",
    fade: true,
    position: "left:75%;top:6%",
    rotation: 2.5,
    opacity: 0.7,
    delay: 910,
  },
  {
    label: "Settled",
    sub: "one signature",
    value: "18.80 USDC",
    icon: "zap",
    position: "left:78%;top:39%",
    rotation: -2,
    opacity: 1,
    delay: 815,
  },
  {
    label: "Safety check",
    sub: "Top 10 hold 78%",
    value: "Use USDC",
    icon: "shield",
    progress: 78,
    position: "left:74%;top:72%",
    rotation: 3,
    opacity: 0.9,
    delay: 720,
  },
];

function positionStyle(position: string): React.CSSProperties {
  const style: React.CSSProperties = {};
  for (const part of position.split(";")) {
    const [key, value] = part.split(":");
    if (
      key === "left" ||
      key === "right" ||
      key === "top" ||
      key === "bottom"
    ) {
      style[key] = value;
    }
  }
  return style;
}

function FloatingCard({ card }: { card: PositionedCard }) {
  const Icon = icons[card.icon] ?? Check;
  const solid = card.icon === "check" || card.icon === "zap";

  return (
    <article
      className="overflow-hidden rounded-[12px] border border-line bg-paper shadow-raise"
      style={{ transform: `rotate(${card.rotation}deg)` }}
    >
      <span
        className={
          solid || !card.fade
            ? "block h-[2px] bg-accent"
            : "block h-[2px] bg-gradient-to-r from-accent/45 to-transparent"
        }
      />
      <div className="p-3">
        <div className="flex items-center gap-2">
          <span
            className={
              solid
                ? "flex h-4 w-4 shrink-0 items-center justify-center rounded-full bg-accent text-white"
                : "flex h-4 w-4 shrink-0 items-center justify-center rounded-[5px] border border-accent/40 bg-accent-bg text-accent"
            }
          >
            <Icon size={10} strokeWidth={2.6} />
          </span>
          <span className="truncate text-[12px] font-medium">{card.label}</span>
          {card.progress ? (
            <span className="ml-auto flex shrink-0 items-end gap-[2px]">
              {[4, 7, 5, 9].map((height, index) => (
                <span
                  key={`${height}-${index}`}
                  className="w-[2px] rounded-full bg-accent/25"
                  style={{ height }}
                />
              ))}
            </span>
          ) : null}
        </div>
        <p className="mt-1.5 truncate text-[11px] text-muted">{card.sub}</p>
        <p className="tabular mt-1.5 truncate text-[13px] font-medium tracking-[-0.01em]">
          {card.value}
        </p>
        {card.progress ? (
          <span className="mt-2.5 block h-[3px] w-full overflow-hidden rounded-full bg-accent-bg">
            <span
              className="block h-full rounded-full bg-accent"
              style={{ width: `${card.progress}%`, opacity: 0.6 }}
            />
          </span>
        ) : null}
      </div>
    </article>
  );
}

function HeroArt() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-0 overflow-hidden">
      <div className="absolute inset-0 hidden lg:block">
        <svg
          className="absolute inset-0 h-full w-full"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
        >
          <path
            className="thread"
            style={{ animationDelay: "1625ms" }}
            d="M 13.5 14.5 L 10.5 47.5 L 15.5 79.5 L 47.5 91.5 L 79.5 77.5 L 83.5 44.5 L 80.5 11.5"
            fill="none"
            stroke="#E5E8EE"
            strokeWidth="1"
            strokeLinejoin="round"
            strokeLinecap="round"
            vectorEffect="non-scaling-stroke"
            pathLength="1"
            strokeDasharray="1"
          />
        </svg>

        {[
          [13.5, 14.5, 0.75],
          [10.5, 47.5, 1],
          [15.5, 79.5, 0.85],
          [47.5, 91.5, 0.5],
          [79.5, 77.5, 0.9],
          [83.5, 44.5, 1],
          [80.5, 11.5, 0.7],
        ].map(([left, top, opacity], index) => (
          <span
            key={`${left}-${top}`}
            className="veil absolute h-[5px] w-[5px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-paper ring-1 ring-accent/30"
            style={{
              left: `${left}%`,
              top: `${top}%`,
              opacity,
              animationDelay: `${1625 + index * 208}ms`,
            }}
          />
        ))}

        {desktopCards.map((card, index) => (
          <div
            key={`${card.label}-${index}`}
            className="fall absolute w-[176px]"
            style={{
              ...positionStyle(card.position),
              opacity: card.opacity,
              animationDelay: `${card.delay}ms`,
            }}
          >
            <FloatingCard card={card} />
          </div>
        ))}
      </div>
    </div>
  );
}

const steps = [
  {
    number: "01",
    title: "Create the tab",
    body: "Enter the total, pick a currency, add first names. Tab splits it evenly, down to the cent.",
  },
  {
    number: "02",
    title: "Share one link",
    body: "A link and a QR code. No account, no app, no seed phrase. Anyone with the link can pick their name.",
  },
  {
    number: "03",
    title: "Everyone settles",
    body: "Each person pays with the coin already in their wallet. The organizer receives USDC, wallet to wallet.",
  },
];

export default function HomePage() {
  return (
    <div className="bg-paper">
      <div className="border-b border-line bg-accent-bg">
        <div className="mx-auto max-w-shell px-6 py-2.5 text-center text-[12px] sm:text-[13px]">
          <span className="text-ink">Built for the Long Tail hackathon</span>
          <span className="hidden text-muted sm:inline">
            {" "}
            — CoinGecko API × Superteam
          </span>
        </div>
      </div>

      <header className="sticky top-0 z-40 border-b border-line bg-paper/90 backdrop-blur">
        <div className="mx-auto flex max-w-shell items-center justify-between px-6 py-4">
          <Brand />
          <nav className="flex items-center gap-5 text-[14px] sm:gap-7">
            <a
              href="#how"
              className="hidden text-muted transition-colors hover:text-ink sm:block"
            >
              How it works
            </a>
            <a
              href="#safety"
              className="hidden text-muted transition-colors hover:text-ink md:block"
            >
              Safety
            </a>
            <a
              href="#create"
              className={buttonClasses({
                size: "sm",
                className: "px-4 text-[13px]",
              })}
            >
              Create a tab
            </a>
          </nav>
        </div>
      </header>

      <section className="relative flex items-center overflow-hidden lg:min-h-[calc(100vh-7rem)]">
        <HeroArt />

        <div className="relative mx-auto w-full max-w-2xl px-6 py-14 text-center sm:py-16 lg:py-12">
          <h1 className="mx-auto max-w-[16ch] text-[clamp(2.15rem,4.4vw,3.25rem)] font-semibold leading-[1.04] tracking-[-0.035em]">
            <span className="settle inline-block" style={{ animationDelay: "120ms" }}>
              Split
            </span>{" "}
            <span className="settle inline-block" style={{ animationDelay: "215ms" }}>
              the
            </span>{" "}
            <span className="settle inline-block" style={{ animationDelay: "310ms" }}>
              bill.
            </span>
            <span className="settle mt-1 block font-normal italic text-muted" style={{ animationDelay: "500ms" }}>
              Settle in any{" "}
              <span className="settle inline-block" style={{ animationDelay: "700ms" }}>
                token.
              </span>
            </span>
          </h1>

          <p
            className="settle mx-auto mt-4 max-w-[36ch] text-[16px] leading-relaxed text-muted"
            style={{ animationDelay: "1120ms" }}
          >
            One link for the whole table. The organizer gets USDC; everyone else
            pays from the wallet they already have.
          </p>

          <div id="create" className="mx-auto mt-7 max-w-[460px] scroll-mt-24 text-left">
            <CreateTab />
          </div>

          <p
            className="settle mt-5 text-[12px] leading-relaxed text-muted"
            style={{ animationDelay: "1320ms" }}
          >
            No accounts. No custody. Prices by CoinGecko, settlement on Solana.
          </p>
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto max-w-shell px-6 py-16 sm:py-20 md:py-24">
          <Eyebrow>The problem</Eyebrow>
          <h2 className="mt-5 max-w-[22ch] text-[clamp(1.75rem,4vw,2.75rem)] font-semibold leading-[1.08] tracking-[-0.03em]">
            The bill is one number
            <span className="block font-normal italic text-muted">
              The wallets are five
            </span>
          </h2>

          <div className="mt-8 grid gap-10 md:grid-cols-2">
            <div className="max-w-copy space-y-4 text-[16px] leading-relaxed text-muted">
              <p>
                Dinner ends and the group chat starts. Half the table holds SOL.
                One person has USDC. Someone else only has a token they bought
                last month and barely remember the name of.
              </p>
              <p>
                The person who paid has to chase everyone, price each transfer,
                and hope nobody sends something they cannot sell.
              </p>
              <p className="text-ink">
                The rail already exists. It is one link and one signature. It
                just was not built for a dinner table.
              </p>
            </div>

            <ul className="space-y-3 text-[16px] leading-relaxed">
              {[
                "What if everyone paid in the coin they already hold?",
                "What if the person who paid only had to receive USDC?",
                "What if the safety check came before the signature, not after?",
              ].map((question) => (
                <li
                  key={question}
                  className="border-b border-line pb-3 italic text-muted"
                >
                  {question}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </section>

      <section id="how" className="border-t border-line scroll-mt-16">
        <div className="mx-auto max-w-shell px-6 py-16 sm:py-20 md:py-24">
          <Eyebrow>How it works</Eyebrow>
          <h2 className="mt-5 max-w-[20ch] text-[clamp(1.75rem,4vw,2.75rem)] font-semibold leading-[1.08] tracking-[-0.03em]">
            Three steps for the table
            <span className="block font-normal italic text-muted">
              One signature underneath
            </span>
          </h2>

          <div className="mt-10 divide-y divide-line border-y border-line">
            {steps.map((step) => (
              <div key={step.number} className="grid gap-3 py-7 md:grid-cols-[4rem_1fr]">
                <span className="tabular text-[14px] text-muted">{step.number}</span>
                <div>
                  <h3 className="text-[19px] font-medium tracking-[-0.01em]">
                    {step.title}
                  </h3>
                  <p className="mt-2 max-w-[56ch] text-[16px] leading-relaxed text-muted">
                    {step.body}
                  </p>
                </div>
              </div>
            ))}
          </div>

          <figure className="mt-12">
            <div className="rounded-card border border-line p-5 md:p-8">
              <div className="flex flex-col gap-5 sm:flex-row sm:items-start sm:justify-between sm:gap-6">
                <div>
                  <p className="text-[12px] text-muted">Maria&apos;s share</p>
                  <p className="tabular mt-1 text-[20px] font-semibold tracking-[-0.02em]">
                    $18.80
                  </p>
                  <p className="mt-0.5 text-[13px] text-muted">Tab · 3 people</p>
                </div>
                <p className="max-w-[30ch] text-[13px] leading-relaxed text-muted sm:text-right">
                  The amount is fixed in fiat. The token amount moves with the
                  market until the quote is signed.
                </p>
              </div>

              <div className="mt-7 overflow-hidden rounded-card bg-ink text-white">
                <div className="flex items-start justify-between gap-3 p-4 sm:p-5">
                  <div>
                    <p className="text-[11px] uppercase tracking-[0.12em] text-white/45">
                      You send
                    </p>
                    <p className="tabular mt-1.5 text-[22px] font-semibold tracking-[-0.02em]">
                      0.31 SOL
                    </p>
                    <p className="mt-0.5 text-[12px] text-white/45">≈ $18.80</p>
                  </div>
                  <ArrowRight size={16} className="mt-6 shrink-0 text-white/30" />
                  <div className="text-right">
                    <p className="text-[11px] uppercase tracking-[0.12em] text-white/45">
                      They get
                    </p>
                    <p className="tabular mt-1.5 text-[22px] font-semibold tracking-[-0.02em]">
                      18.80 USDC
                    </p>
                    <p className="mt-0.5 text-[12px] text-white/45">on Solana</p>
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-t border-white/10 px-4 py-3 text-[11px] text-white/50 sm:px-5">
                  <span>Fee ≈ $0.0002</span>
                  <span>Price impact 0.01%</span>
                  <span className="ml-auto inline-flex items-center gap-1.5 text-[#8CD9AE]">
                    <span className="h-1.5 w-1.5 rounded-full bg-[#8CD9AE]" />
                    Quote held 30s
                  </span>
                </div>
              </div>

              <div className="mt-7 flex flex-wrap items-center gap-x-3 gap-y-1 border-t border-line pt-5">
                <span className="rounded-full bg-accent-bg px-3 py-1 text-[12px] font-medium text-accent">
                  One approval
                </span>
                <span className="text-[14px] text-muted">
                  The payer signs once. The organizer receives USDC.
                </span>
              </div>
            </div>
            <figcaption className="mt-3 text-[13px] text-muted">
              Example quote. Live routes come from Jupiter; every fiat value comes
              from CoinGecko.
            </figcaption>
          </figure>
        </div>
      </section>

      <section id="safety" className="border-t border-line scroll-mt-16">
        <div className="mx-auto max-w-shell px-6 py-16 sm:py-20 md:py-24">
          <Eyebrow>A check before you sign</Eyebrow>
          <h2 className="mt-5 max-w-[22ch] text-[clamp(1.75rem,4vw,2.75rem)] font-semibold leading-[1.08] tracking-[-0.03em]">
            A new token looks like
            <span className="block font-normal italic text-muted">
              every other token
            </span>
          </h2>

          <div className="mt-8 grid gap-10 md:grid-cols-2 md:items-start">
            <div className="max-w-copy space-y-4 text-[16px] leading-relaxed text-muted">
              <p>
                Before the signature, Tab asks CoinGecko what the chain already
                knows: can the creator mint more supply, can they freeze your
                wallet, how deep is the pool, and who holds most of it.
              </p>
              <p>
                The answer arrives in one sentence, in plain English, with the
                option to pay in USDC instead. If the data is missing, Tab says so
                rather than pretending the token is safe.
              </p>
              <p className="text-ink">
                A red card is never a guarantee. It is a reason to stop and read.
              </p>
            </div>

            <div className="rounded-card border border-warning/25 bg-warning-bg p-5">
              <div className="flex items-start gap-2.5">
                <ShieldAlert size={16} className="mt-0.5 shrink-0 text-warning" />
                <div className="min-w-0 flex-1">
                  <p className="text-[14px] font-semibold leading-snug text-ink">
                    Pay small amounts only
                  </p>
                  <p className="mt-0.5 truncate text-[12px] text-muted">
                    EXAMPLE · Play money
                  </p>
                </div>
                <span className="rounded-full bg-warning-bg px-2.5 py-1 text-[11px] font-medium text-warning ring-1 ring-warning/20">
                  Caution
                </span>
              </div>

              <ul className="mt-4 space-y-2">
                {[
                  "A few wallets hold 78% of it; the price can crash.",
                  "Only $4.1k of liquidity. Hard to sell without moving the price.",
                  "The creator can still mint more of this token.",
                ].map((line) => (
                  <li key={line} className="flex gap-2 text-[13px] leading-snug text-ink/80">
                    <span className="mt-[6px] h-1 w-1 shrink-0 rounded-full bg-warning" />
                    {line}
                  </li>
                ))}
              </ul>

              <p className="mt-4 border-t border-ink/10 pt-3 text-[11px] text-muted">
                Liquidity $4.1k · Top 10 hold 78% · Mint authority active
              </p>

              <div className="mt-4 flex h-10 w-full items-center justify-center rounded-control border border-line bg-paper text-[13px] font-medium text-ink">
                Use USDC instead
              </div>

              <p className="mt-3 text-[11px] leading-snug text-muted">
                Based on on-chain data from CoinGecko. Never a guarantee.
              </p>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto max-w-shell px-6 py-16 sm:py-20 md:py-24">
          <Eyebrow>What is actually built</Eyebrow>
          <h2 className="mt-5 max-w-[22ch] text-[clamp(1.75rem,4vw,2.75rem)] font-semibold leading-[1.08] tracking-[-0.03em]">
            Not a mockup
            <span className="block font-normal italic text-muted">
              Real wallets, real settlement
            </span>
          </h2>

          <p className="mt-8 max-w-[54ch] text-[16px] leading-relaxed text-muted">
            Tab runs on Solana mainnet. The split lives in the link, so there is no
            database to trust and no account to create. Payments move directly from
            the payer&apos;s wallet to the organizer&apos;s USDC account.
          </p>

          <div className="mt-9 grid gap-px overflow-hidden rounded-card border border-line bg-line sm:grid-cols-3">
            {[
              ["2", "ways to pay — direct USDC or a Jupiter swap from any SPL token"],
              ["1", "signature from the payer; the organizer only receives"],
              ["0", "custody, accounts, or database between the two wallets"],
            ].map(([stat, label]) => (
              <div key={label} className="bg-paper p-6">
                <p className="tabular text-[30px] font-semibold tracking-[-0.03em]">
                  {stat}
                </p>
                <p className="mt-1 text-[14px] leading-relaxed text-muted">{label}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 grid gap-6 md:grid-cols-2">
            <div className="flex gap-3">
              <ShieldCheck size={18} className="mt-0.5 shrink-0 text-accent" />
              <div>
                <h3 className="text-[15px] font-medium">Safety is part of the quote</h3>
                <p className="mt-1 max-w-copy text-[15px] leading-relaxed text-muted">
                  CoinGecko&apos;s on-chain token info and pool depth become one
                  plain-English card before anything is signed.
                </p>
              </div>
            </div>
            <div className="flex gap-3">
              <TrendingUp size={18} className="mt-0.5 shrink-0 text-accent" />
              <div>
                <h3 className="text-[15px] font-medium">Execution is checked against the market</h3>
                <p className="mt-1 max-w-copy text-[15px] leading-relaxed text-muted">
                  Tab compares the Jupiter route with CoinGecko&apos;s reference
                  price and warns when the route asks for more.
                </p>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="border-t border-line bg-surface">
        <div className="mx-auto max-w-shell px-6 py-24 text-center sm:py-28">
          <h2 className="mx-auto max-w-[18ch] text-[clamp(2rem,5vw,3.25rem)] font-semibold leading-[1.05] tracking-[-0.03em]">
            Get the bill settled.
            <span className="block font-normal italic text-muted">
              Don&apos;t chase five wallets.
            </span>
          </h2>
          <div className="mt-9 flex justify-center">
            <a href="#create" className={buttonClasses({ className: "px-6 py-3.5" })}>
              <Wallet size={16} /> Create a tab
            </a>
          </div>
        </div>
      </section>

      <footer className="border-t border-line">
        <div className="mx-auto flex max-w-shell flex-wrap items-center justify-between gap-4 px-6 py-8 text-[13px] text-muted">
          <span>Tab — split anything, settle in USDC</span>
          <span>Data by CoinGecko · Built on Solana</span>
        </div>
      </footer>
    </div>
  );
}
