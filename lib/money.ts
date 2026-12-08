const MICRO = 1_000_000n;

/** Dollars (or any fiat) → integer cents. Use once at the input boundary. */
export function toCents(value: number): bigint {
  if (!Number.isFinite(value) || value <= 0) return 0n;
  return BigInt(Math.round(value * 100));
}

export function centsToNumber(cents: bigint): number {
  return Number(cents) / 100;
}

/** Parse "56.40", "56,4", "1 234.50" into cents without floating point. */
export function parseMoneyToCents(input: string): bigint | null {
  const cleaned = input.trim().replace(/\s/g, "").replace(/,/g, ".");
  const match = cleaned.match(/^(\d{1,9})(?:\.(\d{0,2}))?$/);
  if (!match) return null;
  const whole = BigInt(match[1]);
  const frac = BigInt((match[2] ?? "").padEnd(2, "0"));
  const cents = whole * 100n + frac;
  return cents > 0n ? cents : null;
}

export function formatFiat(
  cents: bigint,
  currency: string,
  options: { alwaysCents?: boolean } = {},
): string {
  const value = Number(cents) / 100;
  const digits = options.alwaysCents || !Number.isInteger(value) ? 2 : 0;
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: digits,
      maximumFractionDigits: 2,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

/** Format a decimal money value (not cents) with sub-cent precision. */
export function formatFiatValue(
  value: number,
  currency: string,
  maxFractionDigits = 4,
): string {
  try {
    return new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
      minimumFractionDigits: 2,
      maximumFractionDigits: maxFractionDigits,
    }).format(value);
  } catch {
    return `${value.toFixed(2)} ${currency}`;
  }
}

export function currencySymbol(currency: string): string {
  try {
    const parts = new Intl.NumberFormat("en-US", {
      style: "currency",
      currency,
    }).formatToParts(0);
    return parts.find((part) => part.type === "currency")?.value ?? currency;
  } catch {
    return currency;
  }
}

/** Format base units (lamports, micro-USDC) as a human decimal string. */
export function formatUnits(units: bigint, decimals: number, maxFractionDigits = 4): string {
  if (decimals <= 0) return new Intl.NumberFormat("en-US").format(units);
  const base = 10n ** BigInt(decimals);
  const whole = units / base;
  const fraction = units % base;
  const fractionString = fraction
    .toString()
    .padStart(decimals, "0")
    .slice(0, Math.max(0, maxFractionDigits))
    .replace(/0+$/, "");
  const wholeString = new Intl.NumberFormat("en-US").format(whole);
  return fractionString ? `${wholeString}.${fractionString}` : wholeString;
}

export function formatUsdc(micro: bigint, maxFractionDigits = 2): string {
  return formatUnits(micro, 6, maxFractionDigits);
}

/** Fixed-decimal USDC for receipts ("18.80" instead of "18.8"). */
export function formatUsdcFixed(micro: bigint, fractionDigits = 2): string {
  const base = 1_000_000n;
  const whole = micro / base;
  const fraction = (micro % base)
    .toString()
    .padStart(6, "0")
    .slice(0, fractionDigits);
  return `${new Intl.NumberFormat("en-US").format(whole)}.${fraction}`;
}

/** Fiat cents → USDC base units, using USDC's price in that fiat. */
export function fiatToUsdcMicro(cents: bigint, usdcPriceFiat: number): bigint {
  if (cents <= 0n || !Number.isFinite(usdcPriceFiat) || usdcPriceFiat <= 0) return 0n;
  const price = BigInt(Math.max(1, Math.round(usdcPriceFiat * 1_000_000)));
  return (cents * MICRO * MICRO) / (price * 100n);
}

/** USDC base units → fiat cents, using USDC's price in that fiat. */
export function usdcMicroToFiatCents(micro: bigint, usdcPriceFiat: number): bigint {
  if (micro <= 0n || !Number.isFinite(usdcPriceFiat) || usdcPriceFiat <= 0) return 0n;
  const price = BigInt(Math.max(1, Math.round(usdcPriceFiat * 1_000_000)));
  return (micro * price) / 10_000_000_000n;
}

/** Fiat cents → token base units, using the token's price in that fiat. */
export function fiatToTokenUnits(
  cents: bigint,
  tokenPriceFiat: number,
  decimals: number,
): bigint {
  if (cents <= 0n || !Number.isFinite(tokenPriceFiat) || tokenPriceFiat <= 0) return 0n;
  if (decimals < 0 || decimals > 18) return 0n;
  const price = BigInt(Math.max(1, Math.round(tokenPriceFiat * 1_000_000)));
  return (cents * 10n ** BigInt(decimals) * MICRO) / (100n * price);
}

/** Token base units → fiat cents, using the token's price in that fiat. */
export function tokenUnitsToFiatCents(
  units: bigint,
  tokenPriceFiat: number,
  decimals: number,
): bigint {
  if (units <= 0n || !Number.isFinite(tokenPriceFiat) || tokenPriceFiat <= 0) return 0n;
  if (decimals < 0 || decimals > 18) return 0n;
  const price = BigInt(Math.max(1, Math.round(tokenPriceFiat * 1_000_000)));
  return (units * price * 100n) / (10n ** BigInt(decimals) * MICRO);
}

export function basisPoints(part: bigint, total: bigint): number {
  if (total <= 0n) return 0;
  return Number((part * 10_000n) / total) / 100;
}

export function shortAddress(address: string, size = 4): string {
  if (address.length <= size * 2 + 1) return address;
  return `${address.slice(0, size)}…${address.slice(-size)}`;
}
