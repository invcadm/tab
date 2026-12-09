# Long Tail — Submission Form Answers

Track: **Consumer Apps**. One project, one submission. Copy the blocks below.

| Field | Value |
|---|---|
| Link to your Submission | `https://github.com/invcadm/tab` |
| Tweet link | optional — leave blank unless you post |
| Public GitHub repository | `https://github.com/invcadm/tab` |
| Demo video | Upload the 77.7s cut to YouTube/Loom — no video is stored in the repo |
| Team X handles | `@____` — add yours |

> The video field asks for YouTube, Loom or X. The 77.7s cut is a separate submission asset (`tab-demo.mp4`); upload it and paste the URL. It is intentionally not stored in this repository.

---

## Project name and one-line pitch

```
Tab — Split any bill and settle in whatever token you hold. The organizer gets USDC; everyone else pays from the wallet they already have.
```

Short variant:

```
Tab — one link splits any bill and settles it in the token each person already holds. The organizer receives USDC on Solana.
```

---

## What role does CoinGecko API play? (long)

```
CoinGecko is load-bearing, not decoration. /simple/price converts the tab currency into SOL/USDC amounts and prices the network fee. /simple/token_price/solana prices every other SPL token. /onchain/networks/solana/tokens/{mint}/info supplies mint and freeze authority, honeypot status, holder count and top-10 concentration. /onchain/.../pools supplies pool liquidity and pool age. Those calls become the quote card and a plain-English "is this safe to pay with?" verdict. Missing data is an amber "no safety data" state, never a fake green check. All calls run server-side, cached 30s–10 min, retried with backoff and stale-tolerant, and Jupiter's execution value is compared against CoinGecko's reference price.
```

Short version (if there is a character limit):

```
CoinGecko supplies every number: /simple/price for SOL/USDC fiat amounts, /simple/token_price for any SPL token, /onchain token info for mint/freeze authority, honeypot, holders and top-10 concentration, and /onchain pools for liquidity. Those become the quote and the plain-English safety card. Missing data is an amber "no safety data" state, never a green check. Server-side, cached, retried and stale-tolerant.
```

---

## How does your project use Solana? (long)

```
Real wallet connect (Phantom/Solflare) and real settlement. Direct path: SPL transferChecked from the payer's USDC account to the organizer's, with idempotent ATA creation, a Solana Pay reference key and a memo; the payer signs once, the server sends via Helius and confirms. Swap path: Jupiter /order with taker=payer and receiver=organizer, so USDC lands directly with the organizer; v1 quote/swap is the fallback. No database: per-person status uses a deterministic PDA reference plus real USDC balance deltas, and a share is only marked paid after the transaction's token balances confirm the credit. No custom program, no custody, no floats in settlement math.
```

Short version:

```
Phantom/Solflare wallet connect, SPL transferChecked for direct USDC (with a Solana Pay reference + memo), and Jupiter /order with taker=payer and receiver=organizer for any other token. The payer signs once; USDC settles wallet-to-wallet. Status without a database uses a per-person PDA reference and real USDC balance deltas, and a share is only marked paid after the token balances confirm the credit. No custom program, no custody, bigint money end to end.
```

---

## Team members' X handles

```
@____
```

Need the real handle(s). The repo owner is `invcadm`; use that only if it is also the X handle.

---

## Notes for the reviewer

- The demo is a product walkthrough of the real UI with a live Jupiter quote and live CoinGecko prices. It stops at the Pay button; no funds move. The organizer tab is freshly created, so shares are Pending.
- The app is not deployed yet. Run it locally with `COINGECKO_API_KEY` + `HELIUS_RPC_URL`; `npm run check` covers money math, link validation and relay guards.
- The video is 77.7s, under the 3-minute cap.
