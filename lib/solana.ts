import { Buffer } from "buffer";
import bs58 from "bs58";
import {
  Connection,
  PublicKey,
  Transaction,
  TransactionInstruction,
  VersionedTransaction,
} from "@solana/web3.js";
import {
  createAssociatedTokenAccountIdempotentInstruction,
  createTransferCheckedInstruction,
  getAssociatedTokenAddressSync,
} from "@solana/spl-token";
import { AppError } from "./errors";
import { formatUsdc } from "./money";
import { KNOWN_TOKENS, USDC_DECIMALS, USDC_MINT, shortMint } from "./tab";
import { deserializeTransaction } from "./tx";

const MEMO_PROGRAM_ID = new PublicKey(
  "MemoSq4gqABAXKb96qnH8TysNcWxMyWCqXgDLGmfcHr",
);
const METADATA_PROGRAM_ID = new PublicKey(
  "metaqbxxUerdq28cj1RbAWkYQm3ybzjb6a8bt518x1s",
);

export function getRpcUrl(): string {
  return (
    process.env.HELIUS_RPC_URL ||
    process.env.NEXT_PUBLIC_SOLANA_RPC_URL ||
    "https://api.mainnet-beta.solana.com"
  );
}

declare global {
  // eslint-disable-next-line no-var
  var __tabConnection: Connection | undefined;
}

export function getConnection(): Connection {
  if (!globalThis.__tabConnection) {
    globalThis.__tabConnection = new Connection(getRpcUrl(), "confirmed");
  }
  return globalThis.__tabConnection;
}

export function getUsdcAta(owner: string): PublicKey {
  let key: PublicKey;
  try {
    key = new PublicKey(owner);
  } catch {
    throw new AppError("That wallet address is not valid.", { code: "bad_address" });
  }
  try {
    return getAssociatedTokenAddressSync(new PublicKey(USDC_MINT), key);
  } catch {
    throw new AppError(
      "That wallet can't hold USDC. Ask the organizer for a new link.",
      { code: "bad_owner" },
    );
  }
}

export async function getUsdcBalanceMicro(owner: string): Promise<bigint> {
  const connection = getConnection();
  const ata = getUsdcAta(owner);
  const info = await connection.getAccountInfo(ata);
  if (!info) return 0n;
  const balance = await connection.getTokenAccountBalance(ata);
  return BigInt(balance.value.amount);
}

export async function hasUsdcAta(owner: string): Promise<boolean> {
  const info = await getConnection().getAccountInfo(getUsdcAta(owner));
  return info !== null;
}

export type TokenDisplay = {
  mint: string;
  symbol: string;
  name: string | null;
  decimals: number | null;
};

export async function getMintDecimalsBatch(
  mints: PublicKey[],
): Promise<Map<string, number>> {
  const result = new Map<string, number>();
  if (!mints.length) return result;
  const infos = await getConnection().getMultipleAccountsInfo(mints.slice(0, 100));
  infos.forEach((info, index) => {
    // SPL mint layout: decimals is byte 44.
    if (info?.data && info.data.length > 44) {
      result.set(mints[index].toBase58(), info.data[44]);
    }
  });
  return result;
}

function metadataPda(mint: PublicKey): PublicKey {
  return PublicKey.findProgramAddressSync(
    [
      Buffer.from("metadata"),
      METADATA_PROGRAM_ID.toBuffer(),
      mint.toBuffer(),
    ],
    METADATA_PROGRAM_ID,
  )[0];
}

function readBorshString(
  data: Buffer,
  offset: number,
): { value: string; offset: number } {
  if (offset + 4 > data.length) return { value: "", offset: data.length };
  const length = data.readUInt32LE(offset);
  const start = offset + 4;
  const end = Math.min(data.length, start + length);
  return {
    value: data.subarray(start, end).toString("utf8").replace(/\0/g, "").trim(),
    offset: end,
  };
}

function parseMetadata(data: Buffer): { name: string; symbol: string } {
  let offset = 1 + 32 + 32; // key + update authority + mint
  const name = readBorshString(data, offset);
  offset = name.offset;
  const symbol = readBorshString(data, offset);
  return { name: name.value, symbol: symbol.value };
}

export async function getTokenMetadataBatch(
  mints: PublicKey[],
): Promise<Map<string, { name: string; symbol: string }>> {
  const result = new Map<string, { name: string; symbol: string }>();
  if (!mints.length) return result;
  const infos = await getConnection().getMultipleAccountsInfo(
    mints.slice(0, 100).map(metadataPda),
  );
  infos.forEach((info, index) => {
    if (!info?.data) return;
    const metadata = parseMetadata(Buffer.from(info.data));
    if (metadata.symbol || metadata.name) {
      result.set(mints[index].toBase58(), metadata);
    }
  });
  return result;
}

/** Symbol/name/decimals for a batch of mints. RPC failures degrade to short addresses. */
export async function getTokenDisplays(mints: string[]): Promise<TokenDisplay[]> {
  const unique = [...new Set(mints)];
  const unknown = unique.filter((mint) => !KNOWN_TOKENS[mint]);
  const metadata = new Map<string, { name: string; symbol: string }>();
  const decimals = new Map<string, number>();

  if (unknown.length) {
    const keys = unknown.map((mint) => new PublicKey(mint));
    const [metaResult, decimalsResult] = await Promise.allSettled([
      getTokenMetadataBatch(keys),
      getMintDecimalsBatch(keys),
    ]);
    if (metaResult.status === "fulfilled") {
      for (const [mint, value] of metaResult.value) metadata.set(mint, value);
    }
    if (decimalsResult.status === "fulfilled") {
      for (const [mint, value] of decimalsResult.value) {
        decimals.set(mint, value);
      }
    }
  }

  return unique.map((mint) => {
    const known = KNOWN_TOKENS[mint];
    return {
      mint,
      symbol: known?.symbol ?? metadata.get(mint)?.symbol ?? shortMint(mint),
      name: known?.name ?? metadata.get(mint)?.name ?? null,
      decimals: known?.decimals ?? decimals.get(mint) ?? null,
    };
  });
}

export async function buildUsdcTransfer(params: {
  payer: string;
  host: string;
  amountMicro: bigint;
  reference: string;
  memo?: string;
}): Promise<{ transaction: string; hostAta: string }> {
  const connection = getConnection();

  let payerKey: PublicKey;
  let hostKey: PublicKey;
  let referenceKey: PublicKey;
  try {
    payerKey = new PublicKey(params.payer);
    hostKey = new PublicKey(params.host);
    referenceKey = new PublicKey(params.reference);
  } catch {
    throw new AppError("That wallet address is not valid.", { code: "bad_address" });
  }

  if (params.amountMicro <= 0n) {
    throw new AppError("The amount must be more than zero.", { code: "bad_amount" });
  }

  const mint = new PublicKey(USDC_MINT);
  let payerAta: PublicKey;
  let hostAta: PublicKey;
  try {
    payerAta = getAssociatedTokenAddressSync(mint, payerKey);
    hostAta = getAssociatedTokenAddressSync(mint, hostKey);
  } catch {
    throw new AppError(
      "That wallet can't hold USDC. Ask the organizer for a new link.",
      { code: "bad_owner" },
    );
  }

  const balance = await getUsdcBalanceMicro(payerKey.toBase58());
  if (balance < params.amountMicro) {
    throw new AppError(
      `You don't have enough USDC. Your balance is ${formatUsdc(balance)} USDC.`,
      { code: "insufficient_usdc" },
    );
  }

  const instructions: TransactionInstruction[] = [];
  const hostAtaInfo = await connection.getAccountInfo(hostAta);
  if (!hostAtaInfo) {
    instructions.push(
      createAssociatedTokenAccountIdempotentInstruction(
        payerKey,
        hostAta,
        hostKey,
        mint,
      ),
    );
  }

  const transfer = createTransferCheckedInstruction(
    payerAta,
    mint,
    hostAta,
    payerKey,
    params.amountMicro,
    USDC_DECIMALS,
  );
  // Solana Pay reference trick: a read-only key the recipient can watch.
  transfer.keys.push({
    pubkey: referenceKey,
    isSigner: false,
    isWritable: false,
  });
  instructions.push(transfer);

  if (params.memo) {
    instructions.push(
      new TransactionInstruction({
        programId: MEMO_PROGRAM_ID,
        keys: [],
        data: Buffer.from(params.memo.slice(0, 200), "utf8"),
      }),
    );
  }

  const { blockhash } = await connection.getLatestBlockhash("confirmed");
  const transaction = new Transaction({
    feePayer: payerKey,
    recentBlockhash: blockhash,
  }).add(...instructions);

  return {
    transaction: transaction
      .serialize({ requireAllSignatures: false, verifySignatures: false })
      .toString("base64"),
    hostAta: hostAta.toBase58(),
  };
}

const TOKEN_PROGRAM_IDS = new Set([
  "TokenkegQfeZyiNwAJbNbGKPFXCWuBvf9Ss623VQ5DA", // SPL Token
  "TokenzQdBNbLqP5VEhdkAS6EPFLC1PHnBqCXEpPxuEb", // Token-2022
]);

function readU64(data: Uint8Array, offset: number): bigint {
  let value = 0n;
  for (let index = 7; index >= 0; index -= 1) {
    value = (value << 8n) | BigInt(data[offset + index] ?? 0);
  }
  return value;
}

export type InspectedTransaction = {
  feePayer: string | null;
  legacy: boolean;
  accountKeys: string[];
  /** Token transfers found in top-level instructions. */
  transfers: { destination: string; amount: bigint; mint: string | null }[];
};

/**
 * Decode a signed transaction to check what it does before we relay it.
 * Never used to mutate; the caller's signature stays intact.
 */
export function inspectSignedTransaction(
  signedBase64: string,
): InspectedTransaction {
  let transaction: Transaction | VersionedTransaction;
  try {
    transaction = deserializeTransaction(signedBase64);
  } catch {
    throw new AppError("That transaction could not be read.", { code: "bad_tx" });
  }

  let feePayer: string | null = null;
  let accountKeys: string[] = [];
  let instructions: { programId: string | null; keys: (string | null)[]; data: Uint8Array }[] =
    [];

  if (transaction instanceof VersionedTransaction) {
    const message = transaction.message;
    accountKeys = message.staticAccountKeys.map((key) => key.toBase58());
    feePayer = accountKeys[0] ?? null;
    instructions = message.compiledInstructions.map((instruction) => ({
      programId:
        message.staticAccountKeys[instruction.programIdIndex]?.toBase58() ?? null,
      keys: instruction.accountKeyIndexes.map(
        (index) => message.staticAccountKeys[index]?.toBase58() ?? null,
      ),
      data: instruction.data,
    }));
  } else {
    feePayer = transaction.feePayer?.toBase58() ?? null;
    const message = transaction.compileMessage();
    accountKeys = message.accountKeys.map((key) => key.toBase58());
    instructions = transaction.instructions.map((instruction) => ({
      programId: instruction.programId.toBase58(),
      keys: instruction.keys.map((meta) => meta.pubkey.toBase58()),
      data: new Uint8Array(instruction.data),
    }));
  }

  const transfers: InspectedTransaction["transfers"] = [];
  for (const instruction of instructions) {
    if (!instruction.programId || !TOKEN_PROGRAM_IDS.has(instruction.programId)) {
      continue;
    }
    const tag = instruction.data[0];
    // Transfer: [3, amount u64, ...] keys [source, destination, authority]
    if (tag === 3 && instruction.data.length >= 9) {
      const destination = instruction.keys[1];
      if (destination) {
        transfers.push({
          destination,
          amount: readU64(instruction.data, 1),
          mint: null,
        });
      }
    }
    // TransferChecked: [12, amount u64, decimals u8] keys [source, mint, dest, authority]
    if (tag === 12 && instruction.data.length >= 10) {
      const destination = instruction.keys[2];
      if (destination) {
        transfers.push({
          destination,
          amount: readU64(instruction.data, 1),
          mint: instruction.keys[1] ?? null,
        });
      }
    }
  }

  return {
    feePayer,
    legacy: !(transaction instanceof VersionedTransaction),
    accountKeys,
    transfers,
  };
}

/**
 * Refuse to relay transactions that aren't signed by the claimed payer and
 * don't touch this tab's USDC destination. Without this, /api/pay would be a
 * free transaction broadcast proxy.
 */
export function assertRelayAllowed(
  inspected: InspectedTransaction,
  params: { payer: string; hostAta: string },
): void {
  if (!inspected.feePayer || inspected.feePayer !== params.payer) {
    throw new AppError(
      "That transaction was signed by a different wallet.",
      { status: 403, code: "wrong_signer" },
    );
  }

  // A legacy transaction cannot use address lookup tables, so every account
  // it touches is visible here. A direct USDC transfer and a Jupiter v1 swap
  // both name the host's USDC account explicitly.
  if (inspected.legacy && !inspected.accountKeys.includes(params.hostAta)) {
    throw new AppError("That transaction doesn't pay this tab.", {
      status: 400,
      code: "wrong_destination",
    });
  }

  if (
    inspected.transfers.length > 0 &&
    !inspected.transfers.some((transfer) => transfer.destination === params.hostAta)
  ) {
    throw new AppError("That transaction doesn't pay this tab.", {
      status: 400,
      code: "wrong_destination",
    });
  }
}

const CONFIRM_ATTEMPTS = 6;

/** Bounded confirmation poll. Returns false rather than hanging a serverless request. */
export async function waitForConfirmation(
  signature: string,
): Promise<boolean> {
  const connection = getConnection();
  for (let attempt = 0; attempt < CONFIRM_ATTEMPTS; attempt += 1) {
    let statuses;
    try {
      statuses = await connection.getSignatureStatuses([signature]);
    } catch {
      statuses = null;
    }
    const status = statuses?.value[0];
    if (status?.err) {
      throw new AppError("The payment failed on-chain. Nothing was received.", {
        code: "tx_failed",
      });
    }
    if (
      status?.confirmationStatus === "confirmed" ||
      status?.confirmationStatus === "finalized"
    ) {
      return true;
    }
    await new Promise((resolve) => setTimeout(resolve, 1500));
  }
  return false;
}

/** Broadcast a signed transaction. Confirmation is a separate step. */
export async function sendSignedTransaction(
  signedBase64: string,
): Promise<string> {
  let raw: Buffer;
  try {
    raw = Buffer.from(signedBase64, "base64");
  } catch {
    throw new AppError("That transaction could not be read.", { code: "bad_tx" });
  }
  if (raw.length < 100 || raw.length > 5000) {
    throw new AppError("That transaction could not be read.", { code: "bad_tx" });
  }

  const connection = getConnection();
  try {
    return await connection.sendRawTransaction(raw, {
      skipPreflight: false,
      maxRetries: 3,
    });
  } catch (error) {
    const message = error instanceof Error ? error.message.toLowerCase() : "";
    // A retry after a slow confirmation can hit this; the first send won.
    if (message.includes("already been processed") || message.includes("alreadyprocessed")) {
      try {
        const decoded = deserializeTransaction(signedBase64);
        const first =
          decoded instanceof VersionedTransaction
            ? decoded.signatures[0]
            : decoded.signatures[0]?.signature;
        const signature = first
          ? typeof first === "string"
            ? first
            : bs58.encode(first)
          : "";
        if (signature) return signature;
        throw new Error("no signature");
      } catch {
        throw new AppError("This payment was already sent. Check your wallet.", {
          code: "already_sent",
        });
      }
    }
    if (message.includes("insufficient funds") || message.includes("insufficient lamports")) {
      throw new AppError(
        "Not enough SOL for the network fee. Add a little SOL and try again.",
        { code: "insufficient_fee" },
      );
    }
    if (message.includes("custom program error: 0x1") || message.includes("insufficient token")) {
      throw new AppError("Not enough USDC for this payment.", {
        code: "insufficient_usdc",
      });
    }
    if (message.includes("blockhash")) {
      throw new AppError("This payment expired. Try again.", { code: "expired" });
    }
    if (message.includes("user rejected")) {
      throw new AppError("You cancelled in your wallet. Nothing was sent.", {
        code: "user_rejected",
      });
    }
    throw new AppError(
      "Solana didn't accept this payment. Check your wallet before retrying.",
      { code: "send_failed" },
    );
  }
}

export type ReferenceSignature = {
  signature: string;
  err: unknown;
  blockTime: number | null;
};

export async function getReferenceSignatures(
  reference: string,
  limit = 3,
): Promise<ReferenceSignature[]> {
  const rows = await getConnection().getSignaturesForAddress(
    new PublicKey(reference),
    { limit },
  );
  return rows.map((row) => ({
    signature: row.signature,
    err: row.err,
    blockTime: row.blockTime ?? null,
  }));
}

const paymentVerificationCache = new Map<string, boolean | null>();

/**
 * A reference key is public, so anyone can mention it in a cheap transaction.
 * Confirm the transaction actually credited the host's USDC before calling a
 * share paid. Returns null when the transaction can't be inspected.
 */
export async function verifyUsdcPayment(params: {
  signature: string;
  host: string;
  minAmountMicro: bigint;
}): Promise<boolean | null> {
  const cacheKey = `${params.signature}:${params.host}:${params.minAmountMicro}`;
  if (paymentVerificationCache.has(cacheKey)) {
    return paymentVerificationCache.get(cacheKey) ?? null;
  }

  let result: boolean | null;
  try {
    const transaction = await getConnection().getTransaction(params.signature, {
      commitment: "confirmed",
      maxSupportedTransactionVersion: 0,
    });

    const meta = transaction?.meta;
    if (!meta) {
      result = null;
    } else {
      const sum = (balances: typeof meta.preTokenBalances) =>
        (balances ?? [])
          .filter(
            (balance) =>
              balance.mint === USDC_MINT && balance.owner === params.host,
          )
          .reduce(
            (total, balance) =>
              total + BigInt(balance.uiTokenAmount.amount || "0"),
            0n,
          );

      const before = sum(meta.preTokenBalances);
      const after = sum(meta.postTokenBalances);
      const delta = after - before;
      // 5% tolerance for a swap's rounding; direct transfers are exact.
      result = delta >= (params.minAmountMicro * 95n) / 100n;
    }
  } catch {
    result = null;
  }

  if (paymentVerificationCache.size > 500) paymentVerificationCache.clear();
  paymentVerificationCache.set(cacheKey, result);
  return result;
}
