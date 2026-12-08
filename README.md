# Tab

**Split any bill. Everyone settles in the token they already hold.**

Tab is a consumer app for splitting a bill with friends who hold different tokens. The organizer creates a tab, shares one link (or QR), and each friend pays their share from their own wallet. The organizer receives **USDC on Solana**; the payer can pay with SOL, USDC, or any SPL token. Before signing, the payer sees exactly what they send, exactly what the organizer receives, and a plain-English safety check for unfamiliar tokens.

No accounts. No database. No custody. The split lives in the link; settlement is wallet-to-wallet.

Built for the **Long Tail hackathon** (Consumer Apps track, CoinGecko API × Superteam).

---

## How it works

1. **Create** — enter the total, pick a currency, add first names. Shares split evenly (with the odd cent assigned deterministically).
2. **Share** — send the link or QR code. Anyone with it can pick their name and pay.
3. **Settle** — the payer connects a wallet, chooses a token, reviews the quote and safety card, and signs once. The organizer gets USDC.

## Screenshots

![Tab landing page with the create-tab card](docs/screenshots/landing.png)

<p>
  <img src="docs/screenshots/payer.png" width="290" alt="Payer view on mobile" />
  <img src="docs/screenshots/host.png" width="290" alt="Organizer status view on mobile" />
</p>

> Captured against the production build with a mainnet RPC and no wallet extension. The screenshots intentionally show the app's empty/connect states rather than mocked balances.

## Demo

![Tab demo poster](docs/screenshots/demo-poster.png)

**77.7s · 1080p · narrated + captions.** The film is a walkthrough of the real UI: a live Jupiter quote, live CoinGecko prices, and real mainnet balances. It stops at the Pay button, so no funds move; the organizer view is a freshly created tab and every share is honestly Pending. Upload the file to YouTube/Loom and paste the public URL here.

- Video: `tab-demo.mp4` (kept with the submission assets, not in git)
- Script + reproducible funded-wallet run: [docs/DEMO-SCRIPT.md](docs/DEMO-SCRIPT.md)
- Full submission pack: [docs/SUBMISSION.md](docs/SUBMISSION.md)

---

## Quickstart

Requirements: Node 20+ and npm.

```bash
npm install
cp .env.example .env.local   # then fill in the values
npm run dev                 # http://localhost:3000
```

Production build:

```bash
npm run build
npm start
npm run check    # money math, link validation, relay guards (no network)
```

A wallet is only needed to create a tab or pay. Viewing an organizer page and decoding a link work without one. CoinGecko market data and Jupiter swaps degrade gracefully when a key is missing: the UI shows an amber "no data" state instead of inventing a green check.

`npm run check` runs `tests/relay.test.ts` with `tsx`. It builds synthetic Solana transactions and asserts that the money conversions round-trip, tampered links are rejected, and the API only relays a transaction signed by the claimed payer and paying the tab's host.

### Environment variables

| Variable | Where | Required | What it does |
| --- | --- | --- | --- |
| `COINGECKO_API_KEY` | server | Yes for market data | CoinGecko Pro (or Demo) key. Sent as `x-cg-pro-api-key` by default, `x-cg-demo-api-key` when the base URL is the public API. |
| `COINGECKO_API_URL` | server | No | Defaults to `https://pro-api.coingecko.com/api/v3`. |
| `HELIUS_RPC_URL` | server | Yes for real payments | Solana mainnet RPC used to build/send transactions and read tab status. |
| `JUPITER_API_KEY` | server | No | Jupiter Swap API key. The v1 fallback can work without it, but v2 `/order` may not. |
| `JUPITER_API_URL` | server | No | Defaults to `https://api.jup.ag/swap/v2`. |
| `JUPITER_V1_API_URL` | server | No | Defaults to `https://lite-api.jup.ag/swap/v1`. |
| `NEXT_PUBLIC_SOLANA_RPC_URL` | public | No | Read-only RPC for wallet balances and simulation in the browser. Falls back to the public mainnet endpoint. |
| `NEXT_PUBLIC_APP_URL` | public | No | Canonical origin for metadata and share links. |

Never commit `.env.local`. `.gitignore` already excludes it.

---

## Try the full flow

1. Connect a wallet on `/` and create a tab (for example $56.40 across three people).
2. Open the payer link on a phone or in a second browser profile, pick your name, and connect a wallet.
3. Pay with USDC (direct SPL transfer) or another token such as SOL (Jupiter swap). Approve once.
4. The organizer page updates every 15 seconds: direct USDC payments are matched to the person, swap payments show as received balance.

Fund demo wallets with a few dollars first. To see the safety card, select an unfamiliar SPL token with a small balance.

---

## Architecture

```
Browser (Next.js client + wallet adapter)
 ├─ /                    landing + create tab
 ├─ /t/[payload]         payer view (mobile-first)
 ├─ /t/[payload]/host    organizer view (status)
 └─ calls only same-origin /api/*
        │
Next.js API routes (Node runtime; secrets stay server-side)
 ├─ /api/quote          CoinGecko price/fiat + Jupiter quote
 ├─ /api/pay            build direct SPL transfer or Jupiter order;
 │                      execute the swap or send the signed transaction
 ├─ /api/status         Helius RPC: per-person references + USDC balance
 ├─ /api/token/[mint]   CoinGecko token info + pools → safety report
 ├─ /api/tokens         wallet token metadata, decimals, USD prices
 └─ /api/qr             share QR (SVG)

lib/coingecko.ts   cached fetch wrapper, retry/backoff, price helpers
lib/jupiter.ts     v2 order/execute, v1 quote+swap fallback
lib/solana.ts      RPC, USDC ATAs, balances, metadata, transfer builder, send
lib/trust.ts       defensive normalization → plain-English safety report
lib/tab.ts         base64url encode/decode, Zod validation, share references
lib/money.ts       bigint cents / token base units, Intl formatting
```

### The link is the state

The entire split is a base64url-encoded, Zod-validated JSON payload:

```json
{
  "v": 1,
  "currency": "USD",
  "total": 56.4,
  "tip": 0,
  "host": "<organizer pubkey>",
  "hostMint": "USDC",
  "ref": "<random pubkey, private key discarded>",
  "participants": [{ "n": "Maria", "share": 18.8 }],
  "createdAt": 1796666510,
  "base": "1250000"
}
```

`base` is the organizer's USDC balance at creation (base units, as a string). It is optional so a link still works if the RPC was down. Names are first names only, capped at 24 characters. Mint addresses are validated as public keys at the API boundary.

---

## How CoinGecko API is used

Every user-facing number that involves a market price comes from CoinGecko. Calls happen server-side only; the key never reaches the browser.

| Endpoint | Used for | Cache |
| --- | --- | --- |
| `GET /simple/price?ids=solana,usd-coin&vs_currencies=…` | SOL and USDC prices in the tab's fiat currency. Powers the payer's token amount, the organizer's "collected" fiat total, and the network-fee estimate. | 30s |
| `GET /simple/token_price/solana?contract_addresses=…&vs_currencies=…` | Prices for any other SPL token, batched for the wallet picker and per-token quotes. | 45s |
| `GET /onchain/networks/solana/tokens/{mint}/info` | Mint/freeze authority, honeypot flag, holder count, top-10 concentration, price, market cap for the safety card. | 10 min |
| `GET /onchain/networks/solana/tokens/{mint}/pools` | Deepest-pool liquidity and pool age. Drives "Hard to sell without moving the price." | 2 min |

Design choices:

- **Never fake a green check.** Missing CoinGecko data produces an amber "No safety data" card, not "safe". A red card can only come from explicit bad data (e.g. `is_honeypot: true`) plus warnings.
- **Assumptions are labeled.** If USDC's USD price is unavailable, the app may use the $1 peg, but the quote shows "USDC is treated as $1.00" and the details label the source. Other currencies require a real price.
- **429s are handled.** Requests retry after 1s and 2s, then serve stale cache with a "price may be a moment old" state. A request without cache data surfaces a friendly error.
- **Integer settlement math.** Fiat is parsed to bigint cents, token amounts to bigint base units. Floats are used only for the incoming market price and display.

---

## How Solana is used

- **Wallet connection** via `@solana/wallet-adapter-react` with Phantom and Solflare adapters; the wallet modal is restyled to match Tab.
- **Direct USDC payment** (`@solana/spl-token`): `createTransferCheckedInstruction` from the payer's USDC ATA to the organizer's ATA, with an idempotent ATA create for the organizer when needed. A Solana Pay-style read-only **reference key** is appended to the transfer instruction, plus a memo. The payer signs in their wallet; the signed transaction is sent through the server's Helius RPC and confirmed by polling signature status.
- **Token swap payment** (Jupiter): the server requests an order with `taker=payer` and `receiver=organizer`, so USDC lands directly in the organizer's wallet. The payer signs; the signed transaction goes back through `/api/pay` to Jupiter `/execute` for managed landing. If v2 is unavailable, the app falls back to v1 `/quote` + `/swap` with `destinationTokenAccount` set to the organizer's USDC ATA, then sends the signed transaction over RPC.
- **Status without a database**: each participant gets a deterministic PDA derived from the tab's `ref` and their name/index. Direct payments include that reference on-chain. A reference key is public, so a mention alone proves nothing: the server reads the transaction's token balances and only marks a share paid when the host's USDC actually increased by the expected amount (5% tolerance). Total received is `current organizer USDC balance − baseline` (clamped at zero).
- **No custody, no custom program.** Funds move directly from payer to organizer. Tab never holds money and never asks for a private key.

Amounts are always bigint: fiat in cents, tokens in base units (lamports, micro-USDC, mint decimals). No floating-point arithmetic is used for settlement amounts.

---

## Security model and limitations

- **The link is trusted input.** Anyone can edit the payload (including their share or the recipient). There is no program enforcing the split. The organizer's protection is that they see what actually arrives in their wallet. This is an honest consequence of a no-database, no-custody design. Guard rails: shares that add up to more than the bill are rejected, every amount and count is bounded, and recipient/mint values must be valid public keys.
- **The API is not an open relay.** `/api/pay` accepts only signed transactions whose fee payer is the claimed wallet and, for legacy transactions, whose account list and token transfer name the tab organizer's USDC account. Jupiter executions additionally require a well-formed request ID. A caller cannot use the endpoint to broadcast unrelated transactions.
- **Paid status is verified, not inferred.** A reference key is public, so mention alone is spoofable. Before a person is marked paid the server inspects the transaction's pre/post token balances and requires a real USDC credit to the organizer.
- **No accidental double payment.** When a share already has a verified payment, the payer sees "already settled" with the transaction link and no pay button; an explicit "Still pay" link exists for edge cases.
- **CSRF and abuse.** State-changing routes reject cross-origin browser requests, are rate-limited per IP, and send `no-store` on per-request data. Responses carry `nosniff`, `DENY` framing, a strict referrer policy, and a restrictive permissions policy.
- **Balance delta is approximate.** Other USDC sent to the organizer after tab creation can inflate "collected". Per-person status only works for direct USDC payments that carry the reference; swap payments show up as balance delta ("other USDC received").
- **Confirmation is bounded.** Sends return within ~10 seconds. If Solana has not confirmed by then the receipt says "Sent" (with the signature) instead of claiming settlement.
- **No baseline, no total.** If the organizer's balance could not be read at creation, the organizer page falls back to matched payments and says so.
- **Safety card is a heuristic**, built from third-party on-chain data. It is not an audit or a guarantee. The $50k liquidity threshold and top-10 concentration warning are deliberately conservative rules of thumb.
- **Best-effort rate limiting** is in-memory per serverless instance; it is a speed bump, not a hard guarantee. Put a real limiter in front for production scale.
- **RPC/API availability.** Helius, CoinGecko and Jupiter can be down or rate-limited. The app shows what it knows, labels stale data, and never silently substitutes a fake price.

### Dependency advisories

`npm audit` reports advisories inherited from the Solana 1.x toolchain (`bigint-buffer` via `@solana/spl-token`, `jayson`/`stream-json`/`uuid` via `@solana/web3.js` and the Solflare adapter) plus Next's bundled PostCSS. None are reachable from user input in this app: the server never parses attacker-sized buffers, never streams JSON-RPC through `jayson`, and never compiles user-supplied CSS. The suggested fixes are breaking downgrades or upgrades (web3.js 3 / Next 16) that the wallet-adapter stack does not support yet. Zod was upgraded to a patched release, and the project builds and passes `npm run check` on the current tree.

## Privacy

- No accounts, cookies for tracking, or analytics.
- The split is in a URL path segment, so it is sent to the server when the link is opened, but is not stored.
- Wallet addresses are public by nature. The app stores nothing server-side.
- The tab link reveals the organizer's wallet address and the first names the organizer entered. Share it only with the group.

## Deployment

Deploy to Vercel. Set the server variables in the project environment (never in the repo), use Node runtime for the API routes (already configured), and point `NEXT_PUBLIC_APP_URL` at the deployed origin. No database or additional infrastructure is required.

## Useful files

- `docs/SUBMISSION.md` — submission pack, form answers, checklist.
- `docs/DEMO-SCRIPT.md` — 77.7s film timeline and the 90s live demo script.
- `tab-PLAN.md` (in the parent workspace) is the original build plan.
- `.env.example` documents every variable.
- `app/api/*` contains all server logic; `lib/*` is framework-free and testable.

## Attribution

- Market data and token safety data: **CoinGecko** (CoinGecko API). "Data by CoinGecko" applies to all price and on-chain token information shown in the app.
- Settlement and wallet integration: **Solana**, with **Jupiter** for swaps and **Helius** for RPC.
- Icons: **Lucide**.
- QR generation: **qrcode**.
- Visual direction referenced from [Draw](https://draw-fin.vercel.app/): the white paper, electric-blue accent, Inter type scale, and floating-card hero. Tab's components, copy, and flows are its own.

## License

MIT. See [LICENSE](LICENSE).
