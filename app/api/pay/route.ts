import { NextResponse } from "next/server";
import { z } from "zod";
import {
  executeJupiterOrder,
  getJupiterOrder,
} from "@/lib/jupiter";
import { getMintPriceFiat } from "@/lib/coingecko";
import { toApiError } from "@/lib/errors";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { fiatToTokenUnits } from "@/lib/money";
import { resolveShare } from "@/lib/pricing";
import {
  buildUsdcTransfer,
  getTokenDisplays,
  getUsdcAta,
  hasUsdcAta,
  sendSignedTransaction,
} from "@/lib/solana";
import {
  USDC_MINT,
  decodeTab,
  isValidPublicKey,
  participantReference,
  tabLabel,
} from "@/lib/tab";

export const runtime = "nodejs";

const buildSchema = z.object({
  action: z.literal("build"),
  payload: z.string().min(10).max(2000),
  as: z.number().int().min(0).max(11),
  payer: z.string().min(32).max(44),
  inputMint: z.string().min(32).max(44),
});

const executeSchema = z.object({
  action: z.literal("execute"),
  signedTransaction: z.string().min(20).max(20_000),
  requestId: z.string().min(1).max(200),
});

const sendSchema = z.object({
  action: z.literal("send"),
  signedTransaction: z.string().min(20).max(20_000),
});

const schema = z.discriminatedUnion("action", [
  buildSchema,
  executeSchema,
  sendSchema,
]);

export async function POST(request: Request) {
  if (!rateLimit(`pay:${clientKey(request)}`, 30)) {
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

  try {
    if (input.action === "execute") {
      const result = await executeJupiterOrder({
        signedTransaction: input.signedTransaction,
        requestId: input.requestId,
      });
      if (!result.ok || !result.signature) {
        return NextResponse.json(
          {
            error:
              "Jupiter couldn't land the swap. Nothing was taken. Try again or pay with USDC.",
            code: "swap_failed",
          },
          { status: 502 },
        );
      }
      return NextResponse.json({
        signature: result.signature,
        status: result.status,
      });
    }

    if (input.action === "send") {
      const signature = await sendSignedTransaction(input.signedTransaction);
      return NextResponse.json({ signature });
    }

    if (!isValidPublicKey(input.payer) || !isValidPublicKey(input.inputMint)) {
      return NextResponse.json({ error: "Unknown wallet or token." }, { status: 400 });
    }

    let tab;
    try {
      tab = decodeTab(input.payload);
    } catch (error) {
      return NextResponse.json(
        { error: error instanceof Error ? error.message : "This tab link is not valid." },
        { status: 400 },
      );
    }
    const share = await resolveShare(tab, input.as);

    if (input.inputMint === USDC_MINT) {
      const reference = participantReference(tab, input.as).toBase58();
      const { transaction, hostAta } = await buildUsdcTransfer({
        payer: input.payer,
        host: tab.host,
        amountMicro: share.usdcMicro,
        reference,
        memo: `Tab ${tabLabel(tab)} · ${share.participant.n}`,
      });
      return NextResponse.json({
        mode: "direct",
        transaction,
        amountMicro: share.usdcMicro.toString(),
        reference,
        hostAta,
      });
    }

    const hostAta = getUsdcAta(tab.host).toBase58();
    const hostAtaExists = await hasUsdcAta(tab.host);
    const [display] = await getTokenDisplays([input.inputMint]);
    const tokenPrice = await getMintPriceFiat(input.inputMint, tab.currency);
    const estimate =
      tokenPrice.price !== null && display.decimals !== null
        ? fiatToTokenUnits(share.shareCents, tokenPrice.price, display.decimals)
        : null;

    let order = await getJupiterOrder({
      inputMint: input.inputMint,
      outputMint: USDC_MINT,
      amount: share.usdcMicro,
      taker: input.payer,
      receiver: tab.host,
      receiverAta: hostAta,
      allowV1Fallback: hostAtaExists,
      swapMode: "ExactOut",
    });

    if (order) {
      const out = BigInt(order.outAmount);
      const target = share.usdcMicro;
      if (out < (target * 98n) / 100n || out > (target * 102n) / 100n) {
        order = null;
      }
    }

    if (!order && estimate) {
      order = await getJupiterOrder({
        inputMint: input.inputMint,
        outputMint: USDC_MINT,
        amount: estimate,
        taker: input.payer,
        receiver: tab.host,
        receiverAta: hostAta,
        allowV1Fallback: hostAtaExists,
        swapMode: "ExactIn",
      });
    }

    // If the fallback quoted too little, scale the input once and retry.
    if (order && order.swapMode !== "ExactOut" && estimate) {
      const out = BigInt(order.outAmount);
      if (out < (share.usdcMicro * 995n) / 1000n) {
        const scaled = (estimate * share.usdcMicro) / out;
        const retry = await getJupiterOrder({
          inputMint: input.inputMint,
          outputMint: USDC_MINT,
          amount: scaled,
          taker: input.payer,
          receiver: tab.host,
          receiverAta: hostAta,
          swapMode: "ExactIn",
        });
        if (retry) order = retry;
      }
    }

    if (order) {
      const out = BigInt(order.outAmount);
      if (
        out < (share.usdcMicro * 995n) / 1000n ||
        out > (share.usdcMicro * 102n) / 100n
      ) {
        order = null;
      }
    }

    if (!order) {
      return NextResponse.json(
        {
          error:
            "The swap price moved or swaps are unavailable. Try again, or pay with USDC.",
          code: "swap_unavailable",
        },
        { status: 503 },
      );
    }

    return NextResponse.json({
      mode: "swap",
      transaction: order.transaction,
      requestId: order.requestId,
      inAmount: order.inAmount,
      outAmount: order.outAmount,
      priceImpactPct: order.priceImpactPct,
      source: order.source,
      exact: order.swapMode === "ExactOut",
    });
  } catch (error) {
    const apiError = toApiError(error);
    if (apiError.status >= 500) console.error("pay failed", error);
    return NextResponse.json(
      { error: apiError.message, code: apiError.code },
      { status: apiError.status },
    );
  }
}
