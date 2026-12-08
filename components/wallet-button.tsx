"use client";

import { useState } from "react";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { Check, Copy, LogOut, Wallet } from "lucide-react";
import { cn } from "@/lib/cn";
import { shortAddress } from "@/lib/money";
import { Button, type ButtonProps } from "./ui";

export function WalletButton({
  className,
  size = "md",
  label = "Connect wallet",
}: {
  className?: string;
  size?: ButtonProps["size"];
  label?: string;
}) {
  const { publicKey, disconnect, connecting } = useWallet();
  const { setVisible } = useWalletModal();
  const [copied, setCopied] = useState(false);

  if (!publicKey) {
    return (
      <Button
        size={size}
        className={className}
        onClick={() => setVisible(true)}
        disabled={connecting}
      >
        <Wallet size={16} />
        {connecting ? "Connecting…" : label}
      </Button>
    );
  }

  return (
    <div
      className={cn(
        "inline-flex h-9 items-center gap-0.5 rounded-control border border-line bg-paper pl-2.5 pr-1",
        className,
      )}
    >
      <span className="font-mono text-[11px] text-ink">
        {shortAddress(publicKey.toBase58())}
      </span>
      <button
        type="button"
        aria-label="Copy wallet address"
        className="rounded-[6px] p-1.5 text-muted transition-colors hover:bg-surface hover:text-ink"
        onClick={async () => {
          try {
            await navigator.clipboard.writeText(publicKey.toBase58());
            setCopied(true);
            setTimeout(() => setCopied(false), 1500);
          } catch {
            // Clipboard can be unavailable; the address is still visible.
          }
        }}
      >
        {copied ? <Check size={13} /> : <Copy size={13} />}
      </button>
      <button
        type="button"
        aria-label="Disconnect wallet"
        className="rounded-[6px] p-1.5 text-muted transition-colors hover:bg-surface hover:text-ink"
        onClick={() => disconnect()}
      >
        <LogOut size={13} />
      </button>
    </div>
  );
}
