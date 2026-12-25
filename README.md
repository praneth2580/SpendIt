# Spendt

Fast, minimalist personal finance tracking. Log expenses and income, automate UPI SMS imports on Android, set flexible budgets, and review spending insights — all stored locally in your browser or on-device.

**Live demo:** [praneth2580.github.io/SpendIt](https://praneth2580.github.io/SpendIt)  
**Product overview:** [/landing](https://praneth2580.github.io/SpendIt/landing) (marketing page with full feature breakdown)

## Features

### Daily use

- **Dashboard** — net worth, monthly budget progress, category breakdown, active budget cards, recent transactions
- **Transactions** — history of income, expenses, and transfers; one search box finds names, notes, #tags, amounts, categories, accounts, banks and people; filters by category, account, date, type and tag
- **Transaction detail** — edit amount, merchant, date, category, and accounts after the fact
- **Notes, tags & receipts** — a note, tags like #goa-trip (also typed straight into the name), and receipt photos on any entry; Insights totals each tag
- **People & refunds** — record who sent or received money; link a refund or a friend's repayment (full, partial, or split) to the original expenses so spending shows the final cost
- **Share with people** — record what others owe you or what a friend paid for you, settle up, and send a ready-made WhatsApp reminder yourself
- **Split categories** — put parts of one payment in other categories
- **Payment method** — mark income and expenses as cash, UPI, bank transfer, card, cheque, or other, and filter by it
- **Insights** — monthly income, net savings, spending vs. last month, top categories, budget usage
- **Worth a look** — an end-of-month forecast, categories well above usual, and unusually big payments, on Home and Insights
- **Monthly report** — any month's income, spending, savings rate, categories against last month and your usual, biggest expenses, top and new merchants, budget results and tags; saves as a PDF
- **Trends** — money in and out, spending by category, and net worth over 6 or 12 months, plus the weekdays and times you spend most
- **Year in review** — a calendar year's totals, most expensive month, top categories and merchants, biggest expense and days without spending; saves as a PDF
- **Quick add** — fast expense/income/transfer entry; supports PWA shortcuts, share-target prefill, and deep links

### Budgets & organization

- **Multi-budget rules** — weekly, biweekly, monthly, quarterly, yearly, or custom-day limits; scope by category and account; optional rollover and transfer inclusion
- **Categories & accounts** — icons, colors, per-category monthly budgets, and starting balances from Settings
- **Recurring payments** — daily, weekly, or monthly rules that auto-generate transactions when due (on app open); repeat payments and price changes are pointed out
- **Month start day** — optionally run budgets, Home and Insights from payday to payday
- **Savings goals** — a target and an optional date; progress from an account's balance or money added by hand, and how much to put aside each month
- **Loans & EMIs** — amount still owed, interest paid, EMIs left and the end date; optionally records each EMI as a recurring payment
- **Bill calendar** — recurring payments, card bills and EMIs by day, with reminders before they are due (Android)

### Import, export & backup

- **CSV tools** — import from Ivy Wallet, Cashew, or Spendt exports (auto-detect); export transactions, accounts, and categories
- **Full backup & restore** — export the entire local database to JSON and restore on another device (replace-all)
- **Sync with Google Drive** — keep phones and browsers in step; changes from each device are merged (see [Google Drive sync setup](#google-drive-sync-setup))

### Platform

- **Themes** — dark, light, or system preference
- **App lock** — a PIN when opening the app, with fingerprint or face unlock on Android; kept on the device only
- **PWA** — installable, offline-capable, auto-updating service worker
- **Android (native)** — optional UPI/bank SMS auto-import with configurable extraction rules (confirm or auto-apply); remembers your corrections, keeps card bills, ATM cash and own transfers out of spending, and shows card due dates; pick the category right on the payment's notification
- **Home screen widgets** — quick add, budget per day, spent today, and upcoming bills
- **Automation** — deep links for Quick Add (e.g. MacroDroid / Tasker); query params for amount, merchant, category, account, and type

## Tech stack

| Layer | Tools |
| --- | --- |
| UI | React 19, TypeScript, Tailwind CSS, Material Symbols |
| Build | Vite 8, `vite-plugin-pwa` |
| State | Redux Toolkit |
| Storage | IndexedDB via `idb` (no backend required) |
| Mobile | Capacitor 8 (Android & iOS) |
| Native Android | Custom `UpiSms` Capacitor plugin for SMS parsing |

## Requirements

- **Node.js** ≥ 20 for web development (`package.json`); **Node 22** recommended for Capacitor CLI (see `.nvmrc`)
- **Android SDK** — only if building/running the Android app (`ANDROID_HOME` or `~/Android/Sdk`)

## Getting started

```bash
npm install
npm run dev
```

Open the URL Vite prints (typically `http://localhost:5173`).

- App home: `http://localhost:5173/`
- Landing page: `http://localhost:5173/landing`

### Production build

```bash
npm run build
npm run preview   # serve dist/ locally
```

### Lint

```bash
npm run lint
```

### Tests

```bash
npm test   # Vitest, for the logic in src/lib
```

Android parsing tests: `cd android && ./gradlew testDebugUnitTest`.

## Deploy to GitHub Pages

The app is published under the `SpendIt` repo name with a subpath base:

```bash
npm run deploy
```

This runs `build:ghpages`, prepares assets, and pushes `dist/` to the `gh-pages` branch. The homepage is configured in `package.json` as `https://praneth2580.github.io/SpendIt`.

## Native apps (Capacitor)

Sync the web build into native projects:

```bash
npm run cap:sync
```

### Android

Optional: copy `.env.capacitor.example` to `.env.capacitor.local` and set `ANDROID_HOME` if it is not auto-detected.

```bash
npm run cap:android          # build + run on device/emulator
npm run cap:android:apk      # debug APK in android/app/build/outputs/apk/debug/
npm run cap:android:install  # install existing APK
npm run cap:android:devices  # list adb devices
```

Capacitor scripts use `scripts/cap.sh`, which switches to Node 22 via nvm when needed.

### iOS

```bash
npm run cap:ios
```

Requires Xcode and CocoaPods on macOS.

### SMS import (Android only)

In **Settings**, enable SMS auto-import and grant the SMS permission. Parsed messages can open a confirmation sheet or save automatically, depending on import mode. Customize parsing in **Settings → Extraction rules** (sender/body patterns, default category/account, note templates). Pre-built templates cover common Indian bank and UPI SMS formats.

## Project structure

```
src/
  pages/           # Dashboard, Transactions, Stats, Settings, Landing, Quick add
  components/      # Layout, nav, forms, finance cards, PWA banner
  store/           # Redux slice and types
  lib/             # IndexedDB, aggregates, budgets, theme, UPI/SMS helpers
  lib/importers/   # CSV adapters (Spendt, Ivy Wallet, Cashew)
  hooks/           # Theme, native back button, UPI SMS listener, recurring background
  plugins/upi-sms/ # Capacitor plugin (web stub + native bridge)
android/           # Capacitor Android project + UpiSms Java plugin
scripts/           # cap.sh, android-cli.sh, prepare-gh-pages.mjs
stitch_screens/    # Design references (HTML/PNG)
```

## Routes

| Path | Screen |
| --- | --- |
| `/landing` | Product landing page (standalone, no app chrome) |
| `/` | Dashboard |
| `/transactions` | Transaction list |
| `/transactions/:id` | Transaction detail / edit |
| `/stats` | Insights |
| `/add`, `/add-expense` | Quick add sheet |
| `/settings` | Preferences, categories, accounts |
| `/people` | People list, add person |
| `/people/:id` | One person’s totals, history, edit |
| `/settings/budgets` | Multi-budget rules |
| `/settings/recurring` | Recurring payment rules |
| `/settings/extraction-rules` | SMS parsing rules (Android) |
| `/settings/csv` | CSV import & export |
| `/settings/backup` | Full JSON backup & restore |
| `/settings/sync` | Google Drive sync |
| `/settings/lock` | App lock |
| `/goals` | Savings goals |
| `/loans` | Loans and EMIs |
| `/calendar` | Bill calendar and reminders |
| `/reports` | Monthly report (`?month=yyyy-mm-dd`) |
| `/reports/year/:year` | Year in review |
| `/trends` | Trends and charts |

### Deep links (Quick Add)

Prefill or automate entry via query parameters:

```
/add?amount=500&type=expense&merchant=Zomato&categoryId=food&accountId=checking
```

Supported params include `amount`, `type` (`expense` \| `income` \| `transfer`), `merchant` / `note`, `categoryId`, `accountId`, `fromAccountId`, `toAccountId`, `personId`, `paymentMethod`, `refundOf` (id of the original expense), and `refundKind` (`refund` \| `repayment`).

## Google Drive sync setup

Sync keeps one file in the app's hidden Drive folder (`drive.appdata` scope: the app can't see the person's other files). Each device remembers what the data looked like at its last sync, so it can tell its own changes, the other devices' changes and deletions apart. A device with no transactions yet takes everything from Drive. Code: `src/lib/sync/`, `android/.../GoogleDrivePlugin.java`.

Google needs a free Cloud project once:

1. In [Google Cloud Console](https://console.cloud.google.com/) create a project and enable the **Google Drive API**.
2. **OAuth consent screen** (Google Auth Platform → Branding / Audience): app name SpendIt, user type External, add the scope `https://www.googleapis.com/auth/drive.appdata`. While the app is in Testing, add your Google account under **Test users**.
3. **Android** (Clients → Create client → Android): package `com.spendt.app` and the SHA-1 of the key that signs the APK. Get it with `keytool -list -v -keystore <your.keystore> -alias <alias>` (and the debug key at `~/.android/debug.keystore`, password `android`, for debug builds). Create one client per key. Android needs no client id in the code.
4. **Web** (Clients → Create client → Web application): add `https://praneth2580.github.io` and `http://localhost:5173` as Authorized JavaScript origins. Put the client id in `.env.local` as `VITE_GOOGLE_CLIENT_ID=...` for local builds, and in the repo's Actions variable `GOOGLE_CLIENT_ID` for GitHub Pages.

Without a web client id the browser version hides the Connect button. iOS isn't supported yet.

## Data & privacy

All financial data lives in **IndexedDB** on the device. Nothing is sent to a server unless you turn on Google Drive sync. Export CSV or JSON backups anytime. Receipt photos stay on the device and in JSON backups; they aren't synced. Clearing app data in Settings wipes the local database and re-seeds default content.

Supported currencies: **USD**, **EUR**, **GBP**, **INR**.

## License

Private project — see repository owner for usage terms.
