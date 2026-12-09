# Tab — Submission Pack

**Track:** Consumer Apps (Long Tail hackathon, CoinGecko API × Superteam)
**One-liner:** Split any bill and settle in whatever token you hold. The organizer gets USDC; everyone else pays from their wallet, with the exact fiat value and a plain-English safety check before signing.

| Item | State |
|---|---|
| Repository | DONE — https://github.com/invcadm/tab (public, MIT) |
| Live app | Not deployed yet — Vercel, add the env vars from `.env.example` |
| Demo video | `tab-demo.mp4` — 77.7s, 1080p, narrated + captions. Not stored in the repo; upload to YouTube/Loom and paste the URL |
| Poster | `docs/screenshots/demo-poster.png` |
| README | Done: quickstart, env table, CoinGecko + Solana sections, screenshots, attribution |
| Tests | `npm run check` — money math, link validation, relay guards |
| API key claimed | Yes/No — claim before the deadline |
| Submit by | **15 Dec 2026, 18:00 UTC** |

---

## What it is

Tab is a consumer app for splitting a bill with friends who hold different tokens. The organizer creates a tab, shares one link or QR code, and each friend pays their share from their own wallet. The organizer receives **USDC on Solana**; the payer can use SOL, USDC, or any SPL token.

The payer sees a dollar amount, the token amount they will send, what the organizer will receive, the network fee, and a one-sentence safety check for unfamiliar tokens. One signature. No account, no custody, no database.

The split lives in the link. Settlement is wallet-to-wallet.

---

## Why it fits Consumer Apps

Judging asks whether someone new to crypto could use this without help. Tab is built around that:

- **The organizer never sees a token address.** They enter a total, a currency, and first names.
- **The payer starts from a dollar amount**, not a token amount. The token amount moves with the market until they sign.
- **The quote shows both sides**: "You send 0.3157 SOL → they get 18.80 USDC".
- **The safety card is plain English**: creator can mint, creator can freeze, top wallets hold most of it, liquidity is thin, you may not be able to sell.
- **Errors are human**: "Not enough SOL for the network fee. Add a little SOL and try again."
- **USDC is the default** when the payer has it; otherwise Tab falls back to SOL or the largest token.

The hard part is not splitting arithmetic. It is making five different wallets feel like one bill. Tab does that without asking anyone to buy a specific token first.

---

## The flow

1. **Create** — total, currency, names. Tab splits evenly, down to the cent.
2. **Share** — a URL and a QR code. Anyone with the link picks their name.
3. **Quote** — CoinGecko prices the fiat value; Jupiter quotes the route from the payer's token to USDC.
4. **Check** — for unfamiliar tokens, an on-chain safety report (mint/freeze authority, honeypot, holder concentration, liquidity) becomes a colored card with a USDC alternative.
5. **Sign** — one wallet approval. Direct USDC transfer or a swap that pays the organizer.
6. **Settle** — the organizer watches per-person status on-chain. No database in between.

---

## How CoinGecko API is used

All calls are server-side; `COINGECKO_API_KEY` never reaches the browser.

| Endpoint | User-facing decision it powers | Cache |
|---|---|---|
| `GET /simple/price` (`solana,usd-coin`, 8 fiats) | The payer's token amount, the organizer's "collected" fiat total, the network-fee estimate | 30s |
| `GET /simple/token_price/solana` (batched mints) | Prices for any other SPL token in the wallet picker and per-token quote | 45s |
| `GET /onchain/networks/solana/tokens/{mint}/info` | Mint authority, freeze authority, honeypot flag, holder count, top-10 concentration, price, market cap | 10 min |
| `GET /onchain/networks/solana/tokens/{mint}/pools` | Deepest pool liquidity and pool age → "hard to sell without moving the price" | 2 min |

Design rules:

- **Never fake a green check.** Missing data produces an amber "No safety data" card, not "safe". Red only comes from explicit bad data plus warnings.
- **Assumptions are labeled.** If USDC's price is unavailable in USD, the app may use the $1 peg, but the quote says so and labels the source. Other currencies require a real price.
- **429s are handled.** Requests retry after 1s/2s, then serve stale cache with a "price may be a moment old" chip.
- **Integer money.** Fiat is parsed to bigint cents, tokens to bigint base units. Floats are display-only.

---

## How Solana is used

- **Wallet connection**: `@solana/wallet-adapter-react` with Phantom and Solflare; the modal is restyled to the app.
- **Direct USDC**: `createTransferCheckedInstruction` from the payer's USDC ATA to the organizer's, with idempotent ATA creation when needed. A Solana Pay-style read-only reference key and a memo are attached; the payer signs, the server sends through Helius and confirms.
- **Swap path**: Jupiter `/order` with `taker=payer`, `receiver=organizer`, so USDC lands directly in the organizer's wallet. If v2 is unavailable, v1 `/quote` + `/swap` with `destinationTokenAccount`. The order is checked against the expected USDC amount before it is shown.
- **Status without a database**: a deterministic PDA per participant, derived from the tab's reference key. Direct payments carry that reference. The server reads the transaction's token balances and only marks a share paid when the organizer's USDC actually increased by the expected amount.
- **No program, no custody.** The organizer's USDC account is the destination; Tab never holds funds.

Amounts are bigint end to end (cents, lamports, micro-USDC, mint decimals). No floats in settlement math.

---

## What the demo video shows (honest version)

The film is a **product walkthrough of the real UI**, not a recording of a completed payment:

- Real app, real navigation, real create form.
- Real Jupiter quote and real CoinGecko prices (public API during recording): 0.3157 SOL → 18.80 USDC.
- Real wallet balances read from mainnet.
- The filmed flow stops at the Pay button. **No funds were moved while recording.**
- The organizer view in the film is a freshly created tab, so every share is honestly **Pending**. It demonstrates the view, not a settled transaction.
- The title/problem cards are designed illustrations, not screen captures.

A live payment is reproducible with two funded wallets in about 90 seconds; the script is in [DEMO-SCRIPT.md](DEMO-SCRIPT.md). Do not claim the film contains a real settlement.

---

## Security and privacy (summary)

- Link payload is base64url + Zod validated; shares cannot exceed the bill.
- `/api/pay` is not an open relay: the signed transaction must be from the claimed payer and pay the tab's organizer; Jupiter request IDs are format-checked.
- Paid status is verified against real USDC balance deltas, not just a public reference key.
- State-changing routes reject cross-origin browser requests, are per-IP rate-limited, and send `no-store`. Security headers are set globally.
- No accounts, no cookies for tracking, no analytics, no database.
- Organizer balance delta is approximate if unrelated USDC arrives after creation; the UI says so.

---

## Judging criteria map

| Criterion | Where it shows |
|---|---|
| Newbie usability | Dollar-first payer flow, both-sides quote, plain-language errors, USDC fallback |
| CoinGecko depth | Prices, fiat conversion, token safety, liquidity, compared against Jupiter execution |
| Solana depth | Real wallet, SPL transfer, Jupiter swap, reference-based status, no custody |
| Honesty / craft | No fake green checks, labeled assumptions, verified paid status, README limitations |
| Demo | 77.7s film + reproducible 90s live script |

---

## Run locally

```bash
npm install
cp .env.example .env.local       # add CoinGecko + Helius (+ Jupiter)
npm run dev                      # http://localhost:3000
npm run check                    # money math, link validation, relay guards
npm run build && npm start
```

Minimum to see the full flow: `COINGECKO_API_KEY`, `HELIUS_RPC_URL`. Jupiter key recommended. Public CoinGecko (`COINGECKO_API_URL=https://api.coingecko.com/api/v3`, no key) works for a quick price demo but is rate-limited.

Deploy to Vercel with the same env vars; set `NEXT_PUBLIC_APP_URL` to the deployed origin.

---

## Copy-paste form answers

### Short description (≤ 80 words)

```
Tab splits a bill and settles it in the token each person already holds. The organizer shares one link, the payer sees a dollar amount and a plain-English token safety check, then signs once. The organizer receives USDC on Solana. No accounts, no custody, no database: the split lives in the URL and settlement is wallet-to-wallet. Prices and token safety data come from CoinGecko; swaps route through Jupiter.
```

### What role does CoinGecko play?

```
CoinGecko is load-bearing, not decorative. /simple/price converts the tab currency into SOL/USDC amounts and prices the network fee; /simple/token_price prices every other SPL token the payer holds; /onchain/.../tokens/{mint}/info provides mint and freeze authority, honeypot status, holder count and top-10 concentration; /onchain/.../tokens/{mint}/pools provides pool liquidity. Those four calls become the quote card and the "is this safe to pay with?" verdict. Missing data is shown as an amber "no safety data" state, never a fake green check. All calls are server-side, cached, retried, and stale-tolerant.
```

### How does it use Solana?

```
Real wallet connection (Phantom/Solflare) and real settlement. Direct path: SPL transferChecked from the payer's USDC ATA to the organizer's, with an idempotent ATA create, a Solana Pay reference key and a memo; the payer signs once, the server sends and confirms. Swap path: Jupiter /order with taker=payer and receiver=organizer, so USDC lands directly with the organizer; v1 quote/swap is the fallback. Status without a database uses a per-person PDA reference for direct payments plus the organizer's USDC balance delta, and a paid flag is only set after the transaction's token balances confirm the credit. No custom program, no custody.
```

---

## Final checklist

- [ ] Push to a public GitHub repo (MIT, no keys in history; run `git log -p | grep -i key`).
- [ ] `.env.example` committed; real keys only in Vercel.
- [ ] Deploy to Vercel; set `NEXT_PUBLIC_APP_URL`.
- [ ] Upload the demo video to YouTube (unlisted) or Loom. The MP4 is not stored in the repo.
- [ ] Confirm the public URL works on a phone (Phantom in-app browser + Safari).
- [ ] Claim the CoinGecko API key before 12 Dec.
- [ ] One project, track = Consumer Apps.
- [ ] Submit by 15 Dec 2026, 18:00 UTC.

---

## Attribution

- Market data and token safety: **CoinGecko**. "Data by CoinGecko" appears in the app.
- Settlement: **Solana**; swaps: **Jupiter**; RPC: **Helius**.
- Icons: **Lucide**. QR: **qrcode**.
- Visual direction referenced from [Draw](https://draw-fin.vercel.app/); components and flows are Tab's.
