<p align="center">
  <img src="docs/hero-3d.png" alt="Tab — a 3D scene with the payer quote, floating receipts and a USDC coin" width="100%" />
</p>

<h1 align="center">Tab<span>.</span></h1>

<p align="center">
  <strong>Split the bill. Settle in whatever you hold.</strong><br/>
  The organizer gets USDC. Everyone else pays from the wallet they already have.
</p>

<p align="center">
  <a href="docs/SUBMISSION.md">Submission pack</a> ·
  <a href="docs/DEMO-SCRIPT.md">Demo script</a> ·
  <a href="https://github.com/invcadm/tab">Source</a>
</p>

<p align="center">
  <img src="https://img.shields.io/badge/Next.js-15-0B0D12?style=flat-square&logo=nextdotjs&logoColor=white" alt="Next.js 15" />
  <img src="https://img.shields.io/badge/Solana-mainnet-1B4DFF?style=flat-square&logo=solana&logoColor=white" alt="Solana" />
  <img src="https://img.shields.io/badge/Data-CoinGecko-8BC53F?style=flat-square" alt="Data by CoinGecko" />
  <img src="https://img.shields.io/badge/license-MIT-0B0D12?style=flat-square" alt="MIT" />
</p>

---

## The bill is one number. The wallets are five.

Dinner ends and the group chat starts. Half the table holds SOL. One person has USDC. Someone else has a token they bought last month and cannot sell. The person who paid becomes a human bridge between five wallets, five prices, and five signatures.

Tab collapses that into **one link**. Everyone pays in what they already hold. The organizer receives USDC. The split lives in the URL, not a database.

No accounts. No custody. No custom program.

## How it works

**01 — Create.** Enter the total, pick a currency, add first names. Tab splits it evenly, down to the cent.

**02 — Share.** One link or QR code. Anyone with it picks their name and connects a wallet.

**03 — Sign.** The payer sees both sides of the trade — *you send 0.3157 SOL, they get 18.80 USDC* — plus the fee and a plain-English safety check. One approval, then settlement is wallet to wallet.

## What makes it different

- **Dollar-first, not token-first.** The bill is fixed in fiat; the token amount moves with the market until the quote is signed.
- **A safety check before the signature.** Mint authority, freeze authority, honeypot risk, holder concentration, pool depth — in one sentence, with a USDC alternative.
- **Honest about data.** Missing CoinGecko data is an amber "no safety data" card, never a fake green check.

## Screens

<p align="center">
  <img src="docs/screenshots/payer.png" width="300" alt="Payer view: $18.80, choose a name, pay with SOL" />
  <img src="docs/screenshots/host.png" width="300" alt="Organizer view: total, progress and per-person status" />
</p>

## How CoinGecko is used

Every displayed price comes from CoinGecko, server-side.

- `/simple/price` — SOL/USDC in the tab currency; powers the payer's amount and the organizer's fiat total.
- `/simple/token_price/solana` — any other SPL token, batched for the wallet picker.
- `/onchain/.../tokens/{mint}/info` — mint/freeze authority, honeypot, holders, top-10 concentration.
- `/onchain/.../tokens/{mint}/pools` — deepest liquidity and pool age.

Cached (30s–10m), retried on 429, stale-tolerant. The "is this safe?" card is built from those calls; the quote also compares Jupiter's execution value against CoinGecko's reference price.

## How Solana is used

- **Direct USDC** — SPL `transferChecked` to the organizer's ATA, with a Solana Pay reference key and a memo. One signature.
- **Any token** — Jupiter `/order` with `taker=payer` and `receiver=organizer`, so USDC lands directly with the organizer. v1 quote/swap fallback.
- **Status without a database** — a per-person PDA reference plus real USDC balance deltas; a share is only marked paid after the transaction's token balances confirm the credit.
- **No custody** — funds never touch the app.

Amounts are bigint end to end: cents, lamports, micro-USDC. No floats in settlement math.

## Run it

```bash
git clone https://github.com/invcadm/tab.git
cd tab
npm install
cp .env.example .env.local   # CoinGecko Pro key, Helius RPC, Jupiter key
npm run dev                  # http://localhost:3000
npm run check                # money math, link validation, relay guards
```

Deploy on Vercel with the same variables. `COINGECKO_API_KEY` and `HELIUS_RPC_URL` are the minimum for the full flow; Jupiter is recommended.

## Docs

- [Submission pack](docs/SUBMISSION.md) — form answers, CoinGecko/Solana write-ups, checklist.
- [Demo script](docs/DEMO-SCRIPT.md) — the 77.7s cut and a reproducible 90s live run. The video itself is not stored in this repository.
- [License](LICENSE) — MIT.

## Attribution

Data by **CoinGecko** · Settles on **Solana** with **Jupiter** · RPC by **Helius** · Icons by **Lucide** · Visual direction referenced from [Draw](https://draw-fin.vercel.app/).
