import { PublicKey, SystemProgram } from "@solana/web3.js";
import { z } from "zod";

export const USDC_MINT = "EPjFWdd5AufqSSqeM2qN1xzybapC8G4wEGGkZwyTDt1v";
export const SOL_MINT = "So11111111111111111111111111111111111111112";
export const USDC_DECIMALS = 6;

export const KNOWN_TOKENS: Record<
  string,
  { symbol: string; name: string; decimals: number; coingeckoId?: string }
> = {
  [SOL_MINT]: { symbol: "SOL", name: "Solana", decimals: 9, coingeckoId: "solana" },
  [USDC_MINT]: { symbol: "USDC", name: "USD Coin", decimals: 6, coingeckoId: "usd-coin" },
  Es9vMFrzaCERmJfrF4H2FYD4KCoNkY11McCe8BenwNYB: {
    symbol: "USDT",
    name: "Tether",
    decimals: 6,
    coingeckoId: "tether",
  },
  DezXAZ8z7PnrnRJjz3wXBoRgixCa6xjnB7YaB1pPB263: {
    symbol: "BONK",
    name: "Bonk",
    decimals: 5,
    coingeckoId: "bonk",
  },
  JUPyiwrYJFskUPiHa7hkeR8VUtAeFoSYbKedZNsDvCN: {
    symbol: "JUP",
    name: "Jupiter",
    decimals: 6,
    coingeckoId: "jupiter-exchange-solana",
  },
  mSoLzYCxHdYgdzU16g5QSh3i5K3z3KZK7ytfqcJm7So: {
    symbol: "mSOL",
    name: "Marinade SOL",
    decimals: 9,
    coingeckoId: "marinade-staked-sol",
  },
};

export const FIATS = ["USD", "EUR", "GBP", "NGN", "PHP", "MYR", "CAD", "AUD"] as const;
export type Fiat = (typeof FIATS)[number];

export const FIAT_LABELS: Record<Fiat, string> = {
  USD: "US Dollar",
  EUR: "Euro",
  GBP: "British Pound",
  NGN: "Nigerian Naira",
  PHP: "Philippine Peso",
  MYR: "Malaysian Ringgit",
  CAD: "Canadian Dollar",
  AUD: "Australian Dollar",
};

const MAX_AMOUNT = 1_000_000_000; // 1e9 in any fiat or token unit.

const participantSchema = z.object({
  n: z.string().trim().min(1, "A name is required").max(24),
  share: z.number().finite().positive().max(MAX_AMOUNT),
});

export const tabSchema = z
  .object({
    v: z.literal(1),
    currency: z
      .string()
      .trim()
      .length(3)
      .toUpperCase()
      .pipe(z.enum(FIATS)),
    total: z.number().finite().positive().max(MAX_AMOUNT),
    tip: z.number().finite().nonnegative().max(MAX_AMOUNT).default(0),
    host: z.string().trim().min(32).max(44),
    hostMint: z.literal("USDC"),
    ref: z.string().trim().min(32).max(44),
    participants: z.array(participantSchema).min(1).max(12),
    createdAt: z.number().int().nonnegative().max(4_102_444_800),
    /** Host USDC balance (base units, string) at tab creation. Optional for old links. */
    base: z.string().regex(/^\d{1,20}$/).optional(),
  })
  .superRefine((tab, ctx) => {
    // A tampered link must not ask anyone for more than the bill itself.
    const sumCents = Math.round(
      tab.participants.reduce((sum, participant) => sum + participant.share, 0) *
        100,
    );
    const totalCents = Math.round((tab.total + tab.tip) * 100);
    if (sumCents > totalCents + 1) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: "The shares add up to more than the total.",
        path: ["participants"],
      });
    }
  });

export type TabPayload = z.infer<typeof tabSchema>;
export type Participant = TabPayload["participants"][number];

/**
 * base64url without relying on Buffer: the browser polyfill used by the wallet
 * stack does not support the "base64url" encoding.
 */
function bytesToBase64Url(bytes: Uint8Array): string {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64UrlToBytes(value: string): Uint8Array {
  const base64 = value.replace(/-/g, "+").replace(/_/g, "/");
  const padded = base64 + "=".repeat((4 - (base64.length % 4)) % 4);
  const binary = atob(padded);
  const bytes = new Uint8Array(binary.length);
  for (let index = 0; index < binary.length; index += 1) {
    bytes[index] = binary.charCodeAt(index);
  }
  return bytes;
}

export function encodeTab(tab: TabPayload): string {
  return bytesToBase64Url(new TextEncoder().encode(JSON.stringify(tab)));
}

export function decodeTab(encoded: string): TabPayload {
  if (!encoded || encoded.length > 2000) {
    throw new Error("This tab link is too long or empty.");
  }

  let json: unknown;
  try {
    json = JSON.parse(new TextDecoder().decode(base64UrlToBytes(encoded)));
  } catch {
    throw new Error("This tab link is damaged. Ask the organizer for a new one.");
  }

  const parsed = tabSchema.safeParse(json);
  if (!parsed.success) {
    throw new Error("This tab link is not valid. Ask the organizer for a new one.");
  }

  const tab = parsed.data;
  try {
    new PublicKey(tab.host);
    new PublicKey(tab.ref);
  } catch {
    throw new Error("This tab link contains an invalid wallet address.");
  }

  return tab;
}

export function isValidPublicKey(value: string): boolean {
  try {
    new PublicKey(value);
    return true;
  } catch {
    return false;
  }
}

export function shortMint(mint: string): string {
  return `${mint.slice(0, 4)}…${mint.slice(-4)}`;
}

/**
 * Deterministic per-person reference key. The organizer's base ref is the seed,
 * so a payment's reference identifies both the tab and the person.
 */
export function participantReference(tab: TabPayload, index: number): PublicKey {
  const participant = tab.participants[index];
  if (!participant) throw new Error("Unknown participant.");
  const seed = new TextEncoder()
    .encode(`p:${index}:${participant.n}`)
    .slice(0, 32);
  return PublicKey.findProgramAddressSync(
    [new PublicKey(tab.ref).toBytes(), seed],
    SystemProgram.programId,
  )[0];
}

export function tabLabel(tab: TabPayload): string {
  return new PublicKey(tab.ref).toBase58().slice(0, 6);
}
