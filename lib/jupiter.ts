const V2_BASE = (process.env.JUPITER_API_URL || "https://api.jup.ag/swap/v2").replace(
  /\/$/,
  "",
);
const V1_BASE = (
  process.env.JUPITER_V1_API_URL || "https://lite-api.jup.ag/swap/v1"
).replace(/\/$/, "");

export type SwapMode = "ExactIn" | "ExactOut";

export type JupiterQuote = {
  inAmount: string;
  outAmount: string;
  /** Percent, e.g. 0.01 means 0.01%. */
  priceImpactPct: number;
  swapMode: SwapMode;
  source: "v1" | "v2";
};

export type JupiterOrder = JupiterQuote & {
  transaction: string;
  requestId: string | null;
  feeLamports: number | null;
};

function headers(): Record<string, string> {
  const key = process.env.JUPITER_API_KEY;
  return key ? { "x-api-key": key } : {};
}

async function jupFetch(url: URL, init: RequestInit = {}): Promise<Response | null> {
  try {
    return await fetch(url, {
      ...init,
      headers: { accept: "application/json", ...headers(), ...(init.headers ?? {}) },
      cache: "no-store",
      signal: AbortSignal.timeout(8000),
    });
  } catch {
    return null;
  }
}

function num(value: unknown): number | null {
  const n = typeof value === "string" ? Number(value) : value;
  return typeof n === "number" && Number.isFinite(n) ? n : null;
}

function normalizeQuote(raw: unknown, source: "v1" | "v2"): JupiterQuote | null {
  if (!raw || typeof raw !== "object") return null;
  const data = raw as Record<string, unknown>;
  const inAmount = data.inAmount ?? data.inputAmount;
  const outAmount = data.outAmount ?? data.outputAmount;
  if (inAmount === undefined || outAmount === undefined) return null;
  const inString = String(inAmount);
  const outString = String(outAmount);
  if (!/^\d+$/.test(inString) || !/^\d+$/.test(outString)) return null;

  const impactRaw = num(data.priceImpactPct);
  // Both APIs document a fraction (0.0001 → 0.01%), but guard against a
  // deployment returning percent already: never report a 100x number.
  const impactPercent =
    impactRaw === null || impactRaw < 0
      ? 0
      : impactRaw <= 1
        ? impactRaw * 100
        : impactRaw;

  return {
    inAmount: inString,
    outAmount: outString,
    priceImpactPct: impactPercent,
    swapMode: data.swapMode === "ExactOut" ? "ExactOut" : "ExactIn",
    source,
  };
}

async function v1QuoteRaw(params: {
  inputMint: string;
  outputMint: string;
  amount: bigint;
  swapMode?: SwapMode;
}): Promise<Record<string, unknown> | null> {
  const url = new URL(`${V1_BASE}/quote`);
  url.searchParams.set("inputMint", params.inputMint);
  url.searchParams.set("outputMint", params.outputMint);
  url.searchParams.set("amount", params.amount.toString());
  url.searchParams.set("slippageBps", "50");
  if (params.swapMode) url.searchParams.set("swapMode", params.swapMode);

  const response = await jupFetch(url);
  if (!response?.ok) return null;
  const data = await response.json().catch(() => null);
  return data && typeof data === "object" ? (data as Record<string, unknown>) : null;
}

async function v2Order(params: {
  inputMint: string;
  outputMint: string;
  amount: bigint;
  taker: string;
  receiver: string;
  swapMode?: SwapMode;
}): Promise<JupiterOrder | null> {
  const url = new URL(`${V2_BASE}/order`);
  url.searchParams.set("inputMint", params.inputMint);
  url.searchParams.set("outputMint", params.outputMint);
  url.searchParams.set("amount", params.amount.toString());
  url.searchParams.set("taker", params.taker);
  url.searchParams.set("receiver", params.receiver);
  url.searchParams.set("slippageBps", "50");
  if (params.swapMode) url.searchParams.set("swapMode", params.swapMode);

  const response = await jupFetch(url);
  if (!response?.ok) return null;
  const data = await response.json().catch(() => null);
  const quote = normalizeQuote(data, "v2");
  if (!quote || !data || typeof data !== "object") return null;

  const record = data as Record<string, unknown>;
  const transaction =
    typeof record.transaction === "string" ? record.transaction : null;
  if (!transaction) return null;

  return {
    ...quote,
    transaction,
    requestId: typeof record.requestId === "string" ? record.requestId : null,
    feeLamports: num(
      record.signatureFeeLamports ??
        record.prioritizationFeeLamports ??
        record.feeLamports,
    ),
  };
}

/**
 * Quote only (no transaction). Tries v1, then v2 order when a taker is known.
 */
export async function getJupiterQuote(params: {
  inputMint: string;
  outputMint: string;
  amount: bigint;
  swapMode?: SwapMode;
  taker?: string;
  receiver?: string;
}): Promise<JupiterQuote | null> {
  const raw = await v1QuoteRaw(params);
  if (raw) {
    const quote = normalizeQuote(raw, "v1");
    if (quote) return quote;
  }

  if (params.taker && params.receiver) {
    const order = await v2Order({
      ...params,
      taker: params.taker,
      receiver: params.receiver,
    });
    if (order) {
      return {
        inAmount: order.inAmount,
        outAmount: order.outAmount,
        priceImpactPct: order.priceImpactPct,
        swapMode: order.swapMode,
        source: order.source,
      };
    }
  }

  return null;
}

/**
 * Executable order. v2 /order first; v1 quote + swap as a fallback.
 * `receiverAta` is required for the v1 fallback (destination token account).
 */
export async function getJupiterOrder(params: {
  inputMint: string;
  outputMint: string;
  amount: bigint;
  taker: string;
  receiver: string;
  receiverAta: string;
  swapMode?: SwapMode;
  /** v1 sends straight to receiverAta, so it must already exist. */
  allowV1Fallback?: boolean;
}): Promise<JupiterOrder | null> {
  const order = await v2Order(params);
  if (order) return order;
  if (params.allowV1Fallback === false) return null;

  const raw = await v1QuoteRaw(params);
  if (!raw) return null;

  const response = await jupFetch(new URL(`${V1_BASE}/swap`), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      quoteResponse: raw,
      userPublicKey: params.taker,
      destinationTokenAccount: params.receiverAta,
      wrapAndUnwrapSol: true,
      dynamicComputeUnitLimit: true,
    }),
  });
  if (!response?.ok) return null;

  const data = await response.json().catch(() => null);
  const quote = normalizeQuote(raw, "v1");
  if (!quote || !data || typeof data !== "object") return null;
  const transaction = (data as Record<string, unknown>).swapTransaction;
  if (typeof transaction !== "string") return null;

  return { ...quote, transaction, requestId: null, feeLamports: null };
}

export async function executeJupiterOrder(params: {
  signedTransaction: string;
  requestId: string;
}): Promise<{
  ok: boolean;
  signature: string | null;
  status: string | null;
  error: string | null;
}> {
  const response = await jupFetch(new URL(`${V2_BASE}/execute`), {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      signedTransaction: params.signedTransaction,
      requestId: params.requestId,
    }),
  });

  if (!response) {
    return { ok: false, signature: null, status: null, error: "Jupiter is unreachable." };
  }

  const data = await response.json().catch(() => null);
  const record = (data ?? {}) as Record<string, unknown>;
  const signature =
    typeof record.signature === "string"
      ? record.signature
      : typeof record.txid === "string"
        ? record.txid
        : null;
  const status = typeof record.status === "string" ? record.status : null;
  const error =
    typeof record.error === "string"
      ? record.error
      : typeof record.code === "string"
        ? record.code
        : null;

  return {
    ok: Boolean(signature) && (!status || status.toLowerCase() === "success"),
    signature,
    status,
    error,
  };
}
