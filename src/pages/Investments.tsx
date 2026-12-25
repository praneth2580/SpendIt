import { useEffect, useMemo, useState } from 'react';
import clsx from 'clsx';
import { v4 as uuidv4 } from 'uuid';
import BottomSheet from '../components/BottomSheet';
import ConfirmDialog from '../components/ConfirmDialog';
import EmptyState from '../components/EmptyState';
import PageHeader from '../components/PageHeader';
import Button from '../components/ui/Button';
import Card from '../components/ui/Card';
import { refreshNavs } from '../hooks/useInvestmentUpdates';
import { SERIES_COLORS } from '../lib/chartColors';
import { formatCurrency } from '../lib/format';
import {
  currentValue,
  getPerformance,
  investedAmount,
  KIND_INFO,
  KIND_ORDER,
  maturityValue,
  totalUnits,
} from '../lib/investments';
import { parseDay, toDay } from '../lib/loans';
import { canFetchNav, getSchemes, searchSchemes, type Scheme } from '../lib/nav';
import { addMonths } from '../lib/recurring';
import {
  removeInvestment,
  upsertInvestment,
  upsertRecurringRule,
  type InvestmentUpsert,
} from '../store/appSlice';
import { useAppDispatch, useAppSelector } from '../store/hooks';
import type { Investment, InvestmentKind, RecurringRule } from '../store/types';

const shortDate = (day: string) => parseDay(day).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
const percent = (share: number) => `${share >= 0 ? '+' : '−'}${Math.abs(share * 100).toFixed(1)}%`;
const num = (text: string) => {
  const value = Number.parseFloat(text);
  return Number.isFinite(value) ? value : undefined;
};

function useMoney() {
  const currency = useAppSelector((s) => s.app.settings.currency);
  return (value: number, digits = 0) => formatCurrency(value, currency, { maximumFractionDigits: digits });
}

/** "Units 152.4 · NAV ₹95.64 on 24 Dec", "Matures 25 Dec 2027", "Balance as of 1 Apr" */
function describe(investment: Investment, money: (v: number, d?: number) => string): string {
  const { kind } = investment;
  if (kind === 'mutual_fund' || kind === 'stock') {
    const units = totalUnits(investment);
    const price = investment.price
      ? ` · ${kind === 'stock' ? 'price' : 'NAV'} ${money(investment.price, 2)}${investment.priceDate ? ` on ${shortDate(investment.priceDate)}` : ''}`
      : '';
    return `${Number(units.toFixed(3))} ${kind === 'stock' ? 'shares' : 'units'}${price}`;
  }
  if ((kind === 'fd' || kind === 'rd') && investment.maturityDate) {
    return `${investment.rate ?? 0}% · matures ${shortDate(investment.maturityDate)}`;
  }
  if (investment.balanceDate) return `Balance as of ${shortDate(investment.balanceDate)}`;
  return KIND_INFO[kind].label;
}

export default function Investments() {
  const { investments } = useAppSelector((s) => s.app);
  const money = useMoney();
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const perf = useMemo(() => getPerformance(investments), [investments]);
  const byKind = KIND_ORDER.map((kind) => ({
    kind,
    items: investments.filter((i) => i.kind === kind),
  })).filter((group) => group.items.length > 0);
  const kindValues = byKind.map((group) => ({
    kind: group.kind,
    value: group.items.reduce((sum, i) => sum + currentValue(i), 0),
  }));
  const hasFunds = investments.some((i) => i.kind === 'mutual_fund' && i.schemeCode);
  const latestNav = investments
    .filter((i) => i.kind === 'mutual_fund' && i.priceDate)
    .map((i) => i.priceDate!)
    .sort()
    .at(-1);
  const opened = investments.find((i) => i.id === open);

  const refresh = async () => {
    setRefreshing(true);
    setProblem(null);
    try {
      await refreshNavs(true);
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Couldn’t update NAVs.');
    } finally {
      setRefreshing(false);
    }
  };

  return (
    <div className="flex flex-col gap-6">
      <PageHeader
        title="Investments"
        back={{ to: '/', label: 'Back to home' }}
        actions={
          <Button size="sm" onClick={() => setAdding(true)}>
            Add
          </Button>
        }
      />

      {investments.length === 0 ? (
        <Card>
          <EmptyState
            icon="trending_up"
            title="No investments yet"
            description="Add mutual funds and SIPs, stocks, FDs, RDs, PPF, EPF, NPS or gold to see everything you own in one place."
          />
          <div className="flex justify-center pb-4">
            <Button onClick={() => setAdding(true)}>Add an investment</Button>
          </div>
        </Card>
      ) : (
        <>
          <Card padding="none" className="p-5">
            <p className="text-muted text-[16px]">Worth now</p>
            <p className="text-[2.5rem] leading-tight font-semibold text-fg tabular-nums">{money(perf.value)}</p>
            <p className={clsx('text-[15px] font-medium tabular-nums', perf.gain >= 0 ? 'text-success' : 'text-danger')}>
              {perf.gain >= 0 ? '+' : '−'}
              {money(Math.abs(perf.gain))}
              {perf.gainShare !== undefined ? ` (${percent(perf.gainShare)})` : ''}
            </p>
            <dl className="mt-5 pt-4 border-t border-border grid grid-cols-2 gap-3">
              <div>
                <dt className="text-muted text-[14px]">Put in</dt>
                <dd className="text-fg text-[1.125rem] font-semibold tabular-nums">{money(perf.invested)}</dd>
              </div>
              <div>
                <dt className="text-muted text-[14px]">Return a year</dt>
                <dd className="text-fg text-[1.125rem] font-semibold tabular-nums">
                  {perf.annualReturn === undefined ? '—' : percent(perf.annualReturn)}
                </dd>
              </div>
            </dl>
            {kindValues.length > 1 ? (
              <div className="mt-5">
                <div className="flex h-3 overflow-hidden rounded-full" aria-hidden="true">
                  {kindValues.map((k, i) => (
                    <span
                      key={k.kind}
                      style={{ width: `${(k.value / Math.max(1, perf.value)) * 100}%`, background: SERIES_COLORS[i % SERIES_COLORS.length] }}
                    />
                  ))}
                </div>
                <ul className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-[13px] text-muted">
                  {kindValues.map((k, i) => (
                    <li key={k.kind} className="flex items-center gap-1.5">
                      <span aria-hidden="true" className="h-2.5 w-2.5 rounded-sm" style={{ background: SERIES_COLORS[i % SERIES_COLORS.length] }} />
                      {KIND_INFO[k.kind].plural} {Math.round((k.value / Math.max(1, perf.value)) * 100)}%
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
            {hasFunds ? (
              <div className="mt-4 flex items-center justify-between gap-3 text-[14px]">
                <span className="text-muted">
                  {canFetchNav()
                    ? latestNav
                      ? `NAVs from AMFI, ${shortDate(latestNav)}`
                      : 'NAVs come from AMFI'
                    : 'Live NAVs update in the Android app'}
                </span>
                {canFetchNav() ? (
                  <button
                    type="button"
                    onClick={() => void refresh()}
                    disabled={refreshing}
                    className="py-1 text-brand font-semibold disabled:opacity-50"
                  >
                    {refreshing ? 'Updating…' : 'Update'}
                  </button>
                ) : null}
              </div>
            ) : null}
            {problem ? <p role="alert" className="text-danger text-[14px] mt-2">{problem}</p> : null}
          </Card>

          {byKind.map((group) => (
            <section key={group.kind}>
              <h2 className="text-h2 font-semibold text-fg px-1 mb-2">{KIND_INFO[group.kind].plural}</h2>
              <Card padding="none" className="p-2">
                <ul>
                  {group.items.map((investment) => {
                    const value = currentValue(investment);
                    const invested = investedAmount(investment);
                    const share = invested > 0 ? (value - invested) / invested : undefined;
                    return (
                      <li key={investment.id}>
                        <button
                          type="button"
                          onClick={() => setOpen(investment.id)}
                          className="flex w-full items-center gap-3 rounded-xl px-2 py-3 text-left hover:bg-surface-2"
                        >
                          <span aria-hidden="true" className="material-symbols-outlined text-[22px] text-muted">
                            {KIND_INFO[investment.kind].icon}
                          </span>
                          <span className="min-w-0 flex-1">
                            <span className="block text-fg text-[16px] font-medium truncate">{investment.name}</span>
                            <span className="block text-muted text-[13px] truncate">
                              {investment.monthly?.active ? `${money(investment.monthly.amount)} a month · ` : ''}
                              {describe(investment, money)}
                            </span>
                          </span>
                          <span className="shrink-0 text-right">
                            <span className="block text-fg text-[16px] font-semibold tabular-nums">{money(value)}</span>
                            {share !== undefined ? (
                              <span className={clsx('block text-[13px] tabular-nums', share >= 0 ? 'text-success' : 'text-danger')}>
                                {percent(share)}
                              </span>
                            ) : null}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </Card>
            </section>
          ))}
          <p className="text-muted text-[13px] px-1 -mt-3">
            Values are estimates: fund units from SIPs use the latest NAV until you correct them from
            your statement, and deposits assume interest compounded every quarter.
          </p>
        </>
      )}

      <BottomSheet open={adding} title="Add investment" onClose={() => setAdding(false)}>
        {adding ? <AddInvestment onDone={() => setAdding(false)} /> : null}
      </BottomSheet>

      <BottomSheet open={opened !== undefined} title={opened?.name ?? ''} onClose={() => setOpen(null)}>
        {opened ? <InvestmentDetail key={opened.id} investment={opened} onClose={() => setOpen(null)} /> : null}
      </BottomSheet>
    </div>
  );
}

const field = 'flex flex-col gap-2';
const label = 'text-fg text-[14px] font-medium';

function NumberField({
  id,
  text,
  value,
  onChange,
  placeholder,
  hint,
}: {
  id: string;
  text: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
}) {
  return (
    <div className={field}>
      <label htmlFor={id} className={label}>
        {text}
      </label>
      <input
        id={id}
        type="number"
        inputMode="decimal"
        min="0"
        step="any"
        value={value}
        placeholder={placeholder}
        onChange={(event) => onChange(event.target.value)}
        className="input-field"
      />
      {hint ? <p className="text-muted text-[13px]">{hint}</p> : null}
    </div>
  );
}

function DateField({ id, text, value, onChange }: { id: string; text: string; value: string; onChange: (value: string) => void }) {
  return (
    <div className={field}>
      <label htmlFor={id} className={label}>
        {text}
      </label>
      <input id={id} type="date" value={value} onChange={(event) => onChange(event.target.value)} className="input-field" />
    </div>
  );
}

/** Creates the monthly transfer that records each instalment, and returns its id. */
async function addMonthlyTransfer(
  dispatch: ReturnType<typeof useAppDispatch>,
  rules: RecurringRule[],
  options: { name: string; amount: number; accountId: string; firstDate: string; endDate?: string },
): Promise<string | undefined> {
  const first = parseDay(options.firstDate);
  let next = first;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  // Earlier instalments were paid before SpendIt knew; they are in the amount invested.
  while (next < today) next = addMonths(next, 1, first.getDate());
  next.setHours(10, 0, 0, 0);
  const before = new Set(rules.map((r) => r.id));
  const updated: RecurringRule[] = await dispatch(
    upsertRecurringRule({
      name: options.name,
      amount: options.amount,
      type: 'transfer',
      fromAccountId: options.accountId,
      cadence: 'monthly',
      interval: 1,
      startDate: options.firstDate,
      nextRunAt: next.toISOString(),
      endDate: options.endDate,
      active: true,
    }),
  ).unwrap();
  return updated.find((r) => !before.has(r.id))?.id;
}

function AddInvestment({ onDone }: { onDone: () => void }) {
  const [kind, setKind] = useState<InvestmentKind | null>(null);
  if (!kind) {
    return (
      <div className="grid grid-cols-3 gap-2 px-4 pb-4">
        {KIND_ORDER.map((k) => (
          <button
            key={k}
            type="button"
            onClick={() => setKind(k)}
            className="flex min-h-[5rem] flex-col items-center justify-center gap-1.5 rounded-2xl border border-border bg-surface-2 px-2 text-center text-[14px] font-medium text-fg hover:bg-elevated"
          >
            <span aria-hidden="true" className="material-symbols-outlined text-[24px] text-brand">{KIND_INFO[k].icon}</span>
            {KIND_INFO[k].label}
          </button>
        ))}
      </div>
    );
  }
  return <InvestmentForm kind={kind} onBack={() => setKind(null)} onDone={onDone} />;
}

function FundSearch({ onPick }: { onPick: (scheme: Scheme) => void }) {
  const [query, setQuery] = useState('');
  const [schemes, setSchemes] = useState<Scheme[] | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  useEffect(() => {
    let live = true;
    getSchemes()
      .then(({ schemes: list }) => {
        if (live) setSchemes(list);
      })
      .catch((error: unknown) => {
        if (live) setProblem(error instanceof Error ? error.message : 'Couldn’t load funds.');
      });
    return () => {
      live = false;
    };
  }, []);

  const results = schemes && query.trim().length >= 3 ? searchSchemes(schemes, query) : [];

  return (
    <div className={field}>
      <label htmlFor="fund-search" className={label}>
        Fund
      </label>
      <input
        id="fund-search"
        type="search"
        value={query}
        onChange={(event) => setQuery(event.target.value)}
        placeholder="e.g. parag parikh flexi direct growth"
        className="input-field"
        autoComplete="off"
      />
      {problem ? (
        <p className="text-danger text-[13px]">{problem}</p>
      ) : !schemes ? (
        <p className="text-muted text-[13px]">Getting today’s fund list from AMFI…</p>
      ) : query.trim().length < 3 ? (
        <p className="text-muted text-[13px]">Type at least 3 letters. Add “direct” and “growth” to narrow it down.</p>
      ) : results.length === 0 ? (
        <p className="text-muted text-[13px]">No fund matches. Try fewer words.</p>
      ) : (
        <ul className="max-h-64 overflow-y-auto rounded-xl border border-border">
          {results.map((scheme) => (
            <li key={scheme.code}>
              <button
                type="button"
                onClick={() => onPick(scheme)}
                className="flex w-full items-baseline justify-between gap-3 border-b border-border px-3 py-2.5 text-left last:border-0 hover:bg-surface-2"
              >
                <span className="min-w-0 text-[14px] text-fg">{scheme.name}</span>
                <span className="shrink-0 text-[13px] text-muted tabular-nums">₹{scheme.nav}</span>
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function InvestmentForm({ kind, onBack, onDone }: { kind: InvestmentKind; onBack: () => void; onDone: () => void }) {
  const dispatch = useAppDispatch();
  const { accounts, recurringRules } = useAppSelector((s) => s.app);
  const today = toDay(new Date());
  const [scheme, setScheme] = useState<Scheme | null>(null);
  const [name, setName] = useState('');
  const [amount, setAmount] = useState('');
  const [units, setUnits] = useState('');
  const [price, setPrice] = useState('');
  const [since, setSince] = useState(today);
  const [rate, setRate] = useState('');
  const [maturity, setMaturity] = useState('');
  const [balance, setBalance] = useState('');
  const [monthlyOn, setMonthlyOn] = useState(kind === 'rd');
  const [monthlyAmount, setMonthlyAmount] = useState('');
  const [accountId, setAccountId] = useState(accounts.find((a) => a.type !== 'credit' && a.type !== 'cash')?.id ?? accounts[0]?.id ?? '');
  const [firstDate, setFirstDate] = useState(today);
  const [recordFromAccount, setRecordFromAccount] = useState(true);
  const [saving, setSaving] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const fundOnWeb = kind === 'mutual_fund' && !canFetchNav();
  const units_ = kind === 'mutual_fund' || kind === 'stock';
  const deposit = kind === 'fd' || kind === 'rd';
  const balanceKind = !units_ && !deposit;
  const monthlyLabel = kind === 'mutual_fund' ? 'SIP' : kind === 'rd' ? 'Monthly instalment' : 'Regular monthly payment';
  const finalName = kind === 'mutual_fund' && scheme ? scheme.name : name.trim();

  const valid = (() => {
    if (!finalName) return false;
    if (kind === 'rd') return Boolean(num(monthlyAmount) && num(rate) !== undefined && maturity && firstDate);
    if (kind === 'fd') return Boolean(num(amount) && num(rate) !== undefined && maturity && since);
    if (units_) return Boolean(num(amount) !== undefined && (num(units) || num(price) || scheme) && (!monthlyOn || num(monthlyAmount)));
    return num(balance) !== undefined || num(amount) !== undefined;
  })();

  const save = async (event: React.FormEvent) => {
    event.preventDefault();
    if (!valid) return;
    setSaving(true);
    setProblem(null);
    try {
      const invested = num(amount) ?? 0;
      const currentPrice = scheme?.nav ?? num(price);
      let holdingUnits = num(units);
      // Without units from a statement, work them out from today's NAV or price.
      if (units_ && holdingUnits === undefined && currentPrice) holdingUnits = invested / currentPrice;
      const lots =
        kind === 'rd'
          ? []
          : invested > 0 || (holdingUnits ?? 0) > 0
            ? [
                {
                  id: uuidv4(),
                  date: since,
                  amount: invested,
                  units: units_ ? Math.round((holdingUnits ?? 0) * 1000) / 1000 : undefined,
                  estimated: units_ && num(units) === undefined ? true : undefined,
                },
              ]
            : [];

      let monthly: Investment['monthly'];
      const instalment = num(monthlyAmount);
      if ((monthlyOn || kind === 'rd') && instalment) {
        monthly = { amount: instalment, accountId: recordFromAccount ? accountId : '', active: true };
        if (recordFromAccount && accountId) {
          monthly.recurringRuleId = await addMonthlyTransfer(dispatch, recurringRules, {
            name: `${kind === 'mutual_fund' ? 'SIP' : KIND_INFO[kind].label}: ${finalName}`,
            amount: instalment,
            accountId,
            firstDate,
            endDate: kind === 'rd' ? maturity : undefined,
          });
        }
      }

      const payload: InvestmentUpsert = {
        kind,
        name: finalName,
        schemeCode: scheme?.code,
        lots,
        price: units_ ? currentPrice : undefined,
        priceDate: scheme?.date ?? (units_ && currentPrice ? today : undefined),
        balance: balanceKind ? (num(balance) ?? invested) : undefined,
        balanceDate: balanceKind ? today : undefined,
        rate: deposit ? num(rate) : undefined,
        startDate: kind === 'rd' ? firstDate : kind === 'fd' ? since : undefined,
        maturityDate: deposit ? maturity : undefined,
        monthly,
      };
      await dispatch(upsertInvestment(payload)).unwrap();
      onDone();
    } catch (error) {
      setProblem(error instanceof Error ? error.message : 'Couldn’t save.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save} className="flex flex-col gap-4 px-4 pb-4">
      <button type="button" onClick={onBack} className="-mt-1 flex items-center gap-1 self-start py-1 text-[14px] font-semibold text-brand">
        <span aria-hidden="true" className="material-symbols-outlined text-[18px]">arrow_back</span>
        {KIND_INFO[kind].label}
      </button>

      {kind === 'mutual_fund' && !fundOnWeb ? (
        scheme ? (
          <div className="rounded-xl border border-border bg-surface-2 p-3">
            <p className="text-fg text-[15px] font-medium">{scheme.name}</p>
            <p className="text-muted text-[13px]">
              NAV ₹{scheme.nav} on {shortDate(scheme.date)} ·{' '}
              <button type="button" onClick={() => setScheme(null)} className="text-brand font-semibold">
                Change
              </button>
            </p>
          </div>
        ) : (
          <FundSearch onPick={setScheme} />
        )
      ) : (
        <div className={field}>
          <label htmlFor="inv-name" className={label}>
            {kind === 'stock' ? 'Company or symbol' : kind === 'fd' || kind === 'rd' ? 'Bank' : 'Name'}
          </label>
          <input
            id="inv-name"
            value={name}
            onChange={(event) => setName(event.target.value)}
            placeholder={kind === 'stock' ? 'e.g. INFY' : kind === 'fd' ? 'e.g. SBI FD' : kind === 'gold' ? 'e.g. Sovereign gold bond' : ''}
            className="input-field"
          />
          {fundOnWeb ? <p className="text-muted text-[13px]">Fund search and live NAVs work in the Android app.</p> : null}
        </div>
      )}

      {units_ ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <NumberField id="inv-amount" text="Invested so far" value={amount} onChange={setAmount} />
            <NumberField
              id="inv-units"
              text={kind === 'stock' ? 'Shares' : 'Units held'}
              value={units}
              onChange={setUnits}
              placeholder={kind === 'mutual_fund' ? 'From your statement' : ''}
            />
          </div>
          {kind === 'stock' || fundOnWeb ? (
            <NumberField
              id="inv-price"
              text={kind === 'stock' ? 'Current share price' : 'Current NAV'}
              value={price}
              onChange={setPrice}
              hint="Update it now and then from the investment’s page."
            />
          ) : null}
          <DateField id="inv-since" text="Invested since" value={since} onChange={setSince} />
          {kind === 'mutual_fund' ? (
            <p className="-mt-2 text-muted text-[13px]">
              Your fund app or CAS statement shows the invested amount and units. Leave units empty to
              work them out from today’s NAV.
            </p>
          ) : null}
        </>
      ) : null}

      {kind === 'fd' ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <NumberField id="inv-amount" text="Amount" value={amount} onChange={setAmount} />
            <NumberField id="inv-rate" text="Interest, % a year" value={rate} onChange={setRate} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <DateField id="inv-since" text="Opened on" value={since} onChange={setSince} />
            <DateField id="inv-maturity" text="Matures on" value={maturity} onChange={setMaturity} />
          </div>
        </>
      ) : null}

      {kind === 'rd' ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <NumberField id="inv-monthly" text="Each month" value={monthlyAmount} onChange={setMonthlyAmount} />
            <NumberField id="inv-rate" text="Interest, % a year" value={rate} onChange={setRate} />
          </div>
          <div className="grid grid-cols-2 gap-3">
            <DateField id="inv-first" text="First instalment" value={firstDate} onChange={setFirstDate} />
            <DateField id="inv-maturity" text="Matures on" value={maturity} onChange={setMaturity} />
          </div>
        </>
      ) : null}

      {balanceKind ? (
        <>
          <div className="grid grid-cols-2 gap-3">
            <NumberField id="inv-balance" text="Balance now" value={balance} onChange={setBalance} />
            <NumberField
              id="inv-amount"
              text="Put in so far"
              value={amount}
              onChange={setAmount}
              placeholder="Optional"
              hint="For returns. Empty means the same as the balance."
            />
          </div>
          <DateField id="inv-since" text="Started on" value={since} onChange={setSince} />
        </>
      ) : null}

      {kind !== 'fd' && kind !== 'stock' ? (
        <div className="flex flex-col gap-3 rounded-xl border border-border p-3">
          {kind !== 'rd' ? (
            <label className="flex items-center gap-3">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 accent-brand"
                checked={monthlyOn}
                onChange={(event) => setMonthlyOn(event.target.checked)}
              />
              <span className="text-fg text-[16px] font-medium">{monthlyLabel}</span>
            </label>
          ) : null}
          {monthlyOn ? (
            <>
              {kind !== 'rd' ? (
                <div className="grid grid-cols-2 gap-3">
                  <NumberField id="inv-monthly" text="Each month" value={monthlyAmount} onChange={setMonthlyAmount} />
                  <DateField id="inv-first" text="On (day of month)" value={firstDate} onChange={setFirstDate} />
                </div>
              ) : null}
              <label className="flex items-start gap-3">
                <input
                  type="checkbox"
                  className="mt-0.5 h-5 w-5 shrink-0 accent-brand"
                  checked={recordFromAccount}
                  onChange={(event) => setRecordFromAccount(event.target.checked)}
                />
                <span>
                  <span className="block text-fg text-[15px] font-medium">Record it from an account</span>
                  <span className="block text-muted text-[13px]">
                    Adds a monthly transfer out of the account, not counted as spending
                    {kind === 'mutual_fund' ? ', and adds the units it bought' : ''}.
                  </span>
                </span>
              </label>
              {recordFromAccount ? (
                <select value={accountId} onChange={(event) => setAccountId(event.target.value)} className="input-field" aria-label="Paid from">
                  {accounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
                </select>
              ) : null}
            </>
          ) : null}
        </div>
      ) : null}

      {problem ? <p role="alert" className="text-danger text-[14px]">{problem}</p> : null}
      <Button type="submit" fullWidth disabled={saving || !valid}>
        {saving ? 'Saving…' : 'Add investment'}
      </Button>
    </form>
  );
}

function InvestmentDetail({ investment, onClose }: { investment: Investment; onClose: () => void }) {
  const dispatch = useAppDispatch();
  const money = useMoney();
  const recurringRules = useAppSelector((s) => s.app.recurringRules);
  const accounts = useAppSelector((s) => s.app.accounts);
  const [action, setAction] = useState<'buy' | 'sell' | 'price' | 'balance' | null>(null);
  const [amount, setAmount] = useState('');
  const [units, setUnits] = useState('');
  const [confirmDelete, setConfirmDelete] = useState(false);
  const perf = getPerformance([investment]);
  const rule = recurringRules.find((r) => r.id === investment.monthly?.recurringRuleId);
  const maturity = maturityValue(investment);
  const unitsKind = investment.kind === 'mutual_fund' || investment.kind === 'stock';
  const today = toDay(new Date());

  const save = (changes: Partial<Investment>) => dispatch(upsertInvestment({ ...investment, ...changes })).unwrap();

  const apply = async () => {
    const value = num(amount);
    const count = num(units);
    if (action === 'price' && value) await save({ price: value, priceDate: today });
    if (action === 'balance' && value !== undefined) await save({ balance: value, balanceDate: today });
    if ((action === 'buy' || action === 'sell') && value) {
      const sign = action === 'sell' ? -1 : 1;
      const lotUnits = unitsKind ? (count ?? (investment.price ? value / investment.price : 0)) * sign : undefined;
      await save({
        lots: [...investment.lots, { id: uuidv4(), date: today, amount: value * sign, units: lotUnits }].sort((a, b) =>
          a.date.localeCompare(b.date),
        ),
      });
    }
    setAction(null);
    setAmount('');
    setUnits('');
  };

  const toggleMonthly = async () => {
    if (!investment.monthly) return;
    const active = !investment.monthly.active;
    if (rule) await dispatch(upsertRecurringRule({ ...rule, active })).unwrap();
    await save({ monthly: { ...investment.monthly, active } });
  };

  const remove = async () => {
    if (rule?.active) await dispatch(upsertRecurringRule({ ...rule, active: false })).unwrap();
    await dispatch(removeInvestment(investment.id)).unwrap();
    onClose();
  };

  return (
    <div className="flex flex-col gap-4 px-4 pb-4">
      <dl className="grid grid-cols-2 gap-3 text-[14px]">
        <div>
          <dt className="text-muted">Worth now</dt>
          <dd className="text-fg text-[1.25rem] font-semibold tabular-nums">{money(perf.value)}</dd>
        </div>
        <div>
          <dt className="text-muted">Gain</dt>
          <dd className={clsx('text-[1.25rem] font-semibold tabular-nums', perf.gain >= 0 ? 'text-success' : 'text-danger')}>
            {perf.gain >= 0 ? '+' : '−'}
            {money(Math.abs(perf.gain))}
          </dd>
        </div>
        <div>
          <dt className="text-muted">Put in</dt>
          <dd className="text-fg font-medium tabular-nums">{money(perf.invested)}</dd>
        </div>
        <div>
          <dt className="text-muted">Return a year</dt>
          <dd className="text-fg font-medium tabular-nums">{perf.annualReturn === undefined ? '—' : percent(perf.annualReturn)}</dd>
        </div>
        {maturity !== undefined ? (
          <div className="col-span-2">
            <dt className="text-muted">At maturity, {shortDate(investment.maturityDate!)}</dt>
            <dd className="text-fg font-medium tabular-nums">{money(maturity)}</dd>
          </div>
        ) : null}
      </dl>
      <p className="text-muted text-[13px] -mt-2">{describe(investment, money)}</p>

      {investment.monthly ? (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-border p-3">
          <p className="text-[14px] text-fg">
            {money(investment.monthly.amount)} every month
            {accounts.find((a) => a.id === investment.monthly?.accountId)
              ? ` from ${accounts.find((a) => a.id === investment.monthly?.accountId)!.name}`
              : ''}
            {investment.monthly.active ? '' : ' · paused'}
          </p>
          {investment.kind !== 'rd' ? (
            <button type="button" onClick={() => void toggleMonthly()} className="shrink-0 py-1 text-[14px] font-semibold text-brand">
              {investment.monthly.active ? 'Pause' : 'Resume'}
            </button>
          ) : null}
        </div>
      ) : null}

      {action ? (
        <div className="flex flex-col gap-3 rounded-xl border border-border p-3">
          <NumberField
            id="act-amount"
            text={
              action === 'price'
                ? investment.kind === 'stock'
                  ? 'Share price today'
                  : 'NAV today'
                : action === 'balance'
                  ? 'Balance today'
                  : action === 'sell'
                    ? 'Amount received'
                    : 'Amount put in'
            }
            value={amount}
            onChange={setAmount}
          />
          {unitsKind && (action === 'buy' || action === 'sell') ? (
            <NumberField
              id="act-units"
              text={investment.kind === 'stock' ? 'Shares' : 'Units'}
              value={units}
              onChange={setUnits}
              placeholder={investment.price ? 'Empty: worked out from the latest price' : ''}
            />
          ) : null}
          <div className="flex gap-2">
            <Button variant="secondary" fullWidth onClick={() => setAction(null)}>
              Cancel
            </Button>
            <Button fullWidth disabled={!num(amount) && action !== 'balance'} onClick={() => void apply()}>
              Save
            </Button>
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-2 gap-2">
          {investment.kind !== 'rd' && investment.kind !== 'fd' ? (
            <Button variant="secondary" onClick={() => setAction('buy')}>
              {unitsKind ? 'Bought more' : 'Added money'}
            </Button>
          ) : null}
          {unitsKind ? (
            <Button variant="secondary" onClick={() => setAction('sell')}>
              Sold some
            </Button>
          ) : null}
          {investment.kind === 'stock' || (investment.kind === 'mutual_fund' && !investment.schemeCode) ? (
            <Button variant="secondary" onClick={() => setAction('price')}>
              Update price
            </Button>
          ) : null}
          {!unitsKind && investment.kind !== 'fd' && investment.kind !== 'rd' ? (
            <Button variant="secondary" onClick={() => setAction('balance')}>
              Update balance
            </Button>
          ) : null}
        </div>
      )}

      {investment.lots.length > 0 ? (
        <div>
          <p className="section-label mb-2">History</p>
          <ul className="flex flex-col text-[14px]">
            {[...investment.lots].reverse().map((lot) => (
              <li key={lot.id} className="flex items-center justify-between gap-3 border-t border-border py-2">
                <span className="text-muted">{shortDate(lot.date)}</span>
                <span className="text-fg tabular-nums">
                  {lot.amount >= 0 ? '' : '−'}
                  {money(Math.abs(lot.amount))}
                  {lot.units !== undefined
                    ? ` · ${Math.abs(lot.units)} ${investment.kind === 'stock' ? 'shares' : 'units'}${lot.estimated ? ' (est.)' : ''}`
                    : ''}
                </span>
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <Button variant="danger" onClick={() => setConfirmDelete(true)}>
        Delete investment
      </Button>
      <ConfirmDialog
        open={confirmDelete}
        title="Delete investment?"
        description={`“${investment.name}” will be removed${rule?.active ? ' and its monthly transfer turned off' : ''}. Transfers already recorded stay.`}
        confirmLabel="Delete"
        cancelLabel="Keep"
        onConfirm={() => void remove()}
        onClose={() => setConfirmDelete(false)}
      />
    </div>
  );
}
