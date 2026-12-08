import { Keypair, PublicKey, SystemProgram, Transaction } from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { assertRelayAllowed, inspectSignedTransaction } from "../lib/solana";
import { encodeTab, decodeTab, USDC_MINT, type TabPayload } from "../lib/tab";
import {
  fiatToUsdcMicro,
  fiatToTokenUnits,
  tokenUnitsToFiatCents,
  usdcMicroToFiatCents,
  parseMoneyToCents,
  formatUsdcFixed,
} from "../lib/money";

let failures = 0;
function check(name: string, condition: boolean, detail = "") {
  if (condition) {
    console.log(`PASS  ${name}`);
  } else {
    failures += 1;
    console.log(`FAIL  ${name}${detail ? ` — ${detail}` : ""}`);
  }
}

// ── Money math ─────────────────────────────────────────────────────
check("$18.80 → 18.80 USDC", fiatToUsdcMicro(1880n, 1) === 18_800_000n);
check("$18.80 → 1,880 cents", parseMoneyToCents("18.80") === 1880n);
check("comma decimals parse", parseMoneyToCents("56,4") === 5640n);
check("reject negative", parseMoneyToCents("-1") === null);
check("reject 3 decimals", parseMoneyToCents("1.234") === null);
check("USDC micro → cents", usdcMicroToFiatCents(18_800_000n, 1) === 1880n);
check("EUR USDC price", usdcMicroToFiatCents(10_000_000n, 0.92) === 920n);

const solUnits = fiatToTokenUnits(1880n, 150, 9);
const backCents = tokenUnitsToFiatCents(solUnits, 150, 9);
check("SOL round trip ≈ cents", backCents >= 1879n && backCents <= 1881n, String(backCents));
check("fixed USDC formatting", formatUsdcFixed(18_800_000n) === "18.80");
check("fixed USDC zero", formatUsdcFixed(0n) === "0.00");

// ── Tab payload validation ─────────────────────────────────────────
const host = Keypair.generate().publicKey.toBase58();
const ref = Keypair.generate().publicKey.toBase58();

const base: TabPayload = {
  v: 1,
  currency: "USD",
  total: 56.4,
  tip: 0,
  host,
  hostMint: "USDC",
  ref,
  participants: [
    { n: "Maria", share: 18.8 },
    { n: "Diego", share: 18.8 },
    { n: "Ama", share: 18.8 },
  ],
  createdAt: 1_796_666_510,
};

const roundTripped = decodeTab(encodeTab(base));
check("encode/decode round trip", roundTripped.total === 56.4 && roundTripped.participants.length === 3);

function expectReject(name: string, tab: unknown) {
  let rejected = false;
  try {
    decodeTab(
      Buffer.from(JSON.stringify(tab), "utf8")
        .toString("base64")
        .replace(/\+/g, "-")
        .replace(/\//g, "_")
        .replace(/=+$/, ""),
    );
  } catch {
    rejected = true;
  }
  check(name, rejected);
}

expectReject("reject shares above total", {
  ...base,
  participants: [
    { n: "Maria", share: 40 },
    { n: "Diego", share: 40 },
  ],
});
expectReject("reject 13 participants", {
  ...base,
  participants: Array.from({ length: 13 }, (_, i) => ({ n: `P${i}`, share: 1 })),
});
expectReject("reject tip over cap", { ...base, tip: 1e12 });
expectReject("reject unknown hostMint", { ...base, hostMint: "SOL" });
expectReject("reject absurd base", { ...base, base: "9".repeat(400) });
expectReject("reject bad host key", { ...base, host: "not-a-key" });
check("accept shares below total", (() => {
  try {
    decodeTab(encodeTab({ ...base, participants: [{ n: "Solo", share: 40 }] }));
    return true;
  } catch {
    return false;
  }
})());

// ── Relay inspection ───────────────────────────────────────────────
const mint = new PublicKey(USDC_MINT);
const payer = Keypair.generate();
const hostKey = Keypair.generate().publicKey;
const hostAta = getAssociatedTokenAddressSync(mint, hostKey);
const payerAta = getAssociatedTokenAddressSync(mint, payer.publicKey);
const reference = Keypair.generate().publicKey;

function buildDirect(destination: PublicKey, amount: bigint) {
  const transfer = createTransferCheckedInstruction(
    payerAta,
    mint,
    destination,
    payer.publicKey,
    amount,
    6,
  );
  transfer.keys.push({ pubkey: reference, isSigner: false, isWritable: false });
  const tx = new Transaction({
    feePayer: payer.publicKey,
    recentBlockhash: PublicKey.default.toBase58(),
  }).add(
    createAssociatedTokenAccountIdempotentInstruction(
      payer.publicKey,
      hostAta,
      hostKey,
      mint,
    ),
    transfer,
  );
  tx.sign(payer);
  return tx.serialize().toString("base64");
}

const direct = inspectSignedTransaction(buildDirect(hostAta, 18_800_000n));
check("inspect: fee payer", direct.feePayer === payer.publicKey.toBase58());
check("inspect: legacy", direct.legacy === true);
check("inspect: destination present", direct.accountKeys.includes(hostAta.toBase58()));
check(
  "inspect: transfer parsed",
  direct.transfers.some((t) => t.destination === hostAta.toBase58() && t.amount === 18_800_000n),
);

let allowed = true;
try {
  assertRelayAllowed(direct, { payer: payer.publicKey.toBase58(), hostAta: hostAta.toBase58() });
} catch {
  allowed = false;
}
check("relay: accepts valid payment", allowed);

let wrongPayerRejected = false;
try {
  assertRelayAllowed(direct, { payer: Keypair.generate().publicKey.toBase58(), hostAta: hostAta.toBase58() });
} catch {
  wrongPayerRejected = true;
}
check("relay: rejects different payer", wrongPayerRejected);

let wrongDestRejected = false;
try {
  const other = getAssociatedTokenAddressSync(mint, Keypair.generate().publicKey);
  assertRelayAllowed(inspectSignedTransaction(buildDirect(other, 1n)), {
    payer: payer.publicKey.toBase58(),
    hostAta: hostAta.toBase58(),
  });
} catch {
  wrongDestRejected = true;
}
check("relay: rejects unrelated destination", wrongDestRejected);

let garbageRejected = false;
try {
  inspectSignedTransaction(Buffer.from("garbage").toString("base64"));
} catch {
  garbageRejected = true;
}
check("relay: rejects unreadable tx", garbageRejected);

// A plain SOL transfer pays no USDC destination and must be refused.
const solOnly = new Transaction({
  feePayer: payer.publicKey,
  recentBlockhash: PublicKey.default.toBase58(),
}).add(
  SystemProgram.transfer({
    fromPubkey: payer.publicKey,
    toPubkey: Keypair.generate().publicKey,
    lamports: 1000,
  }),
);
solOnly.sign(payer);
let solRejected = false;
try {
  assertRelayAllowed(
    inspectSignedTransaction(solOnly.serialize().toString("base64")),
    { payer: payer.publicKey.toBase58(), hostAta: hostAta.toBase58() },
  );
} catch {
  solRejected = true;
}
check("relay: rejects non-tab transaction", solRejected);

console.log(failures === 0 ? "\nALL CHECKS PASSED" : `\n${failures} CHECK(S) FAILED`);
process.exit(failures === 0 ? 0 : 1);
