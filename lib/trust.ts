import { getTokenInfo, getTokenPools } from "./coingecko";
import { KNOWN_TOKENS, SOL_MINT, USDC_MINT } from "./tab";

export type TrustLevel = "good" | "warn" | "bad";

export type TrustReason = { level: TrustLevel; text: string };

export type TrustReport = {
  mint: string;
  symbol: string;
  name: string | null;
  level: TrustLevel;
  headline: string;
  reasons: TrustReason[];
  hasData: boolean;
  stale: boolean;
  asOf: number;
  metrics: {
    priceUsd: number | null;
    liquidityUsd: number | null;
    holders: number | null;
    top10Pct: number | null;
    marketCapUsd: number | null;
    poolAgeDays: number | null;
    honeypot: boolean | null;
  };
  authorities: {
    mint: { known: boolean; value: string | null };
    freeze: { known: boolean; value: string | null };
  };
};

function getPath(root: unknown, path: string): unknown {
  let current: unknown = root;
  for (const part of path.split(".")) {
    if (current === null || current === undefined || typeof current !== "object") return undefined;
    current = (current as Record<string, unknown>)[part];
  }
  return current;
}

function readField(
  root: unknown,
  paths: string[],
): { found: boolean; value: unknown } {
  for (const path of paths) {
    const value = getPath(root, path);
    if (value !== undefined) return { found: true, value };
  }
  return { found: false, value: undefined };
}

function num(value: unknown): number | null {
  if (typeof value === "number") return Number.isFinite(value) ? value : null;
  if (typeof value === "string") {
    const n = Number(value.replace(/[$,\s]/g, ""));
    return Number.isFinite(n) ? n : null;
  }
  return null;
}

function str(value: unknown): string | null {
  return typeof value === "string" && value.trim() ? value.trim() : null;
}

function boolOrNull(value: unknown): boolean | null {
  if (value === true || value === "true") return true;
  if (value === false || value === "false") return false;
  return null;
}

function authority(root: unknown, paths: string[]): { known: boolean; value: string | null } {
  const field = readField(root, paths);
  if (!field.found) return { known: false, value: null };
  if (field.value === null || field.value === "") return { known: true, value: null };
  const value = str(field.value);
  return { known: value !== null, value };
}

function poolAttributes(raw: unknown): Array<Record<string, unknown>> {
  if (!raw || typeof raw !== "object") return [];
  const data = (raw as { data?: unknown }).data;
  if (!Array.isArray(data)) return [];
  return data
    .map((item) => {
      if (!item || typeof item !== "object") return null;
      const attributes = (item as { attributes?: unknown }).attributes;
      return (attributes ?? item) as Record<string, unknown>;
    })
    .filter((item): item is Record<string, unknown> => item !== null);
}

function compactUsd(value: number): string {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: "compact",
    maximumFractionDigits: 1,
  }).format(value);
}

function percent(value: number): string {
  return `${value >= 10 ? value.toFixed(0) : value.toFixed(1)}%`;
}

export async function getTrustReport(mint: string): Promise<TrustReport> {
  const known = KNOWN_TOKENS[mint];
  const asOf = Date.now();

  if (mint === USDC_MINT || mint === SOL_MINT) {
    return {
      mint,
      symbol: known?.symbol ?? "SOL",
      name: known?.name ?? null,
      level: "good",
      headline: "Looks fine to pay",
      reasons: [
        {
          level: "good",
          text: `This is the canonical ${known?.symbol ?? "SOL"} mint on Solana.`,
        },
      ],
      hasData: true,
      stale: false,
      asOf,
      metrics: {
        priceUsd: null,
        liquidityUsd: null,
        holders: null,
        top10Pct: null,
        marketCapUsd: null,
        poolAgeDays: null,
        honeypot: false,
      },
      authorities: {
        mint: { known: true, value: null },
        freeze: { known: true, value: null },
      },
    };
  }

  const [infoResult, poolsResult] = await Promise.allSettled([
    getTokenInfo(mint),
    getTokenPools(mint),
  ]);

  const info = infoResult.status === "fulfilled" ? infoResult.value : null;
  const pools = poolsResult.status === "fulfilled" ? poolsResult.value : null;
  const stale = Boolean(info?.stale || pools?.stale);
  const hasData = Boolean(info || pools);

  const symbol =
    str(readField(info?.data, ["data.attributes.symbol"]).value) ??
    known?.symbol ??
    `${mint.slice(0, 4)}…${mint.slice(-4)}`;
  const name =
    str(readField(info?.data, ["data.attributes.name"]).value) ?? known?.name ?? null;

  const honeypot = boolOrNull(
    readField(info?.data, [
      "data.attributes.is_honeypot",
      "data.attributes.honeypot",
    ]).value,
  );

  const mintAuthority = authority(info?.data, [
    "data.attributes.mint_authority_address",
    "data.attributes.mint_authority",
  ]);
  const freezeAuthority = authority(info?.data, [
    "data.attributes.freeze_authority_address",
    "data.attributes.freeze_authority",
  ]);

  const top10Raw = num(
    readField(info?.data, [
      "data.attributes.holders.distribution_percentage.top_10",
      "data.attributes.holders.distribution_percentage.top10",
      "data.attributes.top_10_holder_rate",
    ]).value,
  );
  // APIs disagree on 0–1 vs 0–100. Normalize to percent.
  const top10Pct =
    top10Raw === null ? null : top10Raw <= 1 ? top10Raw * 100 : top10Raw;

  const holders = num(
    readField(info?.data, ["data.attributes.holders.count"]).value,
  );

  const priceUsd = num(
    readField(info?.data, [
      "data.attributes.price_usd",
      "data.attributes.price",
    ]).value,
  );
  const marketCapUsd = num(
    readField(info?.data, [
      "data.attributes.market_cap_usd",
      "data.attributes.fdv_usd",
    ]).value,
  );

  const poolList = poolAttributes(pools?.data);
  const reserves = poolList
    .map((pool) => num(pool.reserve_in_usd))
    .filter((value): value is number => value !== null);
  const liquidityUsd = reserves.length ? Math.max(...reserves) : null;

  const poolDates = poolList
    .map((pool) => {
      const raw = pool.pool_created_at ?? pool.pool_created_at_iso;
      const time = typeof raw === "string" ? Date.parse(raw) : num(raw);
      return time && Number.isFinite(time) ? time : null;
    })
    .filter((value): value is number => value !== null);
  const poolAgeDays = poolDates.length
    ? Math.max(0, (asOf - Math.min(...poolDates)) / 86_400_000)
    : null;

  const reasons: TrustReason[] = [];

  if (honeypot === true) {
    reasons.push({ level: "bad", text: "You may not be able to sell this token." });
  } else if (honeypot === null) {
    reasons.push({
      level: "warn",
      text: "We couldn't confirm you can sell this token.",
    });
  }

  if (mintAuthority.known && mintAuthority.value) {
    reasons.push({
      level: "warn",
      text: "The creator can still mint more of this token.",
    });
  }
  if (freezeAuthority.known && freezeAuthority.value) {
    reasons.push({
      level: "warn",
      text: "The creator can freeze your wallet.",
    });
  }
  if (top10Pct !== null && top10Pct > 50) {
    reasons.push({
      level: "warn",
      text: `A few wallets hold ${percent(top10Pct)} of it; the price can crash.`,
    });
  }
  if (liquidityUsd !== null && liquidityUsd < 50_000) {
    reasons.push({
      level: "warn",
      text: `Only ${compactUsd(liquidityUsd)} of liquidity. Hard to sell without moving the price.`,
    });
  }
  if (!hasData) {
    reasons.push({
      level: "warn",
      text: "No safety data for this token. Only pay what you can afford to lose.",
    });
  } else if (!mintAuthority.known || !freezeAuthority.known) {
    reasons.push({
      level: "warn",
      text: "We couldn't check who can mint or freeze this token.",
    });
  }

  if (honeypot === false) {
    if (
      mintAuthority.known &&
      !mintAuthority.value &&
      freezeAuthority.known &&
      !freezeAuthority.value
    ) {
      reasons.push({
        level: "good",
        text: "The creator can't mint more or freeze your wallet.",
      });
    }
    if (liquidityUsd !== null && liquidityUsd >= 50_000) {
      reasons.push({
        level: "good",
        text: "Liquidity looks healthy for a small payment.",
      });
    }
  }

  const level: TrustLevel = reasons.some((reason) => reason.level === "bad")
    ? "bad"
    : reasons.some((reason) => reason.level === "warn")
      ? "warn"
      : "good";

  const headline =
    level === "bad"
      ? "This token looks risky"
      : level === "warn"
        ? hasData
          ? "Pay small amounts only"
          : "No safety data for this token"
        : "Looks fine to pay";

  return {
    mint,
    symbol,
    name,
    level,
    headline,
    reasons,
    hasData,
    stale,
    asOf,
    metrics: {
      priceUsd,
      liquidityUsd,
      holders,
      top10Pct,
      marketCapUsd,
      poolAgeDays,
      honeypot,
    },
    authorities: { mint: mintAuthority, freeze: freezeAuthority },
  };
}
