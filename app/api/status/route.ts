import { NextResponse } from "next/server";
import { z } from "zod";
import { getUsdcPriceFiat } from "@/lib/coingecko";
import { toApiError } from "@/lib/errors";
import { toCents, usdcMicroToFiatCents } from "@/lib/money";
import {
  getReferenceSignatures,
  getUsdcAta,
  getUsdcBalanceMicro,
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

    const participants = tab.participants.map((participant, index) => {
      const success = signatureSets[index].rows.find((row) => !row.err);
      return {
        index,
        name: participant.n,
        shareFiatCents: toCents(participant.share).toString(),
        paid: Boolean(success),
        signature: success?.signature ?? null,
      };
    });

    const price = await getUsdcPriceFiat(tab.currency).catch(() => null);
    const priceValue = price?.price ?? null;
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
