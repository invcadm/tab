import { NextResponse } from "next/server";
import { z } from "zod";
import { getUsdcPriceFiat } from "@/lib/coingecko";
import { toApiError } from "@/lib/errors";
import { isSameOrigin } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { toCents, usdcMicroToFiatCents, fiatToUsdcMicro } from "@/lib/money";
import {
  getReferenceSignatures,
  getUsdcAta,
  getUsdcBalanceMicro,
  verifyUsdcPayment,
} from "@/lib/solana";
import {
  decodeTab,
  isValidPublicKey,
  participantReference,
} from "@/lib/tab";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const schema = z.union([
  z.object({ host: z.string().min(32).max(44) }),
  z.object({ payload: z.string().min(10).max(2000) }),
]);

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Bad request." }, { status: 403 });
  }
  if (!rateLimit(`status:${clientKey(request)}`, 30)) {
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

  try {
    // Baseline lookup at tab creation.
    if ("host" in parsed.data) {
      if (!isValidPublicKey(parsed.data.host)) {
        return NextResponse.json({ error: "Unknown wallet." }, { status: 400 });
      }
      const balance = await getUsdcBalanceMicro(parsed.data.host);
      return NextResponse.json({
        baseline: balance.toString(),
        balance: balance.toString(),
        usdcAta: getUsdcAta(parsed.data.host).toBase58(),
      });
    }

    let tab;
    try {
      tab = decodeTab(parsed.data.payload);
    } catch (error) {
      return NextResponse.json(
        {
          error:
            error instanceof Error ? error.message : "This tab link is not valid.",
        },
        { status: 400 },
      );
    }

    const balance = await getUsdcBalanceMicro(tab.host);
    const baseline = tab.base !== undefined ? BigInt(tab.base) : null;
    const collected =
      baseline === null ? null : balance > baseline ? balance - baseline : 0n;

    const signatureSets = await Promise.all(
      tab.participants.map(async (_participant, index) => {
        try {
          return {
            rows: await getReferenceSignatures(
              participantReference(tab, index).toBase58(),
              2,
            ),
            failed: false,
          };
        } catch {
          return { rows: [], failed: true };
        }
      }),
    );

    const price = await getUsdcPriceFiat(tab.currency).catch(() => null);
    const priceValue = price?.price ?? null;

    const outcomes = await Promise.all(
      signatureSets.map(async (set, index) => {
        const success = set.rows.find((row) => !row.err);
        if (!success) {
          return { paid: false, signature: null, verified: null as boolean | null };
        }

        // The reference alone can be spoofed with any cheap transaction, so
        // confirm the host's USDC actually moved by the expected amount.
        const shareCents = toCents(tab.participants[index].share);
        const expected = priceValue
          ? fiatToUsdcMicro(shareCents, priceValue)
          : null;
        const verified =
          expected !== null && expected > 0n
            ? await verifyUsdcPayment({
                signature: success.signature,
                host: tab.host,
                minAmountMicro: expected,
              }).catch(() => null)
            : null;

        return {
          paid: verified !== false,
          signature: success.signature,
          verified,
        };
      }),
    );

    const participants = tab.participants.map((participant, index) => ({
      index,
      name: participant.n,
      shareFiatCents: toCents(participant.share).toString(),
      paid: outcomes[index].paid,
      signature: outcomes[index].signature,
      verified: outcomes[index].verified,
    }));

    const collectedFiatCents =
      collected !== null && priceValue
        ? usdcMicroToFiatCents(collected, priceValue)
        : null;
    const matchedFiatCents = participants
      .filter((participant) => participant.paid)
      .reduce((sum, participant) => sum + BigInt(participant.shareFiatCents), 0n);

    return NextResponse.json({
      currency: tab.currency,
      hostAta: getUsdcAta(tab.host).toBase58(),
      balance: balance.toString(),
      baseline: baseline?.toString() ?? null,
      collected: collected?.toString() ?? null,
      collectedFiatCents: collectedFiatCents?.toString() ?? null,
      matchedFiatCents: matchedFiatCents.toString(),
      totalFiatCents: toCents(tab.total).toString(),
      usdcPriceFiat: priceValue,
      priceStale: price?.stale ?? false,
      participants,
      partial: signatureSets.some((set) => set.failed),
      updatedAt: Date.now(),
    });
  } catch (error) {
    const apiError = toApiError(error);
    if (apiError.status >= 500) console.error("status failed", error);
    return NextResponse.json(
      {
        error:
          apiError.status >= 500
            ? "Couldn't reach Solana right now. Try again in a moment."
            : apiError.message,
        code: apiError.code,
      },
      { status: apiError.status },
    );
  }
}
