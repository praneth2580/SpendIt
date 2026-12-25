# SpendIt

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
- **Category and merchant pages** — tap any category or place for 12 months of it, its average payment, related places or categories and the latest payments
- **How you paid** — each month's spending by UPI, card, bank transfer and cash, and by account
- **Monthly report** (Insights → Month) — any month's income, spending, savings rate, categories against last month and your usual, biggest expenses, top and new merchants, budget results and tags; saves as a PDF
- **Trends** (Insights → Trends) — net worth with investments and loans, money in and out, spending by category, and net worth over 6 or 12 months, plus the weekdays and times you spend most
- **Year in review** (Insights → Year) — a calendar year's totals, most expensive month, top categories and merchants, biggest expense and days without spending; saves as a PDF
- **Quick add** — fast expense/income/transfer entry; supports PWA shortcuts, share-target prefill, and deep links

### Budgets & organization

- **Multi-budget rules** — weekly, biweekly, monthly, quarterly, yearly, or custom-day limits; scope by category and account; optional rollover and transfer inclusion
- **Categories & accounts** — icons, colors, per-category monthly budgets, and starting balances from Settings
- **Recurring payments** — daily, weekly, or monthly rules that auto-generate transactions when due (on app open); repeat payments and price changes are pointed out
- **Month start day** — optionally run budgets, Home and Insights from payday to payday
- **Investments** — mutual funds and SIPs (searched by name, daily NAV from AMFI in the Android app), stocks, FDs, RDs, PPF, EPF, NPS and gold; current value, gain and yearly return (XIRR). A SIP or RD can record each instalment as a monthly transfer out of an account, and SIP instalments become units at the latest NAV
- **Savings goals** — a target and an optional date; progress from an account's balance or money added by hand, and how much to put aside each month
- **Loans & EMIs** — amount still owed, interest paid, EMIs left and the end date; optionally records each EMI as a recurring payment
- **Bill calendar** — recurring payments, card bills and EMIs by day, with reminders before they are due (Android)

### Import, export & backup

- **CSV tools** — import from Ivy Wallet, Cashew, or SpendIt exports (auto-detect); export transactions, accounts, and categories
- **Full backup & restore** — save everything, receipt photos included, to one JSON file and restore it on any device (replace-all)
- **Automatic backups (Android)** — on by default in `Documents/SpendIt`: `spendit-backup-latest.json`, updated within an hour of any change, plus a dated copy each day (last 10 kept). The files survive uninstalling, and a fresh install offers to restore one. Sync (below) keeps a copy in Google Drive

### Platform

- **Themes** — dark, light, or system preference
- **App lock** — a PIN when opening the app, with fingerprint or face unlock on Android; kept on the device only
- **PWA** — installable, offline-capable, auto-updating service worker
- **Android (native)** — optional UPI/bank SMS auto-import with configurable extraction rules (confirm or auto-apply); remembers your corrections, keeps card bills, ATM cash and own transfers out of spending, and shows card due dates; pick the category right on the payment's notification; the "Avl Bal" in bank texts sets the starting balance of accounts made from texts and flags any account that no longer matches the bank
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
  lib/importers/   # CSV adapters (SpendIt, Ivy Wallet, Cashew)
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
| `/stats` | Insights: `?view=month` (default, `&month=yyyy-mm-dd`), `trends`, `year` (`&year=2026`) |
| `/stats/category/:id`, `/stats/merchant/:key` | A year of one category or one merchant |
| `/add`, `/add-expense` | Quick add sheet |
| `/settings` | Preferences, categories, accounts |
| `/people` | People list, add person |
| `/people/:id` | One person’s totals, history, edit |
| `/settings/budgets` | Multi-budget rules |
| `/settings/recurring` | Recurring payment rules |
| `/settings/extraction-rules` | SMS parsing rules (Android) |
| `/settings/csv` | CSV import & export |
| `/settings/backup` | Full JSON backup & restore |
| `/settings/lock` | App lock |
| `/goals` | Savings goals |
| `/loans` | Loans and EMIs |
| `/investments` | Investments, SIPs and deposits |
| `/calendar` | Bill calendar and reminders |

### Deep links (Quick Add)

Prefill or automate entry via query parameters:

```
/add?amount=500&type=expense&merchant=Zomato&categoryId=food&accountId=checking
```

Supported params include `amount`, `type` (`expense` \| `income` \| `transfer`), `merchant` / `note`, `categoryId`, `accountId`, `fromAccountId`, `toAccountId`, `personId`, `paymentMethod`, `refundOf` (id of the original expense), and `refundKind` (`refund` \| `repayment`).

## Moving data between devices

There is no server and no Google sign-in. **Sync** (Settings → Sync, Android) uses one file the person picks once with Android's file picker, usually in Google Drive: the Drive app's document provider stores it and carries it between phones, and SpendIt keeps read/write access to that one file (`SyncFilePlugin.java`). Each phone stamps every record with the time it last changed; a sync reads the file, keeps the newest version of each record (deletions included, remembered for 180 days), and writes the result back (`src/lib/cloudSync/`). A phone with no transactions takes everything from the file, so joining also restores after a reinstall. Receipt photos and SMS settings stay per phone.

Backup files are the other way: the Android app writes `Documents/SpendIt/spendit-backup-latest.json` (plus a dated copy a day), and any device restores one in Settings → Backup and restore, replacing everything on it.

## Data & privacy

All financial data lives in **IndexedDB** on the device. Nothing is sent to a server; the only download is AMFI's public NAV list, when you track mutual funds. Sync writes one file the person chooses, usually in their Google Drive; the app never signs in anywhere. Export CSV or JSON backups anytime; receipt photos are included in JSON backups. Uninstalling the Android app deletes its data, but not the backups in `Documents/SpendIt`. Clearing app data in Settings wipes the local database and re-seeds default content.

Supported currencies: **USD**, **EUR**, **GBP**, **INR**.

## License

Private project — see repository owner for usage terms.
