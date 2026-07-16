import clsx from 'clsx';
import { Link } from 'react-router-dom';
import Logo from '../components/Logo';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { useTheme } from '../hooks/useTheme';
import { resolveTheme } from '../lib/theme';

const LIVE_DEMO = 'https://praneth2580.github.io/SpendIt';

type Feature = {
  icon: string;
  title: string;
  pitch: string;
  detail: string;
};

const CORE_FEATURES: Feature[] = [
  {
    icon: 'bolt',
    title: 'Log spending in seconds',
    pitch: 'Two taps. That is all it takes.',
    detail:
      'Quick Add puts the amount front and center with instant keyboard focus. Pick a category, hit save, and move on with your day. No bloated forms, no friction.',
  },
  {
    icon: 'dashboard',
    title: 'A dashboard that actually helps',
    pitch: 'See your money at a glance — not buried in menus.',
    detail:
      'Total net worth, monthly budget progress, category breakdown, and your five most recent transactions — all on one screen. Income and expense buttons are right there when you need them.',
  },
  {
    icon: 'receipt_long',
    title: 'Full transaction history',
    pitch: 'Every rupee, dollar, or euro — searchable and filterable.',
    detail:
      'Scroll through income, expenses, and transfers. Filter by category, account, date range, and type. Tap any row to edit amount, merchant, date, or re-categorize later.',
  },
  {
    icon: 'insights',
    title: 'Insights that drive better decisions',
    pitch: 'Know where your money went — and where it is going.',
    detail:
      'Monthly spend, income, net savings, and budget remaining. Compare this month vs. last month. See your top category and a visual breakdown across every budget-enabled category.',
  },
];

const POWER_FEATURES: Feature[] = [
  {
    icon: 'account_balance_wallet',
    title: 'Flexible multi-budget system',
    pitch: 'One monthly cap is not enough? Neither is one app.',
    detail:
      'Create weekly, biweekly, monthly, quarterly, yearly, or custom-day budgets. Scope each to specific categories and accounts, include or exclude transfers, enable rollover, and pause rules without deleting them.',
  },
  {
    icon: 'sms',
    title: 'UPI & bank SMS auto-import (Android)',
    pitch: 'Your phone already knows what you spent. Let Spendt listen.',
    detail:
      'On the native Android app, Spendt reads debit and credit SMS from Indian banks and UPI apps. Confirm each transaction or auto-apply — your choice. Custom extraction rules match sender, body patterns, and set default category, account, and notes.',
  },
  {
    icon: 'event_repeat',
    title: 'Recurring payments on autopilot',
    pitch: 'Rent, Netflix, salary — set once, forget forever.',
    detail:
      'Daily, weekly, or monthly rules generate transactions when they become due. Smart matching avoids duplicates. Configure how aggressively recurring imports should match existing entries.',
  },
  {
    icon: 'upload_file',
    title: 'CSV import & export',
    pitch: 'Switching apps should not mean starting over.',
    detail:
      'Auto-detect exports from Ivy Wallet, Cashew, or Spendt itself. Preview rows before import, skip duplicates, and optionally pull in accounts and categories. Export your full ledger anytime.',
  },
  {
    icon: 'backup',
    title: 'Full backup & restore',
    pitch: 'Your data is yours — portable and recoverable.',
    detail:
      'Export the entire local database to a JSON snapshot. Restore on a new phone or after a reset. No cloud account required.',
  },
  {
    icon: 'link',
    title: 'Automation & deep links',
    pitch: 'Built for power users who automate everything.',
    detail:
      'Open Quick Add with prefilled amount, merchant, category, and account via URL parameters. Pair with MacroDroid, Tasker, or Shortcuts for SMS-to-expense pipelines. PWA shortcuts and share-target support included.',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Install in one tap',
    body: 'Add Spendt to your home screen as a PWA, or install the Android APK. No sign-up wall. No email verification. Open and go.',
  },
  {
    step: '02',
    title: 'Set up your world',
    body: 'Create categories with icons and colors. Add checking, savings, credit, and cash accounts. Set your monthly budget or build granular budget rules.',
  },
  {
    step: '03',
    title: 'Capture every transaction',
    body: 'Tap Quick Add, let SMS import do the work, or schedule recurring rules. Refine details later — capture first, organize second.',
  },
  {
    step: '04',
    title: 'Stay in control',
    body: 'Watch dashboards and insights update in real time. Export CSV backups before a phone upgrade. Your data never leaves your device unless you choose to move it.',
  },
];

const FAQ = [
  {
    q: 'Is Spendt really free?',
    a: 'Yes. No subscription, no in-app purchases, no ads. It is a personal finance tool you run locally on your own device.',
  },
  {
    q: 'Does my data go to a server?',
    a: 'No. Everything lives in IndexedDB on your phone or browser. There is no backend, no analytics pipeline, and no account system tracking your spending.',
  },
  {
    q: 'Can I use it offline?',
    a: 'Absolutely. Spendt is a full PWA with offline caching. Log expenses on a flight, in a basement, or anywhere without signal.',
  },
  {
    q: 'I already use Ivy Wallet or Cashew. Can I migrate?',
    a: 'Yes. Go to Settings → CSV tools, upload your export, and Spendt auto-detects the format. Preview before you commit.',
  },
  {
    q: 'Does SMS import work on iPhone or in the browser?',
    a: 'SMS import is Android-native only — it requires the Capacitor app and SMS permission. The browser PWA and iOS builds use manual entry, CSV import, and deep links instead.',
  },
  {
    q: 'What currencies are supported?',
    a: 'USD, EUR, GBP, and INR out of the box. Amounts format correctly across the dashboard, transactions, and exports.',
  },
];

function FeatureCard({ icon, title, pitch, detail }: Feature) {
  return (
    <Card className="h-full">
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-brand/25 bg-brand-muted">
        <span className="material-symbols-outlined text-brand text-[22px]">{icon}</span>
      </div>
      <h3 className="text-fg font-semibold text-[17px] mt-4">{title}</h3>
      <p className="text-brand text-[14px] font-medium mt-1">{pitch}</p>
      <p className="text-muted text-[14px] leading-relaxed mt-3">{detail}</p>
    </Card>
  );
}

function StatPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-surface-2 px-4 py-3 text-center">
      <div className="text-fg font-bold text-[20px] tabular-nums">{value}</div>
      <div className="text-muted text-[12px] mt-0.5">{label}</div>
    </div>
  );
}

const themeOptions = [
  { value: 'light' as const, label: 'Light', icon: 'light_mode' },
  { value: 'dark' as const, label: 'Dark', icon: 'dark_mode' },
  { value: 'system' as const, label: 'Auto', icon: 'routine' },
];

function LandingThemeControl() {
  const { theme, setTheme } = useTheme();
  const resolvedTheme = resolveTheme(theme);

  return (
    <div className="flex items-center gap-2 rounded-2xl border border-border bg-surface/90 p-1 shadow-card backdrop-blur-sm">
      <div className="hidden sm:flex flex-col px-2">
        <span className="text-[10px] font-semibold uppercase tracking-[0.16em] text-subtle">
          Theme
        </span>
        <span className="text-[11px] font-medium text-muted">
          {theme === 'system' ? `Auto · ${resolvedTheme}` : theme}
        </span>
      </div>
      <div className="flex items-center gap-1">
        {themeOptions.map((option) => {
          const active = theme === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => setTheme(option.value)}
              className={clsx(
                'flex h-10 w-10 items-center justify-center rounded-xl transition-all',
                active
                  ? 'bg-brand text-brand-fg shadow-brand'
                  : 'text-muted hover:bg-surface-2 hover:text-fg',
              )}
              aria-label={`Switch to ${option.label.toLowerCase()} theme`}
              aria-pressed={active}
              title={option.label}
            >
              <span className="material-symbols-outlined text-[18px]">{option.icon}</span>
            </button>
          );
        })}
      </div>
    </div>
  );
}

export default function Landing() {
  return (
    <div className="relative min-h-screen bg-app text-fg overflow-x-hidden">
      <div className="pointer-events-none fixed inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-40 left-1/2 h-96 w-96 -translate-x-1/2 rounded-full bg-brand/12 blur-[120px]" />
        <div className="absolute top-1/3 -right-20 h-80 w-80 rounded-full bg-accent-violet/10 blur-[100px]" />
        <div className="absolute bottom-0 left-0 h-72 w-72 rounded-full bg-success/8 blur-[90px]" />
      </div>

      <header className="sticky top-0 z-50 border-b border-border bg-app/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 md:gap-4 md:px-8">
          <Logo size="sm" subtitle="Spendt" />
          <div className="flex items-center gap-2 sm:gap-3">
            <LandingThemeControl />
            <Button to="/" variant="secondary" size="sm">
              Open app
            </Button>
            <Button
              size="sm"
              onClick={() => window.open(LIVE_DEMO, '_blank', 'noopener,noreferrer')}
            >
              Live demo
            </Button>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pt-12 pb-16 md:px-8 md:pt-20 md:pb-24">
          <div className="max-w-3xl animate-fade-in">
            <p className="section-label text-brand">Personal finance, reimagined for speed</p>
            <h1 className="text-display font-bold text-fg mt-4 tracking-tight">
              Track every expense before you forget it.
            </h1>
            <p className="text-muted text-[18px] md:text-[20px] leading-relaxed mt-6 max-w-2xl">
              Spendt is a fast, minimalist money manager that lives on your device — not in the
              cloud. Log spending in seconds, automate UPI SMS imports on Android, set smart
              budgets, and see exactly where your money goes. No accounts. No ads. No nonsense.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 mt-8">
              <Button to="/add" size="lg">
                <span className="material-symbols-outlined text-[20px]">add</span>
                Start tracking free
              </Button>
              <Button to="/" variant="secondary" size="lg">
                <span className="material-symbols-outlined text-[20px]">dashboard</span>
                Go to dashboard
              </Button>
            </div>
            <p className="text-subtle text-[13px] mt-4">
              Works in browser, installs as a PWA, and ships as a native Android app.
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-12 max-w-3xl">
            <StatPill label="Tap target" value="2–3" />
            <StatPill label="Data stored" value="100% local" />
            <StatPill label="Backend" value="Zero" />
            <StatPill label="Currencies" value="4" />
          </div>
        </section>

        {/* Problem */}
        <section className="mx-auto max-w-6xl px-4 py-16 md:px-8 border-t border-border">
          <div className="grid md:grid-cols-2 gap-10 items-center">
            <div>
              <p className="section-label">The problem</p>
              <h2 className="text-h1 font-semibold text-fg mt-3">
                Most finance apps make you work harder than your money does.
              </h2>
            </div>
            <div className="flex flex-col gap-4 text-muted text-[15px] leading-relaxed">
              <p>
                You swipe your card, get a UPI notification, and promise yourself you will log it
                later. Later never comes. By month-end you are guessing where ₹12,000 went.
              </p>
              <p>
                Traditional apps demand sign-ups, sync delays, cluttered dashboards, and
                subscription fees — all to tell you what you already suspect: you spent too much on
                food delivery.
              </p>
              <p className="text-fg font-medium">
                Spendt flips the script: capture first, organize later, automate when possible,
                and keep every record on your device.
              </p>
            </div>
          </div>
        </section>

        {/* Philosophy */}
        <section className="mx-auto max-w-6xl px-4 py-16 md:px-8">
          <Card variant="gradient" padding="lg">
            <p className="section-label">Why Spendt wins</p>
            <h2 className="text-h1 font-semibold text-fg mt-3 max-w-2xl">
              Built for people who value speed, privacy, and control.
            </h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-8">
              {[
                {
                  icon: 'speed',
                  title: 'Instant over feature-rich',
                  body: 'Every screen loads fast. Every action completes in one gesture.',
                },
                {
                  icon: 'touch_app',
                  title: 'Capture first',
                  body: 'Log the expense now. Fix the category tonight. No guilt, no backlog.',
                },
                {
                  icon: 'smart_toy',
                  title: 'Automation-friendly',
                  body: 'SMS listeners, deep links, and recurring rules do the boring work.',
                },
                {
                  icon: 'shield',
                  title: 'Privacy by design',
                  body: 'IndexedDB on-device storage. Your bank data never touches our servers — because there are none.',
                },
              ].map((item) => (
                <div key={item.title}>
                  <span className="material-symbols-outlined text-brand text-[24px]">{item.icon}</span>
                  <h3 className="text-fg font-semibold mt-3">{item.title}</h3>
                  <p className="text-muted text-[14px] leading-relaxed mt-2">{item.body}</p>
                </div>
              ))}
            </div>
          </Card>
        </section>

        {/* Core features */}
        <section className="mx-auto max-w-6xl px-4 py-16 md:px-8">
          <p className="section-label">Core experience</p>
          <h2 className="text-h1 font-semibold text-fg mt-3">Everything you need. Nothing you do not.</h2>
          <p className="text-muted text-[15px] mt-3 max-w-2xl">
            The daily loop — add, review, understand — is tuned to under three seconds per entry.
          </p>
          <div className="grid md:grid-cols-2 gap-4 mt-10">
            {CORE_FEATURES.map((f) => (
              <FeatureCard key={f.title} {...f} />
            ))}
          </div>
        </section>

        {/* Power features */}
        <section className="mx-auto max-w-6xl px-4 py-16 md:px-8 border-t border-border">
          <p className="section-label">Power features</p>
          <h2 className="text-h1 font-semibold text-fg mt-3">
            Serious tooling for people who take money seriously.
          </h2>
          <p className="text-muted text-[15px] mt-3 max-w-2xl">
            Budgets, automation, imports, and backups — the features that turn a tracker into a
            system.
          </p>
          <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4 mt-10">
            {POWER_FEATURES.map((f) => (
              <FeatureCard key={f.title} {...f} />
            ))}
          </div>
        </section>

        {/* Android SMS spotlight */}
        <section className="mx-auto max-w-6xl px-4 py-16 md:px-8">
          <Card padding="lg" className="overflow-hidden relative">
            <div className="absolute top-0 right-0 h-48 w-48 rounded-full bg-brand/15 blur-3xl pointer-events-none" />
            <div className="relative grid lg:grid-cols-2 gap-10 items-center">
              <div>
                <p className="section-label">Android exclusive</p>
                <h2 className="text-h1 font-semibold text-fg mt-3">
                  UPI SMS import — India&apos;s killer feature.
                </h2>
                <p className="text-muted text-[15px] leading-relaxed mt-4">
                  Every UPI debit generates an SMS. Spendt&apos;s custom Capacitor plugin reads
                  those messages on your Android device, parses amount and merchant, and either
                  opens a confirmation sheet or saves automatically.
                </p>
                <ul className="flex flex-col gap-3 mt-6 text-[14px]">
                  {[
                    'Pre-built templates for common Indian bank & UPI formats',
                    'Extraction rules: match sender, body regex, set defaults',
                    'Choose confirm-before-save or fully automatic import',
                    'Prompt for category, account, or note when rules are unsure',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2 text-muted">
                      <span className="material-symbols-outlined text-success text-[18px] shrink-0 mt-0.5">
                        check_circle
                      </span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-border bg-surface-2 p-5 font-mono text-[12px] leading-relaxed text-subtle">
                <p className="text-muted text-[11px] uppercase tracking-widest mb-3">Example flow</p>
                <p>
                  <span className="text-brand">SMS received</span>
                  <br />
                  Rs.450.00 debited from A/c **1234
                  <br />
                  UPI/AMAZON PAY/merchant@upi
                </p>
                <p className="mt-4">
                  <span className="text-success">→</span> Rule matches &quot;UPI debit&quot;
                  <br />
                  <span className="text-success">→</span> Category: Shopping
                  <br />
                  <span className="text-success">→</span> Account: HDFC Checking
                  <br />
                  <span className="text-success">→</span> Saved in 0.8s
                </p>
              </div>
            </div>
          </Card>
        </section>

        {/* How it works */}
        <section className="mx-auto max-w-6xl px-4 py-16 md:px-8 border-t border-border">
          <p className="section-label">How it works</p>
          <h2 className="text-h1 font-semibold text-fg mt-3">From zero to full control in four steps.</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-10">
            {STEPS.map((s) => (
              <Card key={s.step} className="relative">
                <span className="text-brand font-bold text-[28px] tabular-nums opacity-40">{s.step}</span>
                <h3 className="text-fg font-semibold mt-2">{s.title}</h3>
                <p className="text-muted text-[14px] leading-relaxed mt-2">{s.body}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* Who it's for */}
        <section className="mx-auto max-w-6xl px-4 py-16 md:px-8">
          <p className="section-label">Perfect for</p>
          <h2 className="text-h1 font-semibold text-fg mt-3">If this sounds like you, Spendt was built for you.</h2>
          <div className="grid md:grid-cols-3 gap-4 mt-10">
            {[
              {
                icon: 'person',
                title: 'Busy professionals',
                body: 'You earn well but lose track of small daily spends. You want clarity without a finance degree.',
              },
              {
                icon: 'family_restroom',
                title: 'Household budgeters',
                body: 'Groceries, rent, utilities, kids — multiple budgets across categories and accounts, one view.',
              },
              {
                icon: 'code',
                title: 'Automation nerds',
                body: 'You already run MacroDroid or Tasker. Spendt speaks your language with deep links and SMS hooks.',
              },
            ].map((persona) => (
              <Card key={persona.title}>
                <span className="material-symbols-outlined text-brand text-[28px]">{persona.icon}</span>
                <h3 className="text-fg font-semibold mt-4">{persona.title}</h3>
                <p className="text-muted text-[14px] leading-relaxed mt-2">{persona.body}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* Privacy */}
        <section className="mx-auto max-w-6xl px-4 py-16 md:px-8 border-t border-border">
          <Card variant="gradient" padding="lg">
            <div className="flex flex-col md:flex-row md:items-center gap-8">
              <div className="flex-1">
                <p className="section-label">Privacy & data</p>
                <h2 className="text-h1 font-semibold text-fg mt-3">
                  Your finances are nobody else&apos;s business.
                </h2>
                <p className="text-muted text-[15px] leading-relaxed mt-4">
                  Spendt stores everything in IndexedDB on your device. No login, no cloud sync, no
                  third-party analytics. Export JSON backups or CSV files whenever you want. Clear
                  the database in Settings and you are back to a clean slate. You own your data —
                  fully, permanently, without asking permission.
                </p>
              </div>
              <div className="shrink-0 grid grid-cols-2 gap-3">
                {[
                  { icon: 'lock', label: 'No server' },
                  { icon: 'cloud_off', label: 'Offline-ready' },
                  { icon: 'download', label: 'Export anytime' },
                  { icon: 'delete_forever', label: 'Full wipe' },
                ].map((badge) => (
                  <div
                    key={badge.label}
                    className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-surface/60 px-4 py-4"
                  >
                    <span className="material-symbols-outlined text-brand text-[24px]">{badge.icon}</span>
                    <span className="text-fg text-[12px] font-medium text-center">{badge.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </section>

        {/* Tech */}
        <section className="mx-auto max-w-6xl px-4 py-16 md:px-8">
          <p className="section-label">Under the hood</p>
          <h2 className="text-h1 font-semibold text-fg mt-3">Modern tech. No compromises.</h2>
          <p className="text-muted text-[15px] mt-3 max-w-2xl">
            React 19, TypeScript, Tailwind CSS, Redux Toolkit, IndexedDB, Vite 8, and Capacitor 8 —
            a stack chosen for speed, reliability, and a native-feeling PWA experience on any
            device.
          </p>
          <div className="flex flex-wrap gap-2 mt-8">
            {[
              'React 19',
              'TypeScript',
              'Tailwind CSS',
              'Redux Toolkit',
              'IndexedDB',
              'Vite 8',
              'PWA',
              'Capacitor 8',
              'Android SMS plugin',
            ].map((tag) => (
              <span
                key={tag}
                className="chip border border-border bg-surface-2 text-muted"
              >
                {tag}
              </span>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-6xl px-4 py-16 md:px-8 border-t border-border">
          <p className="section-label">FAQ</p>
          <h2 className="text-h1 font-semibold text-fg mt-3">Questions? We have answers.</h2>
          <div className="flex flex-col gap-4 mt-10 max-w-3xl">
            {FAQ.map((item) => (
              <Card key={item.q} padding="md">
                <h3 className="text-fg font-semibold text-[15px]">{item.q}</h3>
                <p className="text-muted text-[14px] leading-relaxed mt-2">{item.a}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* Final CTA */}
        <section className="mx-auto max-w-6xl px-4 py-20 md:px-8">
          <Card variant="gradient" padding="lg" className="text-center">
            <Logo size="md" className="justify-center" />
            <h2 className="text-h1 font-semibold text-fg mt-6">
              Stop guessing. Start knowing.
            </h2>
            <p className="text-muted text-[16px] mt-3 max-w-xl mx-auto leading-relaxed">
              Spendt is free, private, and ready in seconds. Open the app, log your first expense,
              and feel the difference of a finance tool that respects your time.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
              <Button to="/add" size="lg">
                <span className="material-symbols-outlined text-[20px]">rocket_launch</span>
                Get started now
              </Button>
              <Button
                variant="secondary"
                size="lg"
                onClick={() => window.open(LIVE_DEMO, '_blank', 'noopener,noreferrer')}
              >
                <span className="material-symbols-outlined text-[20px]">open_in_new</span>
                Try live demo
              </Button>
            </div>
          </Card>
        </section>
      </main>

      <footer className="relative z-10 border-t border-border bg-surface/50">
        <div className="mx-auto max-w-6xl px-4 py-8 md:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-subtle text-[13px]">
            © {new Date().getFullYear()} Spendt — fast, local, yours.
          </p>
          <div className="flex items-center gap-4 text-[13px]">
            <Link to="/" className="text-brand font-medium hover:underline">
              Dashboard
            </Link>
            <Link to="/settings" className="text-muted hover:text-fg transition-colors">
              Settings
            </Link>
            <a
              href={LIVE_DEMO}
              target="_blank"
              rel="noreferrer"
              className="text-muted hover:text-fg transition-colors"
            >
              Live demo
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
