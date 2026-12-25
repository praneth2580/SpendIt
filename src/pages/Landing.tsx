import clsx from 'clsx';
import { Link } from 'react-router-dom';
import Logo from '../components/Logo';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { useTheme } from '../hooks/useTheme';
import { resolveTheme } from '../lib/theme';

const REPO = 'https://github.com/praneth2580/SpendIt';
/** Always the newest release, as long as each release names its file the same */
const DOWNLOAD_APK = `${REPO}/releases/latest/download/SpendIt-release.apk`;
const RELEASES = `${REPO}/releases`;
const PRIVACY = 'https://praneth2580.github.io/SpendIt/privacy.html';

type Feature = {
  icon: string;
  title: string;
  detail: string;
};

const FEATURE_GROUPS: { title: string; intro: string; features: Feature[] }[] = [
  {
    title: 'Capture',
    intro: 'Getting it written down is the hard part, so SpendIt does most of it for you.',
    features: [
      {
        icon: 'sms',
        title: 'Bank texts become entries',
        detail:
          'On Android, payments from UPI and bank texts are added by themselves, on the right bank account, with the name and category you gave that payee last time.',
      },
      {
        icon: 'bolt',
        title: 'Add in two taps',
        detail:
          'The amount pad opens first, your usual payees are one tap away, and "Dinner #goa" saves the name and a tag at once.',
      },
      {
        icon: 'photo_camera',
        title: 'Notes, tags and receipts',
        detail: 'Add a note, tag a trip, or snap the receipt. One search box finds any of it, even by amount.',
      },
      {
        icon: 'notifications_active',
        title: 'Sort it from the notification',
        detail: 'Pick the category straight from the payment notification, without opening the app.',
      },
    ],
  },
  {
    title: 'Understand',
    intro: 'Know where the money went, and where this month is heading.',
    features: [
      {
        icon: 'summarize',
        title: 'Monthly report and year in review',
        detail:
          'Categories against last month and your usual, biggest expenses, new merchants and budget results. Save either as a PDF.',
      },
      {
        icon: 'monitoring',
        title: 'Trends',
        detail: 'Money in and out, spending by category and net worth over a year, plus the days and times you spend most.',
      },
      {
        icon: 'lightbulb',
        title: 'Worth a look',
        detail:
          'An end-of-month forecast against your budget, categories running high, and payments far bigger than usual.',
      },
      {
        icon: 'group',
        title: 'Shared costs',
        detail: 'Split a bill, see who owes what, settle up, and send a friendly WhatsApp reminder yourself.',
      },
    ],
  },
  {
    title: 'Plan',
    intro: 'Budgets that fit how you are paid, and the bills you can see coming.',
    features: [
      {
        icon: 'account_balance_wallet',
        title: 'Budgets your way',
        detail:
          'Monthly, weekly or custom budgets by category and account, with rollover. Start the month on payday if you like.',
      },
      {
        icon: 'calendar_month',
        title: 'Bill calendar',
        detail: 'Recurring payments, card bills and EMIs by day, with a reminder before each one is due.',
      },
      {
        icon: 'savings',
        title: 'Savings goals',
        detail: 'Set a target and a date, and see how much to put aside each month to make it.',
      },
      {
        icon: 'trending_up',
        title: 'Investments',
        detail:
          'Mutual funds and SIPs with daily NAVs from AMFI, stocks, FDs, RDs, PPF, EPF, NPS and gold, with your returns a year.',
      },
      {
        icon: 'real_estate_agent',
        title: 'Loans and EMIs',
        detail: 'What is still owed, the interest so far, EMIs left and the end date, worked out for you.',
      },
    ],
  },
];

const STEPS = [
  {
    step: '1',
    title: 'Download the app',
    body: 'Tap Download for Android. If your phone asks, allow installing from your browser, then open the file.',
  },
  {
    step: '2',
    title: 'Add your accounts',
    body: 'Pick your banks from the list. Turn on bank text import and payments start arriving on their own.',
  },
  {
    step: '3',
    title: 'Set a budget',
    body: 'One monthly amount is enough to start. Home then shows what you can spend per day.',
  },
  {
    step: '4',
    title: 'Keep a copy',
    body: 'Backups are on from the start. Turn on Sync to keep every phone the same through one file in your Google Drive.',
  },
];

const FAQ = [
  {
    q: 'Is it free?',
    a: 'Yes. No subscription, no in-app purchases and no ads.',
  },
  {
    q: 'Where is my data kept?',
    a: 'On your phone. SpendIt has no accounts and no servers of its own, so your spending never reaches anyone else. Bank texts are read on the phone and never uploaded.',
  },
  {
    q: 'Will I lose everything if I uninstall it or change phones?',
    a: 'No. Turn on Sync and your data lives in a file in your Google Drive too: on a new phone, join that file and everything comes back. Automatic backups also go to the Documents/SpendIt folder, which stays when the app is uninstalled.',
  },
  {
    q: 'Does it work on iPhone or a computer?',
    a: 'There is a web version you can open in any browser and add to your home screen. Reading bank texts works only in the Android app.',
  },
  {
    q: 'Why does Android warn me when I install it?',
    a: 'SpendIt is installed from its download page rather than the Play Store, so Android asks you to allow it once. Download it only from this page or the GitHub releases page.',
  },
  {
    q: 'Can I bring my data from another app?',
    a: 'Yes. Import a CSV export from Ivy Wallet or Cashew, or from SpendIt itself, in Settings → Import and export.',
  },
];

/** A button-styled link to a page outside the app. */
function OutLink({
  href,
  icon,
  children,
  variant = 'primary',
  className,
}: {
  href: string;
  icon: string;
  children: React.ReactNode;
  variant?: 'primary' | 'secondary';
  className?: string;
}) {
  return (
    <a
      href={href}
      target={href.startsWith('http') && !href.endsWith('.apk') ? '_blank' : undefined}
      rel="noreferrer"
      className={clsx(
        'inline-flex h-12 items-center justify-center gap-2 rounded-xl px-5 text-[16px] font-semibold transition-[transform,opacity,background-color] active:scale-[0.98]',
        variant === 'primary'
          ? 'bg-brand text-brand-fg hover:opacity-90'
          : 'bg-surface-2 text-fg border border-border hover:bg-elevated',
        className,
      )}
    >
      <span aria-hidden="true" className="material-symbols-outlined text-[20px]">{icon}</span>
      {children}
    </a>
  );
}

function FeatureCard({ icon, title, detail }: Feature) {
  return (
    <Card className="h-full">
      <div className="flex h-11 w-11 items-center justify-center rounded-2xl border border-brand/25 bg-brand-muted">
        <span aria-hidden="true" className="material-symbols-outlined text-brand text-[22px]">{icon}</span>
      </div>
      <h3 className="text-fg font-semibold text-[17px] mt-4">{title}</h3>
      <p className="text-muted text-[15px] leading-relaxed mt-2">{detail}</p>
    </Card>
  );
}

function StatPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-2xl border border-border bg-surface-2 px-4 py-3 text-center">
      <div className="text-fg font-bold text-[20px] tabular-nums">{value}</div>
      <div className="text-muted text-[13px] mt-0.5">{label}</div>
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
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">{option.icon}</span>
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
      <header className="sticky top-0 z-50 border-b border-border bg-app/80 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 md:gap-4 md:px-8">
          <Logo size="sm" subtitle="SpendIt" />
          <div className="flex items-center gap-2 sm:gap-3">
            <div className="hidden md:block">
              <LandingThemeControl />
            </div>
            <Button to="/" size="sm" variant="secondary">
              Open in browser
            </Button>
            <a
              href={DOWNLOAD_APK}
              className="hidden sm:inline-flex h-10 items-center gap-1.5 rounded-xl bg-brand px-3.5 text-[14px] font-semibold text-brand-fg hover:opacity-90"
            >
              <span aria-hidden="true" className="material-symbols-outlined text-[18px]">android</span>
              Download
            </a>
          </div>
        </div>
      </header>

      <main className="relative z-10">
        {/* Hero */}
        <section className="mx-auto max-w-6xl px-4 pt-12 pb-16 md:px-8 md:pt-20 md:pb-24">
          <div className="max-w-3xl animate-fade-in">
            <h1 className="text-display font-bold text-fg tracking-tight">
              Know where your money goes, without typing it all in.
            </h1>
            <p className="text-muted text-[18px] md:text-[20px] leading-relaxed mt-6 max-w-2xl">
              SpendIt turns your bank and UPI texts into expenses, shows what you can still spend
              today, and reports where the month went. It keeps everything on your phone: no
              account, no ads, no servers.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 mt-8">
              <OutLink href={DOWNLOAD_APK} icon="android">
                Download for Android
              </OutLink>
              <Button to="/" variant="secondary" size="lg">
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]">open_in_browser</span>
                Open in browser
              </Button>
            </div>
            <p className="text-subtle text-[14px] mt-4">
              Free. Android 7 and later. Older versions and release notes on{' '}
              <a href={RELEASES} target="_blank" rel="noreferrer" className="text-brand hover:underline">
                GitHub
              </a>
              .
            </p>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mt-12 max-w-3xl">
            <StatPill label="Taps to add" value="2" />
            <StatPill label="Kept on your phone" value="100%" />
            <StatPill label="Accounts to create" value="0" />
            <StatPill label="Price" value="Free" />
          </div>
        </section>

        {/* Problem */}
        <section className="mx-auto max-w-6xl px-4 py-16 md:px-8 border-t border-border">
          <div className="grid md:grid-cols-2 gap-10 items-center">
            <h2 className="text-h1 font-semibold text-fg">
              Most money apps ask you to do the bookkeeping.
            </h2>
            <div className="flex flex-col gap-4 text-muted text-[16px] leading-relaxed">
              <p>
                You pay by UPI, get a text, and mean to log it later. Later never comes, and by
                the end of the month you are guessing where ₹12,000 went.
              </p>
              <p className="text-fg font-medium">
                SpendIt reads the text for you, remembers what each payee is, and shows the month
                as it happens, so the only thing left is deciding what to do about it.
              </p>
            </div>
          </div>
        </section>

        {/* Features */}
        {FEATURE_GROUPS.map((group, i) => (
          <section
            key={group.title}
            className={clsx('mx-auto max-w-6xl px-4 py-16 md:px-8', i > 0 && 'border-t border-border')}
          >
            <p className="text-brand text-[14px] font-semibold uppercase tracking-[0.14em]">{group.title}</p>
            <h2 className="text-h1 font-semibold text-fg mt-2 max-w-2xl">{group.intro}</h2>
            <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-10">
              {group.features.map((f) => (
                <FeatureCard key={f.title} {...f} />
              ))}
            </div>
          </section>
        ))}

        {/* Bank texts */}
        <section className="mx-auto max-w-6xl px-4 py-16 md:px-8">
          <Card padding="lg" className="overflow-hidden relative">
            <div className="absolute top-0 right-0 h-48 w-48 rounded-full bg-brand/15 blur-3xl pointer-events-none" />
            <div className="relative grid lg:grid-cols-2 gap-10 items-center">
              <div>
                <h2 className="text-h1 font-semibold text-fg">Your bank already writes it down.</h2>
                <p className="text-muted text-[16px] leading-relaxed mt-4">
                  Every UPI payment sends a text. SpendIt reads it on your phone, finds the amount,
                  payee and bank, and adds the expense, or asks you first if you prefer.
                </p>
                <ul className="flex flex-col gap-3 mt-6 text-[15px]">
                  {[
                    'Works with the texts of well-known Indian banks and UPI apps',
                    'Lands on the right account, credit card or savings',
                    'Card bills, ATM cash and your own transfers aren’t counted as spending',
                    'Rename a payee once and it’s remembered',
                  ].map((item) => (
                    <li key={item} className="flex items-start gap-2 text-muted">
                      <span aria-hidden="true" className="material-symbols-outlined text-success text-[18px] shrink-0 mt-0.5">
                        check_circle
                      </span>
                      {item}
                    </li>
                  ))}
                </ul>
              </div>
              <div className="rounded-2xl border border-border bg-surface-2 p-5 font-mono text-[13px] leading-relaxed text-subtle">
                <p className="text-muted text-[11px] uppercase tracking-widest mb-3">Example</p>
                <p>
                  <span className="text-brand">Text from HDFC Bank</span>
                  <br />
                  Rs.450.00 debited from A/c **1234
                  <br />
                  to VPA swiggy@upi
                </p>
                <p className="mt-4">
                  <span className="text-success">→</span> Swiggy, Food & Dining
                  <br />
                  <span className="text-success">→</span> HDFC Bank account
                  <br />
                  <span className="text-success">→</span> ₹450 off today’s spending
                </p>
              </div>
            </div>
          </Card>
        </section>

        {/* Privacy and backups */}
        <section className="mx-auto max-w-6xl px-4 py-16 md:px-8 border-t border-border">
          <Card padding="lg">
            <div className="flex flex-col md:flex-row md:items-center gap-8">
              <div className="flex-1">
                <h2 className="text-h1 font-semibold text-fg">Your money is nobody else’s business.</h2>
                <p className="text-muted text-[16px] leading-relaxed mt-4">
                  Everything stays on your phone, behind a PIN or your fingerprint if you like.
                  Backups are saved automatically to a folder that survives uninstalling, and you
                  can sync phones through a file in your own Google Drive. Nothing is sent to us, because there is no “us”
                  server to send it to.
                </p>
                <a
                  href={PRIVACY}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-block mt-4 text-brand text-[15px] font-semibold hover:underline"
                >
                  Read the privacy policy
                </a>
              </div>
              <div className="shrink-0 grid grid-cols-2 gap-3">
                {[
                  { icon: 'phone_android', label: 'On your phone' },
                  { icon: 'lock', label: 'App lock' },
                  { icon: 'backup', label: 'Automatic backups' },
                  { icon: 'cloud_off', label: 'Works offline' },
                ].map((badge) => (
                  <div
                    key={badge.label}
                    className="flex flex-col items-center gap-2 rounded-2xl border border-border bg-surface/60 px-4 py-4"
                  >
                    <span aria-hidden="true" className="material-symbols-outlined text-brand text-[24px]">{badge.icon}</span>
                    <span className="text-fg text-[13px] font-medium text-center">{badge.label}</span>
                  </div>
                ))}
              </div>
            </div>
          </Card>
        </section>

        {/* How to start */}
        <section className="mx-auto max-w-6xl px-4 py-16 md:px-8">
          <h2 className="text-h1 font-semibold text-fg">Up and running in five minutes.</h2>
          <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-4 mt-10">
            {STEPS.map((s) => (
              <Card key={s.step}>
                <span className="text-brand font-bold text-[28px] tabular-nums opacity-50">{s.step}</span>
                <h3 className="text-fg font-semibold mt-2">{s.title}</h3>
                <p className="text-muted text-[15px] leading-relaxed mt-2">{s.body}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* FAQ */}
        <section className="mx-auto max-w-6xl px-4 py-16 md:px-8 border-t border-border">
          <h2 className="text-h1 font-semibold text-fg">Questions</h2>
          <div className="flex flex-col gap-4 mt-10 max-w-3xl">
            {FAQ.map((item) => (
              <Card key={item.q} padding="md">
                <h3 className="text-fg font-semibold text-[16px]">{item.q}</h3>
                <p className="text-muted text-[15px] leading-relaxed mt-2">{item.a}</p>
              </Card>
            ))}
          </div>
        </section>

        {/* Final call */}
        <section className="mx-auto max-w-6xl px-4 py-20 md:px-8">
          <Card padding="lg" className="text-center">
            <Logo size="md" className="justify-center" />
            <h2 className="text-h1 font-semibold text-fg mt-6">Stop guessing. Start knowing.</h2>
            <p className="text-muted text-[16px] mt-3 max-w-xl mx-auto leading-relaxed">
              Free, private, and ready in a minute.
            </p>
            <div className="flex flex-col sm:flex-row gap-3 justify-center mt-8">
              <OutLink href={DOWNLOAD_APK} icon="android">
                Download for Android
              </OutLink>
              <Button to="/" variant="secondary" size="lg">
                <span aria-hidden="true" className="material-symbols-outlined text-[20px]">open_in_browser</span>
                Open in browser
              </Button>
            </div>
          </Card>
        </section>
      </main>

      <footer className="relative z-10 border-t border-border bg-surface/50">
        <div className="mx-auto max-w-6xl px-4 py-8 md:px-8 flex flex-col sm:flex-row items-center justify-between gap-4">
          <p className="text-subtle text-[14px]">© {new Date().getFullYear()} SpendIt</p>
          <div className="flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-[14px]">
            <Link to="/" className="text-brand font-medium hover:underline">
              Open app
            </Link>
            <a href={PRIVACY} target="_blank" rel="noreferrer" className="text-muted hover:text-fg">
              Privacy policy
            </a>
            <a href={RELEASES} target="_blank" rel="noreferrer" className="text-muted hover:text-fg">
              Releases
            </a>
            <a href={REPO} target="_blank" rel="noreferrer" className="text-muted hover:text-fg">
              Source code
            </a>
          </div>
        </div>
      </footer>
    </div>
  );
}
