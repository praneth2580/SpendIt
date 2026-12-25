export type TransactionType = 'expense' | 'income' | 'transfer';

/** A saved person who sends or receives money. */
export interface Person {
  id: string;
  name: string;
  /** Nicknames, legal names or spellings, used in search */
  aliases?: string[];
}

export type NewPerson = Omit<Person, 'id'>;

/** How the money moved, separate from which account it landed in. */
export type PaymentMethod = 'cash' | 'upi' | 'bank' | 'card' | 'cheque' | 'other';

/** refund = a seller gave money back; repayment = a person paid back their share */
export type RefundKind = 'refund' | 'repayment';

/** Part of a refund (income) that pays back one earlier expense. */
export interface RefundLink {
  transactionId: string;
  /** Positive; may be less than both the refund and the original */
  amount: number;
}

export interface Transaction {
  id: string;
  merchant: string;
  createdAt: string;
  /**
   * Signed for expense/income (expense < 0, income > 0).
   * Positive for transfers (moved amount).
   */
  amount: number;
  icon: string;
  iconColor: 'white' | 'primary' | 'secondary' | 'tertiary';
  categoryId?: string;
  /** Used for expense/income. Transfers use fromAccountId/toAccountId. */
  accountId?: string;
  type: TransactionType;
  /** Transfers only */
  fromAccountId?: string;
  /** Transfers only */
  toAccountId?: string;
  /** Set when generated from a recurring rule */
  recurringRuleId?: string;
  /** Who sent the money (income) or received it (expense). Not used for transfers. */
  personId?: string;
  /** Income only: earlier expenses this money refunds. Any unlinked part is normal income. */
  refundLinks?: RefundLink[];
  /** Set with refundLinks; missing means refund */
  refundKind?: RefundKind;
  /** Not used for transfers */
  paymentMethod?: PaymentMethod;
  /** A payment message found to be about this entry, which was added another way */
  smsId?: string;
  /** Name in the bank's message, before any change. Payments to it later use the same details. */
  smsName?: string;
  /** When the name, category or person of a message payment was last changed by hand */
  correctedAt?: string;
  /** Expense only: parts in other categories. `categoryId` gets the rest. */
  splits?: CategorySplit[];
  /** Expense only: what others owe you for it */
  shares?: PersonShare[];
  /** Expense only: this person paid and you owe them `amount`, so no account is used */
  paidById?: string;
  /** Transfer only: you paid `personId` back. There is no account it goes to. */
  settlesDebt?: boolean;
  /** Two entries with the same id cancel out what two people owed each other. No account. */
  offsetId?: string;
  /** Free text, separate from the name */
  note?: string;
  /** Lower case, without "#", e.g. "goa-trip" */
  tags?: string[];
  /** Income only: this is the person's salary */
  salary?: boolean;
}

/** Money put aside for a goal by hand, or taken back out when negative. */
export interface GoalContribution {
  id: string;
  /** yyyy-mm-dd */
  date: string;
  amount: number;
}

export interface Goal {
  id: string;
  name: string;
  target: number;
  /** yyyy-mm-dd */
  targetDate?: string;
  /** Progress is this account's balance. Without one, contributions count. */
  accountId?: string;
  contributions?: GoalContribution[];
  icon: string;
  createdAt: string;
}

export type InvestmentKind =
  | 'mutual_fund'
  | 'stock'
  | 'fd'
  | 'rd'
  | 'ppf'
  | 'epf'
  | 'nps'
  | 'gold'
  | 'other';

/** Money put in (amount > 0) or taken out (amount < 0), with units for funds and shares. */
export interface InvestmentLot {
  id: string;
  /** yyyy-mm-dd */
  date: string;
  amount: number;
  /** Funds and shares: units bought (> 0) or sold (< 0) */
  units?: number;
  /** The transaction that paid for it, e.g. a SIP instalment */
  transactionId?: string;
  /** Units worked out from the latest NAV rather than the statement */
  estimated?: boolean;
}

/** A fixed amount put in every month, recorded as a transfer out of an account. */
export interface MonthlyContribution {
  amount: number;
  accountId: string;
  /** The recurring transfer that records each instalment */
  recurringRuleId?: string;
  active: boolean;
}

export interface Investment {
  id: string;
  kind: InvestmentKind;
  name: string;
  /** Mutual funds: AMFI scheme code, for the daily NAV */
  schemeCode?: string;
  lots: InvestmentLot[];
  /** Latest NAV or share price */
  price?: number;
  /** yyyy-mm-dd of `price` */
  priceDate?: string;
  /** PPF, EPF, NPS, gold, other: balance from the latest statement */
  balance?: number;
  /** yyyy-mm-dd of `balance`; money added after it counts on top */
  balanceDate?: string;
  /** FD and RD: percent a year */
  rate?: number;
  /** FD and RD: yyyy-mm-dd */
  startDate?: string;
  maturityDate?: string;
  /** SIP, RD instalment, or regular PPF/NPS payment */
  monthly?: MonthlyContribution;
  createdAt: string;
}

/** Money borrowed and paid back in equal monthly instalments. */
export interface Loan {
  id: string;
  name: string;
  lender?: string;
  principal: number;
  /** Percent a year */
  annualRate: number;
  tenureMonths: number;
  /** yyyy-mm-dd */
  firstEmiOn: string;
  /** What the bank charges, when it isn't the worked-out amount */
  emi?: number;
  /** The recurring payment that records each EMI */
  recurringRuleId?: string;
  createdAt: string;
}

export interface CategorySplit {
  categoryId: string;
  amount: number;
}

export interface PersonShare {
  personId: string;
  amount: number;
}

/** A card bill the bank wrote about. */
export interface CardBill {
  /** One per card, so a reminder replaces the first message */
  id: string;
  name: string;
  amount: number;
  /** yyyy-mm-dd */
  dueOn: string;
  paid?: boolean;
}

export interface Category {
  id: string;
  name: string;
  spent: number;
  budget: number;
  /** Whether this category participates in budget UI/totals */
  budgetEnabled: boolean;
  /** If enabled, unused budget rolls over month-to-month (v2) */
  rolloverEnabled?: boolean;
  icon: string;
  color: 'primary' | 'secondary' | 'tertiary';
}

export type AccountType = 'checking' | 'savings' | 'credit' | 'cash';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  icon: string;
  color: 'primary' | 'secondary' | 'tertiary';
  startingBalance: number;
  balance: number;
  /** One of BANKS (lib/banks.ts), so payment messages from it land here */
  bankId?: string;
  /** The balance the bank's last message gave ("Avl Bal"), and when */
  reportedBalance?: { amount: number; at: string };
  /** Made from a message with a 0 start: the first balance a message gives sets the start */
  matchBankBalance?: boolean;
}

export type SmsImportMode = 'confirm' | 'auto';

/** How due recurring rules become transactions */
export type RecurringApplyMode =
  | 'auto'
  | 'confirm'
  | 'smart';

export interface AppSettings {
  currency: string;
  theme: 'dark' | 'light' | 'system';
  monthlyBudget: number;
  startingNetWorth: number;
  netWorthChangePercent: number;
  /** Android only: listen for bank/UPI SMS */
  smsAutoImport: boolean;
  /** While the app is open: confirm = ask for the name; auto = save immediately */
  smsImportMode: SmsImportMode;
  /**
   * smart = match existing tx on due day, else ask;
   * confirm = always ask before creating;
   * auto = create immediately (legacy)
   */
  recurringApplyMode?: RecurringApplyMode;
  /** Calendar days around due date to match an existing transaction */
  recurringMatchWindowDays?: number;
  /** Amount match tolerance in percent (e.g. 5 = ±5%) */
  recurringAmountTolerancePercent?: number;
  /** First day of the month for budgets, Home and Insights. 1 when not set. */
  monthStartDay?: number;
  /** Card bills, including recently paid ones */
  cardBills?: CardBill[];
  /** Suggestions the person said no to */
  hiddenSuggestions?: string[];
  /** Days before a bill is due to send a reminder. Off when not set. */
  billReminderDays?: number;
}

export type ExtractionTransactionType = 'any' | 'expense' | 'income';

export interface ExtractionRule {
  id: string;
  name: string;
  enabled: boolean;
  /** Lower number is checked first */
  priority: number;
  senderPattern?: string;
  bodyPattern?: string;
  merchantPattern?: string;
  transactionType: ExtractionTransactionType;
  categoryId?: string;
  accountId?: string;
  /** Use {merchant} for parsed payee name */
  noteTemplate?: string;
  promptCategory: boolean;
  promptAccount: boolean;
  promptNote: boolean;
}

export type NewExtractionRule = Omit<ExtractionRule, 'id' | 'priority'> & {
  priority?: number;
};

/** A payment from a message, with our best guess at the details */
export interface PendingUpiImport {
  /** Id its transaction will have */
  id: string;
  amount: number;
  type: 'expense' | 'income';
  /** Empty when unknown */
  name: string;
  categoryId?: string;
  accountId?: string;
  paymentMethod: PaymentMethod;
  body: string;
  timestamp: number;
  dedupeKey: string;
  /** Name in the message, when it had one */
  smsName?: string;
  personId?: string;
  /** A rule says to save these without asking */
  skipAsking: boolean;
  /** The account's balance after it, when the message said */
  bankBalance?: number;
  /** The recurring payment whose due payment this is, matched by amount and date */
  recurringRuleId?: string;
  /** ISO date of that due payment */
  recurringDueAt?: string;
  /** Income that is the person's salary */
  salary?: boolean;
}

/** A due recurring run waiting for confirm / link / create */
export interface PendingRecurringInstance {
  id: string;
  ruleId: string;
  dueAt: string;
  /** Best existing transaction match on due day, if any */
  suggestedMatchId?: string;
}

export interface UserSummary {
  totalNetWorth: number;
  monthlySpent: number;
  monthlyBudget: number;
  netWorthChangePercent: number;
}

export type RecurringCadence = 'daily' | 'weekly' | 'monthly';
export type RecurringRuleType = 'expense' | 'income' | 'transfer';

export interface RecurringRule {
  id: string;
  name: string;
  /** Positive amount in the app currency */
  amount: number;
  type: RecurringRuleType;
  categoryId?: string;
  /** Used for expense/income */
  accountId?: string;
  /** Used for transfers */
  fromAccountId?: string;
  toAccountId?: string;
  cadence: RecurringCadence;
  interval: number;
  startDate: string; // ISO date (yyyy-mm-dd)
  nextRunAt: string; // ISO datetime
  /** Monthly rules: the intended day (1-31). Shorter months use their last day. */
  dayOfMonth?: number;
  endDate?: string; // ISO date (yyyy-mm-dd)
  active: boolean;
}

export type BudgetPeriod =
  | 'weekly'
  | 'biweekly'
  | 'monthly'
  | 'quarterly'
  | 'yearly'
  | 'custom';

export type BudgetIncludeType = 'expense' | 'transfer';

/**
 * First-class spending limit. Empty categoryIds / accountIds = all.
 * Spent is computed from transactions for the current period window.
 */
export interface Budget {
  id: string;
  name: string;
  amount: number;
  period: BudgetPeriod;
  /** Required when period === 'custom' */
  customDays?: number;
  /** Period alignment anchor (yyyy-mm-dd) */
  anchorDate: string;
  /** Empty / omit = all categories */
  categoryIds?: string[];
  /** Empty / omit = all accounts */
  accountIds?: string[];
  /** Defaults to ['expense'] */
  includeTypes?: BudgetIncludeType[];
  /** Unspent money moves to the next period */
  rolloverEnabled?: boolean;
  /** First period (yyyy-mm-dd) rollover counts, and the amount carried into it */
  rolloverFrom?: { date: string; amount: number };
  icon: string;
  color: 'primary' | 'secondary' | 'tertiary';
  active: boolean;
  sortOrder?: number;
}

export interface AppDataState {
  hydrated: boolean;
  user: UserSummary;
  settings: AppSettings;
  transactions: Transaction[];
  categories: Category[];
  accounts: Account[];
  people: Person[];
  budgets: Budget[];
  pendingUpiImport: PendingUpiImport | null;
  /** Queue of due recurring items needing approval (FIFO) */
  pendingRecurringQueue: PendingRecurringInstance[];
  processedSmsKeys: string[];
  extractionRules: ExtractionRule[];
  recurringRules: RecurringRule[];
  goals: Goal[];
  loans: Loan[];
  investments: Investment[];
}

export type NewCategory = Omit<Category, 'id' | 'spent'>;
export type NewAccount = Omit<Account, 'id' | 'balance'>;
export type NewBudget = Omit<Budget, 'id'>;
