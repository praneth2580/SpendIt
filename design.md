# Design Document – SpendIt (PWA Budget Manager)

## 1. Overview

SpendIt is a mobile-first Progressive Web App (PWA) for ultra-fast personal expense tracking.

It is designed for speed, automation, and minimal interaction, allowing users to log expenses in seconds or auto-fill entries via deep links (e.g., MacroDroid triggers).

All data is stored on the device in IndexedDB, so there is no backend. It runs as an installable PWA and as an Android/iOS app (Capacitor).

---

## 2. Product Philosophy

### 2.1 Instant Over Feature-Rich

SpendIt prioritizes speed over complexity. Every interaction should feel immediate.

### 2.2 Capture First, Organize Later

Users should be able to log expenses instantly and refine details afterward.

### 2.3 Automation-Friendly

Designed to integrate with external triggers (SMS → MacroDroid → deep link).

### 2.4 App-Like Experience

Must feel like a native mobile app despite being a PWA.

---

## 3. Navigation Structure

* `/` → Dashboard
* `/add` → Quick Add
* `/transactions` → History
* `/stats` → Insights
* `/people` → People and what they owe
* `/settings` → Accounts, categories, budgets, recurring payments, SMS rules, CSV, backup

The full route list is in the README.

---

## 4. Core Features

### 4.1 Quick Add (Primary Interaction)

* Large, auto-focused amount input
* One-tap category selection
* Minimal optional fields (note, type)
* Prominent Save CTA
* Optimized for 2–3 tap completion

Supports deep links:

* `/add?amount=500&merchant=Zomato&mode=quick&auto=true`

---

### 4.2 Dashboard

* Current balance (primary focus)
* Monthly spend summary
* Recent transactions
* Category previews
* Floating Action Button (FAB)

---

### 4.3 Transactions

* Clean, scrollable list
* Each item shows:

  * amount
  * category
  * note/merchant
  * date
* Filters:

  * category
  * date range

---

### 4.4 Insights

* Monthly spending trend
* Category breakdown
* Minimal charts (no clutter)

---

## 5. Data Model

Types live in `src/store/types.ts`. IndexedDB stores (`src/lib/db.ts`):

* transactions: expense, income or transfer, with optional category, account, person, payment method, refund links, splits and shares
* accounts: type, starting balance, optional bank (`src/lib/banks.ts`)
* categories, budgets, recurring rules, people, extraction rules (SMS), settings

Account balances, category totals and the month summary are recalculated from transactions; they are never edited directly.

---

## 6. Automation Flow

### Android SMS import (built in)

* `UpiSmsReceiver.java` reads bank/UPI texts and `PaymentSms.java` parses them
* Messages wait in a queue until the app picks them up (`src/lib/smsImport.ts`)
* The bank is found from the sender id or the text, and the payment goes to that bank's account
* Extraction rules and earlier corrections fill in the name and category

### External Trigger (MacroDroid)

* Detect SMS
* Extract amount + merchant
* Open deep link:
  `/add?amount=500&merchant=Zomato&auto=true`

### App Behavior

* Parse query params
* Prefill form
* If `auto=true`:

  * Option A: Auto-save silently
  * Option B: Show confirm UI (recommended)

---

## 7. UI/UX Guidelines

### 7.1 Visual Design

* Dark mode default
* High contrast for readability
* Accent color for actions (e.g., electric blue or neon green)
* Rounded corners, soft elevation

### 7.2 Layout Principles

* Bottom-heavy interaction zones
* Large touch targets
* Minimal text, strong visual hierarchy

### 7.3 Interaction Design

* Instant transitions
* Subtle animations
* No blocking loaders
* Optimistic UI updates

---

## 8. Quick Add UX (Critical Flow)

### Default Mode

* Open `/add`
* Focus on amount input
* Keyboard visible immediately

### Quick Mode (`mode=quick`)

* Minimal UI
* Category row visible
* Save action always accessible

### Auto Mode (`auto=true`)

* Prefill data
* Trigger:

  * Auto-save OR
  * Confirm bottom sheet

---

## 9. PWA Capabilities

* Installable on home screen
* Multiple entry points via deep links:

  * Main app
  * Quick Add shortcut
* Offline caching

---

## 10. Edge Cases

* No internet:

  * Nothing changes: all data is local

* Duplicate SMS entries:

  * Deduplicate using timestamp + amount

* Invalid deep links:

  * Fallback to manual entry

---

## 11. Performance Goals

* App load < 2s on mobile
* Add transaction < 1s interaction time
* Smooth 60fps scrolling

---

## 12. Tech Stack

* Vite + React + TypeScript + Tailwind CSS
* Redux Toolkit (state)
* IndexedDB via `idb` (storage)
* Capacitor (Android/iOS), with custom Java plugins for SMS, backups, widgets and alarms
* vite-plugin-pwa

---

## 13. Future Enhancements

* Smart category detection (AI)
* Budget alerts
* Live sync between devices (today: backup files in Documents/SpendIt, copied by a folder sync app)

---

## 14. Experience Goal

SpendIt should feel like:

* A reflex, not a task
* Faster than opening your notes app
* Invisible until needed

Logging an expense should take less effort than remembering it.
