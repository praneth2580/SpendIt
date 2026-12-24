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
  /** A rule says to save these without asking */
  skipAsking: boolean;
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
}

export type NewCategory = Omit<Category, 'id' | 'spent'>;
export type NewAccount = Omit<Account, 'id' | 'balance'>;
export type NewBudget = Omit<Budget, 'id'>;
