import { getUsdcPriceFiat } from "./coingecko";
import { AppError } from "./errors";
import { fiatToUsdcMicro, toCents } from "./money";
import type { TabPayload } from "./tab";

export type ResolvedShare = {
  index: number;
  participant: TabPayload["participants"][number];
  shareCents: bigint;
  usdcMicro: bigint;
  usdcPrice: number;
  usdcPriceSource: "coingecko" | "assumed";
  usdcPriceStale: boolean;
  currency: string;
};

/** Shared by /api/quote and /api/pay so both agree on what is owed. */
export async function resolveShare(
  tab: TabPayload,
  index: number,
): Promise<ResolvedShare> {
  const participant = tab.participants[index];
  if (!participant) {
    throw new AppError("Pick who you are first.", { code: "unknown_participant" });
  }

  const price = await getUsdcPriceFiat(tab.currency);
  if (!price.price) {
    throw new AppError(
      "Prices are unavailable right now. Try USDC if you hold it.",
      { status: 503, code: "price_unavailable" },
    );
  }

  const shareCents = toCents(participant.share);
  if (shareCents <= 0n) {
    throw new AppError("This share is not valid.", { code: "bad_share" });
  }

  const usdcMicro = fiatToUsdcMicro(shareCents, price.price);
  if (usdcMicro <= 0n) {
    throw new AppError("This share is too small to settle.", { code: "bad_share" });
  }

  return {
    index,
    participant,
    shareCents,
    usdcMicro,
    usdcPrice: price.price,
    usdcPriceSource: price.source === "assumed" ? "assumed" : "coingecko",
    usdcPriceStale: price.stale,
    currency: tab.currency,
  };
}
