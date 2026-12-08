import { USDC_MINT, KNOWN_TOKENS } from "./tab";

export class CoinGeckoError extends Error {
  status: number;

  constructor(message: string, status = 502) {
    super(message);
    this.name = "CoinGeckoError";
    this.status = status;
  }
}

type CacheEntry = { value: unknown; expires: number; fetchedAt: number };
type Cached<T> = { data: T; stale: boolean; asOf: number };

const cache = new Map<string, CacheEntry>();
const MAX_CACHE_ENTRIES = 300;

function baseUrl(): string {
  return (process.env.COINGECKO_API_URL || "https://pro-api.coingecko.com/api/v3").replace(
    /\/$/,
    "",
  );
}

function keyHeaders(): Record<string, string> {
  const key = process.env.COINGECKO_API_KEY;
  if (!key) return {};
  return baseUrl().includes("pro-api")
    ? { "x-cg-pro-api-key": key }
    : { "x-cg-demo-api-key": key };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function remember(key: string, entry: CacheEntry) {
  if (cache.size >= MAX_CACHE_ENTRIES) {
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, entry);
}

async function cg<T>(
  path: string,
  options: {
    query?: Record<string, string | undefined>;
    revalidate: number;
    ttl: number;
  },
): Promise<Cached<T>> {
  const url = new URL(baseUrl() + path);
  for (const [key, value] of Object.entries(options.query ?? {})) {
    if (value !== undefined && value !== "") url.searchParams.set(key, value);
  }

  const cacheKey = url.toString();
  const hit = cache.get(cacheKey);
  if (hit && hit.expires > Date.now()) {
    return { data: hit.value as T, stale: false, asOf: hit.fetchedAt };
  }

  let lastError: unknown = null;
  // 0s, 1s, 2s. Bounded so a page request never hangs for long.
  for (const delay of [0, 1000, 2000]) {
    if (delay) await sleep(delay);

    let response: Response;
    try {
      response = await fetch(url, {
        headers: { accept: "application/json", ...keyHeaders() },
        next: { revalidate: options.revalidate },
      });
    } catch (error) {
      lastError = error;
      continue;
    }

    if (response.ok) {
      const data = (await response.json()) as T;
      remember(cacheKey, {
        value: data,
        expires: Date.now() + options.ttl * 1000,
        fetchedAt: Date.now(),
      });
      return { data, stale: false, asOf: Date.now() };
    }

    lastError = new CoinGeckoError(
      `CoinGecko request failed (${response.status})`,
      response.status === 429 ? 429 : 502,
    );

    if (response.status === 429 || response.status >= 500) continue;
    break;
  }

  if (hit) {
    return { data: hit.value as T, stale: true, asOf: hit.fetchedAt };
  }

  throw lastError instanceof Error
    ? lastError
    : new CoinGeckoError("CoinGecko is unavailable right now.");
}

export async function getSimplePrices(
  ids: string[],
  currencies: string[],
): Promise<Cached<Record<string, Record<string, number>>>> {
  if (!ids.length || !currencies.length) {
    return { data: {}, stale: false, asOf: Date.now() };
  }
  return cg<Record<string, Record<string, number>>>("/simple/price", {
    query: {
      ids: ids.join(","),
      vs_currencies: currencies.join(","),
      include_last_updated_at: "true",
    },
    revalidate: 30,
    ttl: 30,
  });
}

export async function getTokenPrices(
  mints: string[],
  currencies: string[] = ["usd"],
): Promise<Cached<Record<string, Record<string, number>>>> {
  if (!mints.length) {
    return { data: {}, stale: false, asOf: Date.now() };
  }
  return cg<Record<string, Record<string, number>>>("/simple/token_price/solana", {
    query: {
      contract_addresses: mints.join(","),
      vs_currencies: currencies.join(","),
      include_24hr_vol: "true",
      include_market_cap: "true",
    },
    revalidate: 45,
    ttl: 45,
  });
}

export async function getSupportedCurrencies(): Promise<Cached<string[]>> {
  const result = await cg<string[]>("/simple/supported_vs_currencies", {
    revalidate: 86_400,
    ttl: 86_400,
  });
  return result;
}

export async function getTokenInfo(mint: string): Promise<Cached<unknown>> {
  return cg<unknown>(`/onchain/networks/solana/tokens/${mint}/info`, {
    revalidate: 600,
    ttl: 600,
  });
}

export async function getTokenPools(mint: string): Promise<Cached<unknown>> {
  return cg<unknown>(`/onchain/networks/solana/tokens/${mint}/pools`, {
    query: { page: "1" },
    revalidate: 120,
    ttl: 120,
  });
}

export async function getPoolOhlcv(poolAddress: string): Promise<Cached<unknown>> {
  return cg<unknown>(
    `/onchain/networks/solana/pools/${poolAddress}/ohlcv/hour`,
    {
      query: { aggregate: "1", limit: "24" },
      revalidate: 300,
      ttl: 300,
    },
  );
}

export type PriceResult = {
  price: number | null;
  stale: boolean;
  source: "coingecko" | "assumed" | "none";
  asOf: number | null;
};

function normalizePrice(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) && n > 0 ? n : null;
}

/** Price of any Solana mint in a fiat currency, from CoinGecko. */
export async function getMintPriceFiat(mint: string, currency: string): Promise<PriceResult> {
  const vs = currency.toLowerCase();
  const known = KNOWN_TOKENS[mint];

  try {
    if (known?.coingeckoId) {
      const result = await getSimplePrices([known.coingeckoId], [vs]);
      const price = normalizePrice(result.data[known.coingeckoId]?.[vs]);
      return {
        price,
        stale: result.stale,
        source: price ? "coingecko" : "none",
        asOf: result.asOf,
      };
    }

    const result = await getTokenPrices([mint], [vs]);
    const price = normalizePrice(result.data[mint]?.[vs]);
    return {
      price,
      stale: result.stale,
      source: price ? "coingecko" : "none",
      asOf: result.asOf,
    };
  } catch {
    return { price: null, stale: false, source: "none", asOf: null };
  }
}

/**
 * USDC's price in the tab currency. In USD we may fall back to the $1 peg,
 * clearly marked as an assumption rather than market data.
 */
export async function getUsdcPriceFiat(currency: string): Promise<PriceResult> {
  const result = await getMintPriceFiat(USDC_MINT, currency);
  if (result.price) return result;
  if (currency === "USD") {
    return { price: 1, stale: false, source: "assumed", asOf: null };
  }
  return result;
}
