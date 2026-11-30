# BolBahi - Ab Hisaab Likho Nahi, Bolkar Karo.

**BolBahi is a voice-first digital accountant for Indian kirana shops.** The shopkeeper taps the mic and says
*"Ramesh ko 250 rupaye udhaar diye"* in Hindi, Hinglish or English. BolBahi understands it, asks
*"Ramesh ke account mein ₹250 udhaar add kar doon?"*, and writes the entry **only after the shopkeeper confirms**.

Built for the Scaler Build for Bharat Hackathon (Round 2). No paid APIs, no secret keys, no backend.

## Why
Many small shopkeepers still keep their hisaab in a notebook, and they cannot write while serving customers.
Speaking is faster and keeps their hands free.

## Features
- **Voice assistant**: Hindi and English recognition, Hinglish-friendly parsing, live transcript, spoken replies, clear error messages (noise, unclear speech, mic blocked, no internet).
- **Confirm / Cancel / Edit details** before anything is saved. A command with a missing amount or customer cannot be confirmed until it is fixed.
- **Honest fallback**: when the browser has no speech recognition, a *simulated* mode (example commands and a text box) is shown and every such entry is labelled "simulated, mic nahi".
- **Home dashboard**: today's sales, expenses, total udhaar, number of transactions, net cash, recent activity.
- **Customers** (demo: Ramesh, Amit, Suresh): add, edit, delete, udhaar, amount paid, remaining balance, full history.
- **Transactions**: sales, expenses, udhaar and payments. Add, edit, delete, filter. Every balance recalculates instantly.
- **Reports**: daily and weekly sales and expenses (chart + table), outstanding udhaar, summary by type.
- **Mobile first**: bottom navigation, 44px+ tap targets, Android Back button support, emerald and white design.
- **Data stays in the browser** (LocalStorage) with a one-tap reset to realistic demo data.

## Quick start

### 1. Live demo on GitHub Pages (best for phones)
The microphone only works on **HTTPS** or `localhost`, so use the Pages link on your phone:
`https://<your-github-username>.github.io/<repo-name>/`. See [Deploy to GitHub Pages](#deploy-to-github-pages-works-from-an-android-phone).

### 2. Docker (one command)
```bash
docker compose up --build
```
Open <http://localhost:8080>. The image is built in two stages (Node 22 builds the app, nginx serves it) and needs no secrets or environment variables.
Opening `http://<your-computer-ip>:8080` from a phone works but the mic is disabled by Chrome on plain HTTP; the simulated mode still works.

### 3. Local development (Node 22+)
```bash
npm install
npm run dev        # http://localhost:5173
npm test           # unit + integration tests (Node's built-in runner, no extra packages)
npm run typecheck  # TypeScript strict mode
npm run build      # production build in dist/
```

## Using the voice assistant
Tap the mic, speak, check the card, tap **Haan, confirm**.

| You say | BolBahi understands |
|---|---|
| Ramesh ko 250 rupaye udhaar diye | Udhaar ₹250 to Ramesh |
| रमेश को ढाई सौ रुपये उधार दिए | Udhaar ₹250 to Ramesh |
| Ramesh ne 500 rupaye wapas diye | Payment ₹500 from Ramesh |
| Aaj 1500 rupaye ki sale hui | Sale ₹1,500 |
| 200 rupaye ka saman kharida | Expense ₹200 |
| Ramesh ka total udhaar batao | Answers with Ramesh's balance (saves nothing) |
| Total udhaar kitna hai / Aaj ki sale kitni hui | Answers (saves nothing) |
| Credit 250 rupees to Ramesh / Received 100 from Amit | English works too |

Amounts can be digits ("1,500"), or words such as "do sau pachas", "dedh hazaar", "ढाई सौ". Names that are not in the customer list are proposed as a **new customer**, and the card says so.
If BolBahi is unsure (for example "Amit ne 100 diye" has no keyword), it picks the most likely type, marks it low confidence and shows a warning.

## Accounting rules
- **Sale** is cash in. **Expense** is cash out.
- **Udhaar** (credit given) raises the customer's balance. It is *not* a sale and not cash.
- **Payment** (repayment) lowers the balance and is cash in.
- Balance = total udhaar − total payments. It is **never stored**; it is recomputed from the transactions, so edits and deletes cannot leave a stale number.
- Total udhaar = sum of positive balances. A customer who paid in advance shows as "advance" and is not netted against others.
- Net cash today = sales + payments received − expenses.
- Amounts: more than 0, at most ₹10,00,000 per entry, at most 2 decimals. Money maths uses integer paise.
- Deleting a customer also deletes their udhaar and payment entries (the app warns first).

## How it works
```
mic ─▶ speech.ts ─▶ parser.ts ─▶ confirmation card ─▶ ledger.ts ─▶ storage.ts
       (words)      (a proposal)  (you tap Confirm)    (the books)   (LocalStorage)
```
The parser is rule-based and fully offline: Hindi script is transliterated to Latin, spelling variants are merged ("udhaar" = "udhar" = "उधार"), amounts are extracted, customers are matched by sound ("Rameesh" = "रमेश" = "Ramesh"), and the intent (sale, expense, udhaar, payment, question) is chosen from keywords.
Parsing never changes the books: only `applyDraft` does, and only the confirm/save buttons call it.

## Project structure
```
index.html, package.json, vite.config.ts, tsconfig.json, tailwind.config.js, postcss.config.js
Dockerfile, docker-compose.yml, nginx.conf, .dockerignore, .gitignore
.github/workflows/deploy.yml     build + test + deploy to GitHub Pages
src/
  main.tsx, App.tsx              app shell, bottom navigation, toasts, settings
  store.ts                       React state: every change goes through the ledger, then is saved
  types.ts
  lib/
    ledger.ts                    accounting engine (pure functions)
    parser.ts                    Hindi / Hinglish / English command understanding
    speech.ts                    Web Speech API wrapper (listening and speaking)
    storage.ts                   LocalStorage + demo data
  components/                    Home, Voice, Customers, Transactions, Reports, TxForm, ui
tests/                           ledger, parser, voice corpus, end-to-end flow tests
```
About 2535 lines of TypeScript/TSX/CSS in `src/` and 421 lines of tests, all written for this hackathon.

## Testing
`npm test` runs 100+ tests: accounting maths, validation, persistence, the parser on 60+ Hindi-script, Hinglish and English phrases, and the full checklist flow (udhaar ₹250, repay ₹100, ₹150 left, sale ₹1,500, expense ₹200, refresh, edit, delete, "nothing is saved until confirmed").

Manual checklist (about 3 minutes):
1. Home shows today's sale ₹0 and total udhaar ₹1,700.
2. Say "Ramesh ko 250 rupaye udhaar diye". Check the card. Nothing is saved yet (Customers still shows Ramesh ₹0).
3. Tap **Haan, confirm**. Ramesh shows ₹250.
4. Say "Ramesh ne 100 rupaye wapas diye", confirm. Ramesh shows ₹150.
5. Say "Aaj 1500 rupaye ki sale hui", confirm. Say "200 rupaye ka saman kharida", confirm. Home shows sale ₹1,500, expense ₹200, 4 transactions, udhaar ₹1,850.
6. Refresh the page. Everything is still there.
7. Entries tab: edit the ₹250 udhaar to ₹300 (Ramesh becomes ₹200), delete the ₹100 payment (Ramesh becomes ₹300).
8. Say something unclear, or deny the mic permission: a clear message appears and nothing is saved.
9. Turn off Wi-Fi or use a browser without speech recognition: the simulated mode and the text box still work.
10. Settings (gear) > Sample data reset restores the demo data.

Real-microphone accuracy can only be judged on a real device. The voice flow was exercised end to end with a simulated recogniser.

## Security and privacy
- **No API keys, tokens or secrets** anywhere in the code, the Docker image or the workflow. `.env` files are git-ignored.
- BolBahi makes **no network requests**. The nginx config sends a Content-Security-Policy with `connect-src 'self'` plus `nosniff`, `X-Frame-Options`, `Referrer-Policy` and `Permissions-Policy` headers.
- **Prototype storage**: data lives in plain text in this browser's LocalStorage. It is not encrypted, not backed up and not shared between devices. A real product needs a server database, login and encryption. Do not enter real customers' sensitive data.
- **Speech recognition**: in Chrome the Web Speech API sends the audio to Google's speech service. BolBahi itself never stores or uploads audio.

## Known limitations
- Speech accuracy depends on the browser, accent and background noise. Hindi and English are requested; other Indian languages are not supported.
- Number words are supported for common cases (up to lakhs) but not every Hindi number ("pachpan", "saadhe teen sau").
- Dates are always "now"; you can change a date later in Entries > Edit.
- One shop, one device. No login, no sync, no GST invoices.

## Deploy to GitHub Pages (works from an Android phone)
1. Create a public repository and get the project into it (see the ZIP route below).
2. Repository **Settings > Pages > Build and deployment > Source: GitHub Actions**.
3. The workflow in `.github/workflows/deploy.yml` runs on every push to `main`: it installs, runs the tests, builds and publishes.
4. Your site appears at `https://<username>.github.io/<repo-name>/` (the link is also shown on the workflow run).

**ZIP route (no terminal, no computer):** upload `bolbahi.zip` to the repository root with *Add file > Upload files*, then create `.github/workflows/deploy.yml` with *Add file > Create new file* and paste the workflow. The first run unpacks the ZIP, commits the files and deploys.

## Demo video script (about 2.5 minutes)
1. **0:00** The problem: shopkeepers write hisaab in notebooks. Show the tagline.
2. **0:20** Home: today's sale ₹0, total udhaar ₹1,700, recent activity.
3. **0:35** Tap the mic: "Ramesh ko 250 rupaye udhaar diye". Show the confirmation card, point out that nothing is saved yet, tap **Haan, confirm**. Customers: Ramesh ₹250.
4. **1:05** Hindi: "रमेश ने 100 रुपये वापस दिए". Ramesh ₹150.
5. **1:25** "Aaj 1500 rupaye ki sale hui" and "200 rupaye ka saman kharida". Home updates instantly.
6. **1:45** "Ramesh ka total udhaar batao". BolBahi answers aloud and saves nothing.
7. **1:55** Safety: say something unclear (clear error message), then **Edit details** on a wrong amount.
8. **2:10** Entries: edit and delete an entry, balances recalculate. Reports: charts and outstanding udhaar.
9. **2:25** Under the hood: rule-based parser, no API keys, `docker compose up`, automated tests. Close with the tagline.

## Tech stack
React 18, TypeScript (strict), Vite, Tailwind CSS 3, Lucide icons, Web Speech API, LocalStorage, Docker + nginx, GitHub Actions.
