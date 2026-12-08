import { NextResponse } from "next/server";
import { z } from "zod";
import { getSimplePrices, getTokenPrices } from "@/lib/coingecko";
import { isSameOrigin } from "@/lib/http";
import { clientKey, rateLimit } from "@/lib/rate-limit";
import { getTokenDisplays } from "@/lib/solana";
import { KNOWN_TOKENS, isValidPublicKey } from "@/lib/tab";

export const runtime = "nodejs";

const schema = z.object({
  mints: z.array(z.string().min(32).max(44)).min(1).max(20),
});

async function usdPrices(mints: string[]): Promise<Record<string, number>> {
  const prices: Record<string, number> = {};
  const knownIds: string[] = [];
  const otherMints: string[] = [];

  for (const mint of mints) {
    const known = KNOWN_TOKENS[mint];
    if (known?.coingeckoId) knownIds.push(known.coingeckoId);
    else otherMints.push(mint);
  }

  if (knownIds.length) {
    try {
      const result = await getSimplePrices(knownIds, ["usd"]);
      for (const mint of mints) {
        const id = KNOWN_TOKENS[mint]?.coingeckoId;
        const price = id ? result.data[id]?.usd : undefined;
        if (typeof price === "number") prices[mint] = price;
      }
    } catch {
      // Prices are optional; the picker still works without them.
    }
  }

  if (otherMints.length) {
    try {
      const result = await getTokenPrices(otherMints, ["usd"]);
      for (const mint of otherMints) {
        const price = result.data[mint]?.usd;
        if (typeof price === "number") prices[mint] = price;
      }
    } catch {
      // Same.
    }
  }

  return prices;
}

export async function POST(request: Request) {
  if (!isSameOrigin(request)) {
    return NextResponse.json({ error: "Bad request." }, { status: 403 });
  }
  if (!rateLimit(`tokens:${clientKey(request)}`, 40)) {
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

  const mints = [...new Set(parsed.data.mints)];
  if (!mints.every(isValidPublicKey)) {
    return NextResponse.json({ error: "Unknown token." }, { status: 400 });
  }

  try {
    const [displays, prices] = await Promise.all([
      getTokenDisplays(mints),
      usdPrices(mints),
    ]);

    return NextResponse.json({
      tokens: displays.map((display) => ({
        ...display,
        priceUsd: prices[display.mint] ?? null,
      })),
    });
  } catch {
    return NextResponse.json(
      { error: "Couldn't read this wallet's tokens right now." },
      { status: 503 },
    );
  }
}
