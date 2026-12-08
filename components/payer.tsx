"use client";

import { useEffect, useMemo, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { VersionedTransaction } from "@solana/web3.js";
import { motion } from "framer-motion";
import {
  ArrowRight,
  ArrowUpRight,
  Check,
  ChevronDown,
  ExternalLink,
  RefreshCw,
  TriangleAlert,
  Wallet,
} from "lucide-react";
import type { TrustLevel } from "@/lib/trust";
import { SOL_MINT, USDC_MINT, decodeTab, type TabPayload } from "@/lib/tab";
import {
  formatFiat,
  formatFiatValue,
  formatUnits,
  formatUsdcFixed,
  shortAddress,
  toCents,
} from "@/lib/money";
import { deserializeTransaction, serializeTransaction } from "@/lib/tx";
import { cn } from "@/lib/cn";
import { Brand, Eyebrow } from "./brand";
import { Badge, Button, Card, Spinner, buttonClasses } from "./ui";
import { TrustCard } from "./trust-card";
import { useWalletTokens } from "./use-wallet-tokens";
import { WalletButton } from "./wallet-button";

type Quote = {
  currency: string;
  participant: { index: number; name: string; shareFiatCents: string };
  totalFiatCents: string;
  usdc: { amountMicro: string; priceFiat: number; assumed: boolean; stale: boolean };
  input: {
    mint: string;
    symbol: string;
    name: string | null;
    decimals: number | null;
    priceFiat: number | null;
    priceStale: boolean;
  };
  tokenAmount: string | null;
  tokenAmountSource: "usdc" | "jupiter" | "coingecko" | null;
  jupiter: {
    inAmount: string;
    outAmount: string;
    priceImpactPct: number;
    swapMode: "ExactIn" | "ExactOut";
    source: "v1" | "v2";
  } | null;
  divergencePct: number | null;
  fee: { lamports: string; fiat: number | null };
  warnings: string[];
  asOf: number;
};

type BuildResponse = {
  mode: "direct" | "swap";
  transaction: string;
  requestId?: string | null;
  amountMicro?: string;
  inAmount?: string;
  outAmount?: string;
  exact?: boolean;
};

type Receipt = {
  signature: string;
  name: string;
  usdc: string;
  sentSymbol: string;
  sentAmount: string | null;
  confirmed: boolean;
};

type PaidState = {
  paid: boolean;
  signature: string | null;
  map: Record<number, boolean>;
};

type PaymentTx = ReturnType<typeof deserializeTransaction>;

function friendly(error: unknown): string {
  const raw = error instanceof Error ? error.message : "";
  const message = raw.toLowerCase();
  if (message.includes("user rejected") || message.includes("rejected the request")) {
    return "You cancelled in your wallet. Nothing was sent.";
  }
  if (message.includes("insufficient funds") || message.includes("insufficient lamports")) {
    return "Not enough SOL for the network fee.";
  }
  if (message.includes("wallet not connected")) {
    return "Connect your wallet first.";
  }
  if (message.includes("blockhash")) {
    return "The quote expired. Try again.";
  }
  return raw && raw.length < 180
    ? raw
    : "Something went wrong. Nothing was sent. Try again.";
}

function Shell({ children }: { children: React.ReactNode }) {
  return (
    <main className="mx-auto flex min-h-dvh w-full max-w-[520px] flex-col px-5 pb-8 pt-5">
      <header className="flex items-center justify-between">
        <Brand />
        <Badge variant="neutral">
          <span className="h-1.5 w-1.5 rounded-full bg-positive" /> Solana
        </Badge>
      </header>
      <div className="mt-6 flex-1">{children}</div>
      <footer className="mt-8 text-center text-[11px] text-muted">
        Settles in USDC · Prices by CoinGecko · No custody
      </footer>
    </main>
  );
}

export function Payer({ payload }: { payload: string }) {
  const decoded = useMemo(() => {
    try {
      return { tab: decodeTab(payload), error: null as string | null };
    } catch (error) {
      return {
        tab: null,
        error: error instanceof Error ? error.message : "This tab link is not valid.",
      };
    }
  }, [payload]);

  if (!decoded.tab) {
    return (
      <Shell>
        <Card className="p-6 text-center">
          <div className="mx-auto grid h-12 w-12 place-items-center rounded-full bg-warning-bg text-warning">
            <TriangleAlert size={22} />
          </div>
          <h1 className="mt-4 text-2xl font-semibold tracking-[-0.02em]">
            This link doesn&apos;t work
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-muted">{decoded.error}</p>
          <a
            href="/"
            className={buttonClasses({ variant: "outline", className: "mt-5" })}
          >
            Go home
          </a>
        </Card>
      </Shell>
    );
  }

  return <PayerInner tab={decoded.tab} payload={payload} />;
}

function PayerInner({ tab, payload }: { tab: TabPayload; payload: string }) {
  const { connection } = useConnection();
  const { publicKey, signTransaction } = useWallet();
  const { tokens, loading: tokensLoading, refresh } = useWalletTokens();

  const [selected, setSelected] = useState<number | null>(
    tab.participants.length === 1 ? 0 : null,
  );
  const [mint, setMint] = useState<string>(USDC_MINT);
  const [quote, setQuote] = useState<Quote | null>(null);
  const [quoteLoading, setQuoteLoading] = useState(false);
  const [quoteError, setQuoteError] = useState<string | null>(null);
  const [quoteNonce, setQuoteNonce] = useState(0);
  const [now, setNow] = useState(Date.now());
  const [trustLevel, setTrustLevel] = useState<TrustLevel | null>(null);
  const [riskAccepted, setRiskAccepted] = useState(false);
  const [phase, setPhase] = useState<"idle" | "building" | "signing" | "sending">(
    "idle",
  );
  const [error, setError] = useState<string | null>(null);
  const [receipt, setReceipt] = useState<Receipt | null>(null);
  const [paidState, setPaidState] = useState<PaidState | null>(null);
  const [statusNonce, setStatusNonce] = useState(0);
  const [payAgain, setPayAgain] = useState(false);

  const payerKey = publicKey?.toBase58() ?? null;
  const selectedParticipant =
    selected !== null ? tab.participants[selected] : null;
  const selectedShareCents = selectedParticipant
    ? toCents(selectedParticipant.share)
    : null;
  const needsTrust = mint !== USDC_MINT && mint !== SOL_MINT;
  const settled = Boolean(paidState?.paid) && !payAgain;
  const paidMap = paidState?.map ?? {};

  // Large wallets can hold hundreds of SPL tokens. Show the most valuable few
  // in the picker and always keep the current selection visible.
  const visibleTokens = tokens.slice(0, 12);
  if (mint && !visibleTokens.some((token) => token.mint === mint)) {
    const current = tokens.find((token) => token.mint === mint);
    if (current) visibleTokens.push(current);
  }

  // A share that already has a successful on-chain payment shouldn't be paid
  // twice by accident. The reference key makes this exact per person.
  useEffect(() => {
    if (selected === null) {
      setPaidState(null);
      return;
    }

    let cancelled = false;
    setPaidState(null);
    setPayAgain(false);

    (async () => {
      try {
        const response = await fetch("/api/status", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ payload }),
        });
        if (!response.ok) return;
        const data = await response.json();
        const participant = data.participants?.[selected];
        if (!cancelled && participant) {
          const map: Record<number, boolean> = {};
          for (const row of data.participants ?? []) {
            if (row && typeof row.index === "number") {
              map[row.index] = Boolean(row.paid);
            }
          }
          setPaidState({
            paid: Boolean(participant.paid),
            signature:
              typeof participant.signature === "string"
                ? participant.signature
                : null,
            map,
          });
        }
      } catch {
        // Status is advisory; payment still works if it fails.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [payload, selected, statusNonce]);

  useEffect(() => {
    if (!tokens.length) return;
    const current = tokens.find((token) => token.mint === mint);
    if (current && current.amount > 0n) return;
    const usdc = tokens.find((token) => token.mint === USDC_MINT && token.amount > 0n);
    if (usdc) {
      setMint(USDC_MINT);
      return;
    }
    const sol = tokens.find((token) => token.mint === SOL_MINT);
    setMint(sol?.mint ?? tokens[0].mint);
  }, [tokens, mint]);

  useEffect(() => {
    setTrustLevel(null);
    setRiskAccepted(false);
  }, [mint]);

  useEffect(() => {
    if (selected === null || settled) {
      setQuote(null);
      setQuoteError(null);
      return;
    }

    let cancelled = false;
    const timer = setTimeout(async () => {
      setQuoteLoading(true);
      setQuoteError(null);
      try {
        const response = await fetch("/api/quote", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            payload,
            as: selected,
            inputMint: mint,
            payer: payerKey ?? undefined,
          }),
        });
        const data = await response.json();
        if (!response.ok) {
          throw new Error(
            typeof data.error === "string" ? data.error : "Couldn't get a quote.",
          );
        }
        if (!cancelled) {
          setQuote(data as Quote);
          setNow(Date.now());
        }
      } catch (quoteFailure) {
        if (!cancelled) {
          setQuote(null);
          setQuoteError(
            quoteFailure instanceof Error
              ? quoteFailure.message
              : "Couldn't get a quote.",
          );
        }
      } finally {
        if (!cancelled) setQuoteLoading(false);
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [payload, selected, mint, payerKey, quoteNonce, settled]);

  useEffect(() => {
    if (!quote) return;
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, [quote]);

  const quoteAge = quote
    ? Math.max(0, Math.floor((now - quote.asOf) / 1000))
    : 0;
  const quoteExpired = quoteAge > 30;

  async function simulate(transaction: PaymentTx) {
    try {
      // The branch keeps TypeScript on the right overload for each tx type.
      const result =
        transaction instanceof VersionedTransaction
          ? await connection.simulateTransaction(transaction)
          : await connection.simulateTransaction(transaction);

      if (result.value.err) {
        const logs = (result.value.logs ?? []).join(" ");
        if (/insufficient lamports|InsufficientFundsForFee/i.test(logs)) {
          throw new Error("Not enough SOL for the network fee.");
        }
        if (/custom program error: 0x1|insufficient funds|insufficient token/i.test(logs)) {
          throw new Error("Not enough balance for this payment.");
        }
        throw new Error("This payment wouldn't go through. Nothing was sent.");
      }
    } catch (simulationError) {
      const message =
        simulationError instanceof Error ? simulationError.message : "";
      if (
        message.startsWith("Not enough") ||
        message.startsWith("This payment")
      ) {
        throw simulationError;
      }
      // Simulation is best-effort; the wallet will surface real errors.
    }
  }

  async function pay() {
    if (!quote || selected === null || !publicKey || !signTransaction) return;
    setError(null);

    try {
      setPhase("building");
      const buildResponse = await fetch("/api/pay", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "build",
          payload,
          as: selected,
          payer: publicKey.toBase58(),
          inputMint: mint,
        }),
      });
      const build = (await buildResponse.json()) as BuildResponse & {
        error?: string;
      };
      if (!buildResponse.ok || !build.transaction) {
        throw new Error(build.error ?? "Couldn't build the payment.");
      }

      const transaction = deserializeTransaction(build.transaction);
      await simulate(transaction);

      setPhase("signing");
      // Same overload constraint as above.
      const signed =
        transaction instanceof VersionedTransaction
          ? await signTransaction(transaction)
          : await signTransaction(transaction);

      setPhase("sending");
      const signedTransaction = serializeTransaction(signed);
      const signedBy = publicKey.toBase58();
      const body =
        build.mode === "direct" || !build.requestId
          ? {
              action: "send",
              payload,
              payer: signedBy,
              signedTransaction,
            }
          : {
              action: "execute",
              payload,
              payer: signedBy,
              signedTransaction,
              requestId: build.requestId,
            };

      const sendResponse = await fetch("/api/pay", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body),
      });
      const send = await sendResponse.json();
      if (!sendResponse.ok || typeof send.signature !== "string") {
        throw new Error(send.error ?? "The payment didn't land. Check your wallet.");
      }

      const outMicro = BigInt(
        build.outAmount ?? build.amountMicro ?? quote.usdc.amountMicro,
      );
      const sentUnits =
        build.inAmount ??
        (quote.tokenAmount !== null ? quote.tokenAmount : null);
      setReceipt({
        signature: send.signature,
        name: quote.participant.name,
        usdc: formatUsdcFixed(outMicro),
        sentSymbol: quote.input.symbol,
        sentAmount:
          sentUnits !== null && quote.input.decimals !== null
            ? formatUnits(BigInt(sentUnits), quote.input.decimals, 6)
            : null,
        confirmed: send.confirmed !== false,
      });
      setPaidState((current) => ({
        paid: true,
        signature: send.signature,
        map: { ...(current?.map ?? {}), [selected]: true },
      }));
      setStatusNonce((value) => value + 1);
      refresh();
    } catch (paymentError) {
      setError(friendly(paymentError));
    } finally {
      setPhase("idle");
    }
  }

  if (receipt) {
    return (
      <Shell>
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.2 }}
        >
          <Card className="p-6 text-center sm:p-8">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-accent text-white">
              <Check size={26} strokeWidth={2.5} />
            </div>
            <Eyebrow className="mt-5">
              {receipt.confirmed ? "Settled on Solana" : "Sent to Solana"}
            </Eyebrow>
            <h1 className="mt-2 text-[36px] font-semibold tracking-[-0.035em]">
              {receipt.confirmed ? "Paid." : "Sent."}
            </h1>
            <p className="mt-2 text-sm text-muted">
              {receipt.confirmed ? (
                <>
                  {receipt.name} got{" "}
                  <span className="font-medium text-ink">{receipt.usdc} USDC</span>.
                </>
              ) : (
                <>Confirming the payment. This usually takes a few seconds.</>
              )}
            </p>
            {receipt.sentAmount && (
              <p className="mt-1 text-xs text-muted">
                You sent {receipt.sentAmount} {receipt.sentSymbol}.
              </p>
            )}
            <a
              href={`https://solscan.io/tx/${receipt.signature}`}
              target="_blank"
              rel="noreferrer"
              className={buttonClasses({
                variant: "outline",
                size: "sm",
                className: "mt-5",
              })}
            >
              <ExternalLink size={14} /> View on Solscan
            </a>
            <div className="mt-6">
              <Button
                variant="ghost"
                onClick={() => {
                  setReceipt(null);
                  setQuoteNonce((value) => value + 1);
                }}
              >
                Back to tab
              </Button>
            </div>
          </Card>
        </motion.div>
      </Shell>
    );
  }

  return (
    <Shell>
      <Card className="overflow-hidden">
        <div className="border-b border-line px-5 py-5">
          <div className="flex items-center justify-between">
            <Eyebrow>Your share</Eyebrow>
            <span className="text-[11px] text-muted">
              {tab.currency} · {tab.participants.length}{" "}
              {tab.participants.length === 1 ? "person" : "people"}
            </span>
          </div>
          <p className="amount mt-2 text-ink">
            {selectedShareCents !== null
              ? formatFiat(selectedShareCents, tab.currency)
              : formatFiat(toCents(tab.total), tab.currency)}
          </p>
          <p className="mt-1.5 text-[13px] text-muted">
            {selectedParticipant
              ? `${selectedParticipant.n}'s share`
              : "Pick your name to see your share"}
          </p>
        </div>

        <div className="p-5">
          <div>
            <Eyebrow className="text-[12px]">Who are you?</Eyebrow>
            <div className="mt-2 flex flex-wrap gap-2">
              {tab.participants.map((participant, index) => (
                <button
                  key={`${participant.n}-${index}`}
                  type="button"
                  onClick={() => {
                    setSelected(index);
                    setError(null);
                  }}
                  className={cn(
                    "rounded-control border px-3 py-2 text-[13px] transition-colors",
                    selected === index
                      ? "border-ink bg-ink text-white"
                      : "border-line bg-paper text-ink hover:bg-surface",
                  )}
                >
                  {participant.n}
                  <span
                    className={cn(
                      "ml-1.5 text-[11px] tabular",
                      selected === index ? "text-white/55" : "text-muted",
                    )}
                  >
                    {paidMap[index] ? (
                      <span className="inline-flex items-center gap-1">
                        <Check size={9} strokeWidth={3} /> paid
                      </span>
                    ) : (
                      formatFiat(toCents(participant.share), tab.currency)
                    )}
                  </span>
                </button>
              ))}
            </div>
          </div>

          {selected !== null && paidState?.paid && (
            <div className="mt-5 rounded-card border border-line bg-surface p-5 text-center">
              <span className="mx-auto grid h-10 w-10 place-items-center rounded-full bg-accent text-white">
                <Check size={18} strokeWidth={2.5} />
              </span>
              <p className="mt-3 text-sm font-medium text-ink">
                This share is already settled.
              </p>
              <p className="mt-1 text-xs leading-relaxed text-muted">
                {selectedParticipant?.n}&apos;s share has an on-chain payment, so
                there&apos;s nothing left to pay.
              </p>
              <div className="mt-3 flex items-center justify-center gap-4">
                {paidState.signature && (
                  <a
                    href={`https://solscan.io/tx/${paidState.signature}`}
                    target="_blank"
                    rel="noreferrer"
                    className="inline-flex items-center gap-1 text-[11px] text-accent underline decoration-accent/30 underline-offset-4"
                  >
                    View payment <ExternalLink size={11} />
                  </a>
                )}
                <button
                  type="button"
                  onClick={() => setPayAgain(true)}
                  className="text-[11px] text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
                >
                  Still pay
                </button>
              </div>
            </div>
          )}

          {selected !== null && !settled && (
            <div className="mt-5">
              {!publicKey ? (
                <div className="rounded-card border border-line bg-surface p-5 text-center">
                  <span className="mx-auto grid h-10 w-10 place-items-center rounded-full border border-line bg-paper text-ink">
                    <Wallet size={18} />
                  </span>
                  <p className="mt-3 text-sm font-medium">Connect a wallet to pay</p>
                  <p className="mt-1 text-xs text-muted">
                    Phantom or Solflare. Your keys stay in your wallet.
                  </p>
                  <WalletButton className="mt-3 w-full" />
                </div>
              ) : (
                <>
                  <div className="flex items-center justify-between">
                    <Eyebrow className="text-[12px]">Pay with</Eyebrow>
                    <button
                      type="button"
                      onClick={refresh}
                      className="inline-flex items-center gap-1 text-[11px] text-muted transition-colors hover:text-ink"
                    >
                      <RefreshCw
                        size={11}
                        className={tokensLoading ? "animate-spin" : ""}
                      />
                      Refresh
                    </button>
                  </div>
                  <div className="no-scrollbar -mx-1 mt-2 flex gap-2 overflow-x-auto px-1 pb-1">
                    {visibleTokens.map((token) => (
                      <button
                        key={token.mint}
                        type="button"
                        onClick={() => setMint(token.mint)}
                        className={cn(
                          "shrink-0 rounded-control border px-3 py-2 text-left transition-colors",
                          mint === token.mint
                            ? "border-ink bg-ink text-white"
                            : "border-line bg-paper text-ink hover:bg-surface",
                        )}
                      >
                        <span className="block text-xs font-semibold leading-none">
                          {token.symbol}
                        </span>
                        <span
                          className={cn(
                            "mt-1 block text-[10px] leading-none tabular",
                            mint === token.mint ? "text-white/55" : "text-muted",
                          )}
                        >
                          {formatUnits(token.amount, token.decimals, 4)}
                        </span>
                      </button>
                    ))}
                    {tokensLoading && (
                      <span className="inline-flex items-center gap-1.5 px-2 text-[11px] text-muted">
                        <Spinner size={12} /> Reading wallet…
                      </span>
                    )}
                    {!tokensLoading && tokens.length === 0 && (
                      <span className="px-1 py-2 text-[11px] text-muted">
                        No tokens found in this wallet.
                      </span>
                    )}
                    {!tokensLoading &&
                      tokens.length > visibleTokens.length && (
                        <span className="shrink-0 self-center px-1 text-[10px] text-muted">
                          +{tokens.length - visibleTokens.length} more
                        </span>
                      )}
                  </div>
                </>
              )}
            </div>
          )}

          {selected !== null && publicKey && !settled && (
            <div className="mt-5 space-y-3">
              {quoteLoading && (
                <div className="flex items-center gap-2 rounded-card border border-line bg-paper px-4 py-4 text-sm text-muted">
                  <Spinner /> Getting the best route…
                </div>
              )}

              {quoteError && !quoteLoading && (
                <div className="flex gap-2 rounded-card border border-warning/25 bg-warning-bg/60 p-4 text-xs leading-relaxed text-warning">
                  <TriangleAlert size={14} className="mt-0.5 shrink-0" />
                  {quoteError}
                </div>
              )}

              {quote && !quoteLoading && (
                <QuoteView
                  quote={quote}
                  age={quoteAge}
                  expired={quoteExpired}
                  onRefresh={() => setQuoteNonce((value) => value + 1)}
                />
              )}

              {needsTrust && (
                <TrustCard
                  key={mint}
                  mint={mint}
                  onUseUsdc={() => setMint(USDC_MINT)}
                  onLevel={setTrustLevel}
                />
              )}

              {quote && (
                <details className="summary-none group rounded-card border border-line bg-paper">
                  <summary className="flex cursor-pointer items-center justify-between px-4 py-3 text-[13px] font-medium">
                    Why this amount?
                    <ChevronDown
                      size={14}
                      className="text-muted transition group-open:rotate-180"
                    />
                  </summary>
                  <div className="space-y-1.5 border-t border-line px-4 py-3">
                    <DetailRow
                      label="Your share"
                      value={formatFiat(
                        BigInt(quote.participant.shareFiatCents),
                        quote.currency,
                      )}
                    />
                    <DetailRow
                      label="Tab total"
                      value={formatFiat(BigInt(quote.totalFiatCents), quote.currency)}
                    />
                    <DetailRow
                      label="1 USDC"
                      value={`${quote.usdc.priceFiat.toFixed(4)} ${quote.currency}`}
                    />
                    <DetailRow
                      label="Price source"
                      value={
                        quote.usdc.assumed
                          ? "USDC peg (assumed $1)"
                          : "CoinGecko"
                      }
                    />
                    <DetailRow
                      label="Quoted"
                      value={new Date(quote.asOf).toLocaleTimeString()}
                    />
                    <DetailRow
                      label="Network fee"
                      value={
                        quote.fee.fiat !== null
                          ? formatFiatValue(quote.fee.fiat, quote.currency)
                          : "0.000005 SOL"
                      }
                    />
                    <DetailRow
                      label="Route"
                      value={
                        quote.input.mint === USDC_MINT
                          ? "Direct USDC transfer"
                          : quote.jupiter
                            ? `Jupiter ${quote.jupiter.source.toUpperCase()} · ${quote.jupiter.swapMode}`
                            : "No route yet"
                      }
                    />
                    {quote.divergencePct !== null && (
                      <DetailRow
                        label="vs market"
                        value={`${quote.divergencePct > 0 ? "+" : ""}${quote.divergencePct.toFixed(1)}%`}
                      />
                    )}
                  </div>
                </details>
              )}

              {error && (
                <div className="flex gap-2 rounded-control bg-danger-bg px-3 py-2.5 text-xs leading-relaxed text-danger">
                  <TriangleAlert size={14} className="mt-0.5 shrink-0" />
                  {error}
                </div>
              )}

              {quote &&
                (trustLevel === "bad" && !riskAccepted ? (
                  <div className="space-y-2">
                    <Button
                      variant="accent"
                      size="lg"
                      className="w-full"
                      onClick={() => setMint(USDC_MINT)}
                    >
                      Use USDC instead
                    </Button>
                    <button
                      type="button"
                      className="w-full text-center text-[11px] text-muted underline decoration-line-strong underline-offset-4"
                      onClick={() => setRiskAccepted(true)}
                    >
                      I understand the risk, pay anyway
                    </button>
                  </div>
                ) : (
                  <Button
                    size="lg"
                    className="w-full"
                    onClick={() => void pay()}
                    disabled={phase !== "idle" || !signTransaction}
                  >
                    {phase === "building" ? (
                      <>
                        <Spinner /> Building payment…
                      </>
                    ) : phase === "signing" ? (
                      <>
                        <Spinner /> Waiting for your wallet…
                      </>
                    ) : phase === "sending" ? (
                      <>
                        <Spinner /> Sending…
                      </>
                    ) : (
                      <>
                        Pay{" "}
                        {formatFiat(
                          BigInt(quote.participant.shareFiatCents),
                          tab.currency,
                        )}
                        <ArrowRight size={16} />
                      </>
                    )}
                  </Button>
                ))}

              <p className="text-center text-[11px] text-muted">
                One approval in your wallet. No subscription, no custody.
              </p>
            </div>
          )}
        </div>
      </Card>

      <div className="mt-4 flex items-center justify-between px-1 text-[11px] text-muted">
        <span className="font-mono text-[10px]">
          Organizer {shortAddress(tab.host)}
        </span>
        <a
          href={`/t/${payload}/host`}
          className="inline-flex items-center gap-1 transition-colors hover:text-ink"
        >
          Organizer view <ArrowUpRight size={11} />
        </a>
      </div>
    </Shell>
  );
}

function QuoteView({
  quote,
  age,
  expired,
  onRefresh,
}: {
  quote: Quote;
  age: number;
  expired: boolean;
  onRefresh: () => void;
}) {
  const tokenAmount =
    quote.tokenAmount !== null && quote.input.decimals !== null
      ? formatUnits(
          BigInt(quote.tokenAmount),
          quote.input.decimals,
          quote.input.mint === USDC_MINT ? 2 : 6,
        )
      : null;
  const outMicro = BigInt(quote.jupiter?.outAmount ?? quote.usdc.amountMicro);

  return (
    <div className="overflow-hidden rounded-card bg-ink text-white">
      <div className="p-4 sm:p-5">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="text-[11px] uppercase tracking-[0.12em] text-white/45">
              You send
            </p>
            <p className="mt-1.5 truncate text-[22px] font-semibold tracking-[-0.02em] tabular">
              {tokenAmount ?? "…"}{" "}
              <span className="text-[15px] text-white/60">{quote.input.symbol}</span>
            </p>
            <p className="mt-0.5 text-[11px] text-white/45">
              ≈{" "}
              {formatFiat(
                BigInt(quote.participant.shareFiatCents),
                quote.currency,
              )}
            </p>
          </div>
          <ArrowRight size={15} className="mt-6 shrink-0 text-white/25" />
          <div className="min-w-0 text-right">
            <p className="text-[11px] uppercase tracking-[0.12em] text-white/45">
              They get
            </p>
            <p className="mt-1.5 truncate text-[22px] font-semibold tracking-[-0.02em] tabular">
              {formatUsdcFixed(outMicro)}{" "}
              <span className="text-[15px] text-white/60">USDC</span>
            </p>
            <p className="mt-0.5 text-[11px] text-white/45">on Solana</p>
          </div>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-x-3 gap-y-1.5 border-t border-white/10 pt-3 text-[11px] text-white/50">
          <span>
            Fee{" "}
            {quote.fee.fiat !== null
              ? `≈ ${formatFiatValue(quote.fee.fiat, quote.currency)}`
              : "≈ 0.000005 SOL"}
          </span>
          {quote.jupiter && (
            <span>Impact {quote.jupiter.priceImpactPct.toFixed(2)}%</span>
          )}
          <span
            className={cn(
              "ml-auto inline-flex items-center gap-1.5",
              expired ? "text-[#F0C27B]" : "text-[#8CD9AE]",
            )}
          >
            {expired ? "Price may have moved" : `Price held ${30 - age}s`}
            <button
              type="button"
              onClick={onRefresh}
              aria-label="Refresh quote"
              className="rounded-full p-0.5 transition-colors hover:bg-white/10"
            >
              <RefreshCw size={10} />
            </button>
          </span>
        </div>
      </div>

      {quote.warnings.length > 0 && (
        <div className="space-y-1 border-t border-white/10 bg-white/[0.04] px-4 py-2.5">
          {quote.warnings.slice(0, 3).map((warning) => (
            <p
              key={warning}
              className="flex gap-1.5 text-[10px] leading-snug text-[#F0C27B]"
            >
              <TriangleAlert size={10} className="mt-[2px] shrink-0" />
              {warning}
            </p>
          ))}
        </div>
      )}
    </div>
  );
}

function DetailRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-baseline justify-between gap-3 text-[11px]">
      <span className="text-muted">{label}</span>
      <span className="text-right text-ink/80 tabular">{value}</span>
    </div>
  );
}
