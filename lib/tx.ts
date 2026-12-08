import { Buffer } from "buffer";
import { Transaction, VersionedTransaction } from "@solana/web3.js";

/** Read the shortvec signature count, then look at the message version byte. */
function isVersioned(bytes: Uint8Array): boolean {
  let offset = 0;
  let signatureCount = 0;
  let shift = 0;

  while (offset < bytes.length) {
    const byte = bytes[offset];
    offset += 1;
    signatureCount |= (byte & 0x7f) << shift;
    shift += 7;
    if ((byte & 0x80) === 0) break;
  }

  const messageStart = offset + signatureCount * 64;
  if (messageStart >= bytes.length) return false;
  // v0 messages start with 0x80; legacy messages start with the signer count.
  return (bytes[messageStart] & 0x80) !== 0;
}

/** Deserialize a base64 transaction from the API, legacy or versioned. */
export function deserializeTransaction(
  base64: string,
): Transaction | VersionedTransaction {
  const bytes = Buffer.from(base64, "base64");
  if (!bytes.length) throw new Error("Empty transaction.");
  return isVersioned(bytes)
    ? VersionedTransaction.deserialize(bytes)
    : Transaction.from(bytes);
}

export function serializeTransaction(
  transaction: Transaction | VersionedTransaction,
): string {
  return Buffer.from(transaction.serialize()).toString("base64");
}
