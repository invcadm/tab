# Tab — Demo Video Script

**Deliverable:** `tab-demo.mp4` — 77.7s, 1920×1080, 30fps, H.264 + AAC, narrated, burned-in captions. A submission asset; not committed.
**Poster:** `docs/screenshots/demo-poster.png`
**Upload:** YouTube (unlisted) or Loom. The video is not stored in this repository.

The film is a product walkthrough of the real UI. It shows a real Jupiter quote, real CoinGecko prices, and real mainnet balances. The recorded flow stops at the Pay button; no funds move. The organizer view is a freshly created tab, so every share is honestly Pending. Do not present the film as a completed settlement.

---

## Timeline

| Time | Visual | Narration | Caption |
|---|---|---|---|
| 0:00–0:07 | Title card: "Splitting dinner. Five wallets." with two receipt cards | "Splitting a bill should take one tap. Today it takes five wallets, three tokens, and a group chat." | — |
| 0:07–0:19 | Problem card: group chat, "One bill. Five wallets." | "Someone paid the check. Everyone else holds something different. Sol. U S D C. A token they bought last month and cannot sell." | — |
| 0:19–0:27 | Landing hero, slow zoom | "Tab turns that into one link. The organizer sees dollars. The payer sees the coin already in their wallet." | One link. Everyone pays in what they hold. |
| 0:27–0:35 | Create form filled: $56.40, Maria, Diego, Ama | "Enter the total, pick a currency, add first names. No account, no sign up, no database." | Enter the bill. Add first names. No accounts. |
| 0:35–0:40 | Share state: QR + link + copy | "The whole split lives in the link. Send it, or let someone scan the Q R code." | The split lives in the URL. Send the link. |
| 0:40–0:48 | Payer phone frame: $18.80, SOL selected, quote | "Maria owes eighteen dollars and eighty cents. She pays with Sol, and the quote holds the price for thirty seconds." | Maria owes $18.80. She pays in SOL. |
| 0:48–0:57 | Quote phone frame on dark: 0.3157 SOL → 18.80 USDC | "She signs once. The organizer receives U S D C, wallet to wallet. Tab never holds the money." | One signature. 18.80 USDC to the organizer. |
| 0:57–1:04 | Safety section: warning card example | "Before an unfamiliar token is signed, a plain English check reports liquidity, concentration, and who can still mint it." | A plain-English safety check before signing. |
| 1:04–1:12 | Organizer phone frame: total, people, pending | "The organizer gets one live view of the tab. Per person status, checked against real on chain transfers." | Per-person status, checked on-chain. |
| 1:12–1:18 | End card: "Split anything. Settle in USDC." | "Tab. Split anything. Settle in U S D C." | — |

---

## Reproducible live demo (90 seconds, funded wallets)

Use this for a real recording or a live judging call. The film above does not replace it.

**Prep**

- Two funded wallets: organizer (any balance, receives USDC) and payer (a few dollars of SOL, or USDC for the direct path).
- Organizer on a laptop; payer on a phone in Phantom's in-app browser.
- Deployed app with `COINGECKO_API_KEY`, `HELIUS_RPC_URL`, `JUPITER_API_KEY`.
- Pre-create nothing; show the real flow.

**Beats**

| Time | Action |
|---|---|
| 0:00 | "Splitting dinner with friends who hold different tokens is a mess." Show the group chat. |
| 0:10 | Create a $56.40 tab: three names, USD, organizer's wallet. Click Create. |
| 0:25 | Show the QR/link. Payer opens it on the phone, picks Maria, connects Phantom. |
| 0:35 | Maria sees $18.80 and a live SOL quote. Point at both sides: "She sends SOL, you get USDC." |
| 0:45 | Select a low-liquidity token (or a token with active mint authority) to show the safety card. Read one warning. Switch back to SOL. |
| 1:00 | Sign in the wallet. Show the receipt: "Maria got 18.80 USDC" + Solscan link. |
| 1:10 | Organizer dashboard: "1 of 3 paid", per-person status, balance delta. |
| 1:20 | Close: "Tab makes crypto invisible in the one moment everyone understands: splitting a bill." |

**Recording notes**

- Record at 1080p or higher; keep the browser at 100% zoom.
- Do not show private keys, seed phrases, `.env`, or wallet balances you would not show a stranger.
- If the live payment fails, stop, fix, re-record; do not edit a failure into a success.
- Keep a backup video of a successful run.

---

## Rebuilding the film

The working assets (audio, stills, cards, ffmpeg scripts) live in `.video/` and are intentionally not committed. The pipeline:

1. `python .video/make_audio.py` — Edge TTS narration (`en-US-AriaNeural`, +4%).
2. Capture stills from the app at 1600×900 DPR2 (desktop) and 390×844 DPR2 (payer/host) with a CDP harness.
3. Compose title/problem/end cards and phone frames as 1920×1080 HTML, screenshot at DPR1.
4. `node .video/build-video.mjs` — trims TTS silence, adds `loudnorm`, 0.2s lead, slow zoom, 0.22s black fades, full-width subtitle band, H.264/AAC, concat.

If you change a still, keep the narration honest: pending states stay pending, and the film says it stops before signing.

---

## Upload checklist

- [ ] Upload `tab-demo.mp4` (77.7s) to YouTube unlisted or Loom.
- [ ] Check the public link in a private window.
- [ ] Paste the link into `README.md` and `docs/SUBMISSION.md`.
- [ ] Add the poster as the video thumbnail.
- [ ] Keep the file under the submission size limit if the platform accepts uploads.
