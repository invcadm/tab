import { NextResponse } from "next/server";
import { z } from "zod";
import { getJupiterQuote } from "@/lib/jupiter";
import { getMintPriceFiat } from "@/lib/coingecko";
import { toApiError } from "@/lib/errors";
import { isSameOrigin } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { fiatToTokenUnits, toCents } from "@/lib/money";
import { resolveShare } from "@/lib/pricing";import { getTokenDisplays } from "@/lib/solana";
import {
  SOL_MINT,
  USDC_MINT,
  decodeTab,
  isValidPublicKey,
} from "@/lib/tab";

export const runtime = "nodejs";

const schema = z.object({
  payload: z.string().min(10).max(2000),
  as: z.number().int().min(0).max(11),
  inputMint: z.string().min(32).max(44),
  payer: z.string().min(32).max(44).optional(),
});

function isClose(actual: bigint, target: bigint, bps = 200n): boolean {
  if (target <= 0n) return false;
  return (
    actual >= (target * (10_000n - bps)) / 10_000n &&
    actual <= (target * (10_000n + bps)) / 10_000n
  );
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Bad request." }, { status: 403 });
  }
  if (!rateLimit(`quote:${clientKey(request)}`, 30)) {
    return NextResponse.json(
      { error: "Too many requests. Wait a moment and try again." },
      { status: 429 },
    );
  }

  let body: unknown;
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  const parsed = schema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  const input = parsed.data;
  if (!isValidPublicKey(input.inputMint)) {
    return NextResponse.json({ error: "Unknown token." }, { status: 400 });
  }
  if (input.payer && !isValidPublicKey(input.payer)) {
    return NextResponse.json({ error: "Unknown wallet." }, { status: 400 });
  }

  let tab;
  try {
    tab = decodeTab(input.payload);
  } catch (error) {
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Invalid tab link." },
      { status: 400 },
    );
  }

  try {
    const share = await resolveShare(tab, input.as);
    const [display] = await getTokenDisplays([input.inputMint]);
    const tokenPrice = await getMintPriceFiat(input.inputMint, tab.currency);

    const estimate =
      tokenPrice.price !== null && display.decimals !== null
        ? fiatToTokenUnits(share.shareCents, tokenPrice.price, display.decimals)
        : null;

    let jupiter = null;
    if (input.inputMint !== USDC_MINT) {
      jupiter = await getJupiterQuote({
        inputMint: input.inputMint,
        outputMint: USDC_MINT,
        amount: share.usdcMicro,
        swapMode: "ExactOut",
        taker: input.payer,
        receiver: tab.host,
      });

      // Some deployments ignore swapMode; never present an ExactIn result as ExactOut.
      if (jupiter && !isClose(BigInt(jupiter.outAmount), share.usdcMicro)) {
        jupiter = null;
      }

      if (!jupiter && estimate) {
        jupiter = await getJupiterQuote({
          inputMint: input.inputMint,
          outputMint: USDC_MINT,
          amount: estimate,
          swapMode: "ExactIn",
          taker: input.payer,
          receiver: tab.host,
        });
      }
    }

    let divergencePct: number | null = null;
    if (
      jupiter &&
      tokenPrice.price !== null &&
      display.decimals !== null &&
      jupiter.swapMode === "ExactOut"
    ) {
      const expected = fiatToTokenUnits(
        share.shareCents,
        tokenPrice.price,
        display.decimals,
      );
      if (expected > 0n) {
        const difference = BigInt(jupiter.inAmount) - expected;
        divergencePct = Number((difference * 10_000n) / expected) / 100;
      }
    }

    let tokenAmount: bigint | null = null;
    let tokenAmountSource: "usdc" | "jupiter" | "coingecko" | null = null;
    if (input.inputMint === USDC_MINT) {
      tokenAmount = share.usdcMicro;
      tokenAmountSource = "usdc";
    } else if (jupiter) {
      tokenAmount = BigInt(jupiter.inAmount);
      tokenAmountSource = "jupiter";
    } else if (estimate) {
      tokenAmount = estimate;
      tokenAmountSource = "coingecko";
    }

    const solPrice = await getMintPriceFiat(SOL_MINT, tab.currency);
    const feeFiat =
      solPrice.price !== null ? (5000 * solPrice.price) / 1e9 : null;

    const warnings: string[] = [];
    if (share.usdcPriceSource === "assumed") {
      warnings.push("USDC is treated as $1.00 because no market price is available.");
    }
    if (share.usdcPriceStale) {
      warnings.push("The USDC price may be a moment old.");
    }
    if (tokenPrice.price === null) {
      warnings.push("We can't check this token's price right now.");
    }
    if (tokenPrice.stale) {
      warnings.push("This token's price may be a moment old.");
    }
    if (divergencePct !== null && divergencePct > 3) {
      warnings.push(
        `This route asks for about ${divergencePct.toFixed(1)}% more than the market price.`,
      );
    }
    if (display.decimals === null) {
      warnings.push("This token's decimals couldn't be read, so the amount can't be shown.");
    }

    return NextResponse.json({
      ok: true,
      currency: tab.currency,
      participant: {
        index: input.as,
        name: share.participant.n,
        shareFiatCents: share.shareCents.toString(),
      },
      totalFiatCents: toCents(tab.total).toString(),
      usdc: {
        amountMicro: share.usdcMicro.toString(),
        priceFiat: share.usdcPrice,
        assumed: share.usdcPriceSource === "assumed",
        stale: share.usdcPriceStale,
      },
      input: {
        mint: input.inputMint,
        symbol: display.symbol,
        name: display.name,
        decimals: display.decimals,
        priceFiat: tokenPrice.price,
        priceStale: tokenPrice.stale,
      },
      tokenAmount: tokenAmount?.toString() ?? null,
      tokenAmountSource,
      jupiter: jupiter
        ? {
            inAmount: jupiter.inAmount,
            outAmount: jupiter.outAmount,
            priceImpactPct: jupiter.priceImpactPct,
            swapMode: jupiter.swapMode,
            source: jupiter.source,
          }
        : null,
      divergencePct,
      fee: { lamports: "5000", fiat: feeFiat },
      warnings,
      asOf: Date.now(),
    });
  } catch (error) {
    const apiError = toApiError(error);
    if (apiError.status >= 500) console.error("quote failed", error);
    return NextResponse.json(
      { error: apiError.message, code: apiError.code },
      { status: apiError.status },
    );
  }
}
