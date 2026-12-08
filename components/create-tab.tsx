"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useWallet } from "@solana/wallet-adapter-react";
import { useWalletModal } from "@solana/wallet-adapter-react-ui";
import { Keypair } from "@solana/web3.js";
import { ArrowRight, ArrowUpRight, Check, Copy, Plus, X } from "lucide-react";
import {
  encodeTab,
  FIATS,
  type Fiat,
  type TabPayload,
} from "@/lib/tab";
import {
  centsToNumber,
  currencySymbol,
  formatFiat,
  parseMoneyToCents,
  shortAddress,
} from "@/lib/money";
import { Badge, Button, Card, Label, Select, Spinner } from "./ui";
import { WalletButton } from "./wallet-button";

type Person = { id: number; name: string };

export function CreateTab() {
  const { publicKey } = useWallet();
  const { setVisible } = useWalletModal();

  const [total, setTotal] = useState("");
  const [currency, setCurrency] = useState<Fiat>("USD");
  const [people, setPeople] = useState<Person[]>([
    { id: 1, name: "" },
    { id: 2, name: "" },
  ]);
  const [nextId, setNextId] = useState(3);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);
  const [created, setCreated] = useState<{
    url: string;
    hostUrl: string;
    totalCents: bigint;
    count: number;
  } | null>(null);

  const totalCents = useMemo(() => parseMoneyToCents(total), [total]);

  const shares = useMemo(() => {
    if (totalCents === null || people.length === 0) return [];
    const count = BigInt(people.length);
    const base = totalCents / count;
    const remainder = totalCents % count;
    return people.map((_, index) =>
      base + (BigInt(index) < remainder ? 1n : 0n),
    );
  }, [totalCents, people.length]);

  const names = people.map((person) => person.name.trim());
  const valid =
    totalCents !== null &&
    names.every((name) => name.length > 0 && name.length <= 24);

  function updateName(id: number, name: string) {
    setPeople((current) =>
      current.map((person) => (person.id === id ? { ...person, name } : person)),
    );
  }

  function addPerson() {
    if (people.length >= 12) return;
    setPeople((current) => [...current, { id: nextId, name: "" }]);
    setNextId((id) => id + 1);
  }

  function removePerson(id: number) {
    setPeople((current) =>
      current.length > 1 ? current.filter((person) => person.id !== id) : current,
    );
  }

  async function createTab() {
    // Always let the first click open the wallet modal, even before the form is
    // filled; otherwise the primary button appears to do nothing.
    if (!publicKey) {
      setVisible(true);
      return;
    }
    if (!valid || totalCents === null) return;

    setBusy(true);
    setNote(null);

    try {
      const host = publicKey.toBase58();
      let baseline: string | undefined;

      try {
        const response = await fetch("/api/status", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ host }),
        });
        const data = await response.json();
        if (response.ok && typeof data.baseline === "string") {
          baseline = data.baseline;
        } else {
          setNote(
            "Couldn't read your USDC balance, so this tab will track per-person payments only.",
          );
        }
      } catch {
        setNote(
          "Couldn't read your USDC balance, so this tab will track per-person payments only.",
        );
      }

      // The ref is a one-time public key. Its private key is never stored.
      const ref = Keypair.generate().publicKey.toBase58();

      const payload: TabPayload = {
        v: 1,
        currency,
        total: centsToNumber(totalCents),
        tip: 0,
        host,
        hostMint: "USDC",
        ref,
        participants: people.map((person, index) => ({
          n: names[index],
          share: centsToNumber(shares[index]),
        })),
        createdAt: Math.floor(Date.now() / 1000),
        ...(baseline !== undefined ? { base: baseline } : {}),
      };

      const encoded = encodeTab(payload);
      const origin = window.location.origin;
      setCreated({
        url: `${origin}/t/${encoded}`,
        hostUrl: `${origin}/t/${encoded}/host`,
        totalCents,
        count: people.length,
      });
    } catch {
      setNote("Couldn't create the tab. Try again.");
    } finally {
      setBusy(false);
    }
  }

  async function copy(text: string) {
    try {
      await navigator.clipboard.writeText(text);
      setCopied(true);
      setTimeout(() => setCopied(false), 1600);
    } catch {
      setNote("Copy failed. Select the link manually.");
    }
  }

  return (
    <AnimatePresence mode="wait" initial={false}>
      {created ? (
        <motion.div
          key="share"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18 }}
        >
          <Card className="overflow-hidden" id="share">
            <div className="flex items-center gap-2 border-b border-line bg-positive-bg px-5 py-3 text-[13px] font-medium text-positive">
              <span className="grid h-5 w-5 place-items-center rounded-full bg-positive text-white">
                <Check size={12} strokeWidth={3} />
              </span>
              Tab created
              <span className="ml-auto font-mono text-[11px] text-positive/70">
                {created.count} people · {formatFiat(created.totalCents, currency)}
              </span>
            </div>

            <div className="p-5 sm:p-6">
              <div className="mx-auto w-40 rounded-card border border-line bg-paper p-2">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={`/api/qr?data=${encodeURIComponent(created.url)}`}
                  alt="QR code for this tab link"
                  className="h-auto w-full"
                />
              </div>

              <p className="mt-4 text-center text-[13px] text-muted">
                Anyone with this link can pay you.
              </p>

              <div className="mt-3 flex items-center gap-2 rounded-control border border-line bg-surface px-3 py-2">
                <span className="min-w-0 flex-1 truncate font-mono text-[11px] text-ink">
                  {created.url}
                </span>
                <button
                  type="button"
                  onClick={() => copy(created.url)}
                  aria-label="Copy tab link"
                  className="rounded-full p-1.5 text-muted transition-colors hover:bg-paper hover:text-ink"
                >
                  {copied ? <Check size={14} /> : <Copy size={14} />}
                </button>
              </div>

              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                <Button onClick={() => copy(created.url)}>
                  {copied ? (
                    <>
                      <Check size={15} /> Copied
                    </>
                  ) : (
                    <>
                      <Copy size={15} /> Copy link
                    </>
                  )}
                </Button>
                <a
                  href={created.hostUrl}
                  className="inline-flex h-11 items-center justify-center gap-2 rounded-control border border-line bg-paper px-5 text-sm font-medium text-ink transition-colors hover:bg-surface"
                >
                  Organizer view <ArrowUpRight size={15} />
                </a>
              </div>

              <button
                type="button"
                onClick={() => {
                  setCreated(null);
                  setCopied(false);
                }}
                className="mt-4 w-full text-center text-[12px] text-muted underline decoration-line-strong underline-offset-4 transition-colors hover:text-ink"
              >
                Create another tab
              </button>
            </div>
          </Card>
        </motion.div>
      ) : (
        <motion.div
          key="form"
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -6 }}
          transition={{ duration: 0.18 }}
        >
          <Card className="p-5">
            <div className="flex items-start justify-between gap-4">
              <div>
                <Eyebrow>New tab</Eyebrow>
                <h2 className="mt-1.5 text-[22px] font-semibold leading-none tracking-[-0.03em]">
                  Split a bill
                </h2>
              </div>
              <Badge variant="accent">Settle in USDC</Badge>
            </div>

            <form
              className="mt-6 space-y-5"
              onSubmit={(event) => {
                event.preventDefault();
                void createTab();
              }}
            >
              <div>
                <div className="flex items-center justify-between">
                  <Label htmlFor="tab-total">Total to split</Label>
                  <Select
                    aria-label="Currency"
                    value={currency}
                    onChange={(event) => setCurrency(event.target.value as Fiat)}
                    className="w-[92px]"
                  >
                    {FIATS.map((fiat) => (
                      <option key={fiat} value={fiat}>
                        {fiat}
                      </option>
                    ))}
                  </Select>
                </div>
                <div className="mt-1.5 flex items-baseline gap-1 border-b border-line pb-2 focus-within:border-ink">
                  <span className="text-[22px] font-medium text-muted">
                    {currencySymbol(currency)}
                  </span>
                  <input
                    id="tab-total"
                    inputMode="decimal"
                    autoComplete="off"
                    placeholder="0.00"
                    value={total}
                    onChange={(event) => setTotal(event.target.value)}
                    className="h-12 w-full min-w-0 bg-transparent px-0 text-[38px] font-semibold tracking-[-0.03em] tabular text-ink outline-none placeholder:text-line-strong"
                  />
                </div>
              </div>

              <div>
                <div className="flex items-baseline justify-between">
                  <Label>Who&apos;s splitting</Label>
                  <span className="text-[11px] text-muted">
                    {people.length} {people.length === 1 ? "person" : "people"}
                  </span>
                </div>

                <div className="mt-2 space-y-2">
                  {people.map((person, index) => (
                    <div
                      key={person.id}
                      className="flex h-11 items-center gap-2 rounded-control border border-line bg-paper pl-3 pr-1.5 transition-colors focus-within:border-ink"
                    >
                      <span className="w-5 shrink-0 font-mono text-[10px] tabular text-muted">
                        {String(index + 1).padStart(2, "0")}
                      </span>
                      <input
                        value={person.name}
                        onChange={(event) =>
                          updateName(person.id, event.target.value)
                        }
                        placeholder={`Friend ${index + 1}`}
                        maxLength={24}
                        aria-label={`Person ${index + 1} name`}
                        className="h-full min-w-0 flex-1 bg-transparent text-[14px] outline-none placeholder:text-muted/45"
                      />
                      <span className="w-[72px] shrink-0 text-right font-mono text-[12px] tabular text-muted">
                        {shares[index] !== undefined
                          ? formatFiat(shares[index], currency)
                          : "—"}
                      </span>
                      <button
                        type="button"
                        aria-label={`Remove person ${index + 1}`}
                        onClick={() => removePerson(person.id)}
                        disabled={people.length === 1}
                        className="rounded-full p-1.5 text-muted transition-colors hover:bg-surface hover:text-ink disabled:opacity-30"
                      >
                        <X size={14} />
                      </button>
                    </div>
                  ))}
                </div>

                <button
                  type="button"
                  onClick={addPerson}
                  disabled={people.length >= 12}
                  className="mt-2 inline-flex items-center gap-1.5 rounded-control px-2 py-1.5 text-[13px] font-medium text-accent transition-colors hover:bg-accent-bg disabled:opacity-40"
                >
                  <Plus size={14} /> Add person
                </button>
              </div>

              {publicKey ? (
                <div className="flex items-center justify-between gap-3 rounded-control bg-surface px-3 py-2">
                  <span className="text-[12px] text-muted">Receiving wallet</span>
                  <WalletButton size="sm" />
                </div>
              ) : (
                <p className="text-[12px] leading-relaxed text-muted">
                  Connect a wallet to receive USDC. No account or sign-in.
                </p>
              )}

              <Button
                type="submit"
                size="lg"
                className="w-full"
                disabled={busy || (publicKey ? !valid : false)}
              >
                {busy ? (
                  <>
                    <Spinner /> Creating…
                  </>
                ) : publicKey ? (
                  <>
                    Create tab <ArrowRight size={16} />
                  </>
                ) : (
                  <>
                    Connect wallet to create <ArrowRight size={16} />
                  </>
                )}
              </Button>

              {publicKey && (
                <p className="text-center text-[11px] text-muted">
                  Receiving at {shortAddress(publicKey.toBase58())} · settles on
                  Solana
                </p>
              )}

              {note && (
                <p className="rounded-control bg-warning-bg px-3 py-2 text-[11px] leading-relaxed text-warning">
                  {note}
                </p>
              )}
            </form>
          </Card>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function Eyebrow({ children }: { children: React.ReactNode }) {
  return <p className="text-[13px] font-medium text-accent">{children}</p>;
}
