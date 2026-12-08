import { NextResponse } from "next/server";
import { z } from "zod";
import { executeJupiterOrder, getJupiterOrder } from "@/lib/jupiter";
import { getMintPriceFiat } from "@/lib/coingecko";
import { toApiError } from "@/lib/errors";
import { isSameOrigin } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { fiatToTokenUnits } from "@/lib/money";
import { resolveShare } from "@/lib/pricing";
import {
  assertRelayAllowed,
  buildUsdcTransfer,
  getTokenDisplays,
  getUsdcAta,
  hasUsdcAta,
  inspectSignedTransaction,
  sendSignedTransaction,
  waitForConfirmation,
} from "@/lib/solana";
import {
  USDC_MINT,
  decodeTab,
  isValidPublicKey,
  participantReference,
  tabLabel,
} from "@/lib/tab";

export const runtime = "nodejs";

const signedTransaction = z.string().min(20).max(20_000);
const wallet = z.string().min(32).max(44);

const buildSchema = z.object({
  action: z.literal("build"),
  payload: z.string().min(10).max(2000),
  as: z.number().int().min(0).max(11),
  payer: wallet,
  inputMint: z.string().min(32).max(44),
});

const executeSchema = z.object({
  action: z.literal("execute"),
  payload: z.string().min(10).max(2000),
  payer: wallet,
  signedTransaction,
  // Jupiter request IDs are UUID-like. Reject anything else.
  requestId: z.string().min(8).max(200).regex(/^[A-Za-z0-9_-]+$/),
});

const sendSchema = z.object({
  action: z.literal("send"),
  payload: z.string().min(10).max(2000),
  payer: wallet,
  signedTransaction,
});

const schema = z.discriminatedUnion("action", [
  buildSchema,
  executeSchema,
  sendSchema,
]);

function decodePayload(payload: string) {
  try {
    return { tab: decodeTab(payload), error: null as string | null };
  } catch (error) {
    return {
      tab: null,
      error:
        error instanceof Error ? error.message : "This tab link is not valid.",
    };
  }
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Bad request." }, { status: 403 });
  }
  if (!rateLimit(`pay:${clientKey(request)}`, 20)) {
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
    // ── Relayed signed transactions ───────────────────────────────
    // Both paths verify the fee payer and tab destination so this endpoint
    // can't be used as a generic Solana broadcast proxy.
    if (input.action === "execute" || input.action === "send") {
      if (!isValidPublicKey(input.payer)) {
        return NextResponse.json({ error: "Unknown wallet." }, { status: 400 });
      }

      const decoded = decodePayload(input.payload);
      if (!decoded.tab) {
        return NextResponse.json({ error: decoded.error }, { status: 400 });
      }

      const inspected = inspectSignedTransaction(input.signedTransaction);
      assertRelayAllowed(inspected, {
        payer: input.payer,
        hostAta: getUsdcAta(decoded.tab.host).toBase58(),
      });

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
          confirmed: true,
          status: result.status,
        });
      }

      const signature = await sendSignedTransaction(input.signedTransaction);
      const confirmed = signature ? await waitForConfirmation(signature) : false;
      if (!signature) {
        return NextResponse.json(
          { error: "Solana didn't return a signature. Check your wallet." },
          { status: 502 },
        );
      }
      return NextResponse.json({ signature, confirmed });
    }

    // ── Build ─────────────────────────────────────────────────────
    if (!isValidPublicKey(input.payer) || !isValidPublicKey(input.inputMint)) {
      return NextResponse.json({ error: "Unknown wallet or token." }, { status: 400 });
    }

    const decoded = decodePayload(input.payload);
    if (!decoded.tab) {
      return NextResponse.json({ error: decoded.error }, { status: 400 });
    }
    const tab = decoded.tab;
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
      if (out > 0n && out < (share.usdcMicro * 995n) / 1000n) {
        const scaled = (estimate * share.usdcMicro) / out;
        const retry = await getJupiterOrder({
          inputMint: input.inputMint,
          outputMint: USDC_MINT,
          amount: scaled,
          taker: input.payer,
          receiver: tab.host,
          receiverAta: hostAta,
          allowV1Fallback: hostAtaExists,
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
