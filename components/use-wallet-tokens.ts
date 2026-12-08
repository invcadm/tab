"use client";

import { useCallback, useEffect, useState } from "react";
import { useConnection, useWallet } from "@solana/wallet-adapter-react";
import { TOKEN_2022_PROGRAM_ID, TOKEN_PROGRAM_ID } from "@solana/spl-token";
import { SOL_MINT, USDC_MINT } from "@/lib/tab";

export type WalletToken = {
  mint: string;
  amount: bigint;
  decimals: number;
  symbol: string;
  name: string | null;
  priceUsd: number | null;
};

type TokenMeta = {
  symbol?: string;
  name?: string | null;
  priceUsd?: number | null;
};

type ParsedToken = { mint: string; amount: bigint; decimals: number };

function collectTokenAccounts(rows: unknown, into: Map<string, ParsedToken>) {
  const value = (rows as { value?: unknown[] } | null)?.value;
  if (!Array.isArray(value)) return;

  for (const row of value) {
    const info = (
      row as {
        account?: {
          data?: {
            parsed?: {
              info?: {
                mint?: string;
                tokenAmount?: { amount?: string; decimals?: number };
              };
            };
          };
        };
      }
    )?.account?.data?.parsed?.info;

    const mint = info?.mint;
    const raw = info?.tokenAmount?.amount;
    if (!mint || !raw) continue;

    const amount = BigInt(raw);
    if (amount <= 0n) continue;

    const existing = into.get(mint);
    if (existing) {
      existing.amount += amount;
    } else {
      into.set(mint, {
        mint,
        amount,
        decimals: Number(info?.tokenAmount?.decimals ?? 0),
      });
    }
  }
}

export function useWalletTokens() {
  const { publicKey } = useWallet();
  const { connection } = useConnection();
  const [tokens, setTokens] = useState<WalletToken[]>([]);
  const [loading, setLoading] = useState(false);
  const [version, setVersion] = useState(0);

  const refresh = useCallback(() => setVersion((v) => v + 1), []);

  useEffect(() => {
    if (!publicKey) {
      setTokens([]);
      return;
    }

    let cancelled = false;

    (async () => {
      setLoading(true);
      try {
        const owner = publicKey;
        const [lamports, classic, token2022] = await Promise.all([
          connection.getBalance(owner),
          connection
            .getParsedTokenAccountsByOwner(owner, { programId: TOKEN_PROGRAM_ID })
            .catch(() => ({ value: [] })),
          connection
            .getParsedTokenAccountsByOwner(owner, {
              programId: TOKEN_2022_PROGRAM_ID,
            })
            .catch(() => ({ value: [] })),
        ]);

        const byMint = new Map<string, ParsedToken>();
        collectTokenAccounts(classic, byMint);
        collectTokenAccounts(token2022, byMint);
        if (lamports > 0) {
          byMint.set(SOL_MINT, {
            mint: SOL_MINT,
            amount: BigInt(lamports),
            decimals: 9,
          });
        }

        const list = [...byMint.values()];
        const meta: Record<string, TokenMeta> = {};

        if (list.length) {
          const priority = (mint: string) =>
            mint === USDC_MINT ? 0 : mint === SOL_MINT ? 1 : 2;
          const mintsForMeta = [...list]
            .sort((a, b) => priority(a.mint) - priority(b.mint))
            .slice(0, 20)
            .map((token) => token.mint);
          try {
            const response = await fetch("/api/tokens", {
              method: "POST",
              headers: { "content-type": "application/json" },
              body: JSON.stringify({ mints: mintsForMeta }),
            });
            if (response.ok) {
              const data = await response.json();
              for (const token of data.tokens ?? []) {
                meta[token.mint] = token;
              }
            }
          } catch {
            // Metadata and prices are optional.
          }
        }

        if (cancelled) return;

        const valued = list.map((token) => ({
          ...token,
          symbol: meta[token.mint]?.symbol ?? token.mint.slice(0, 4),
          name: meta[token.mint]?.name ?? null,
          priceUsd: meta[token.mint]?.priceUsd ?? null,
        }));

        valued.sort((a, b) => {
          if (a.mint === USDC_MINT) return -1;
          if (b.mint === USDC_MINT) return 1;
          if (a.mint === SOL_MINT) return -1;
          if (b.mint === SOL_MINT) return 1;
          const aValue = (a.priceUsd ?? 0) * (Number(a.amount) / 10 ** a.decimals);
          const bValue = (b.priceUsd ?? 0) * (Number(b.amount) / 10 ** b.decimals);
          return bValue - aValue;
        });

        setTokens(valued);
      } catch {
        if (!cancelled) setTokens([]);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [publicKey, connection, version]);

  return { tokens, loading, refresh };
}
