import { describe, expect, it } from 'vitest';
import type { UpiSmsMessage } from '../plugins/upi-sms';
import type { Account, AppSettings, Category, ExtractionRule, RecurringRule, Transaction } from '../store/types';
import { DEFAULT_EXTRACTION_RULES } from './extractionRuleTemplates';
import { guessDetails } from './smsImport';

const message = (extra: Partial<UpiSmsMessage> = {}): UpiSmsMessage => ({
  id: 'sms-1',
  amount: 250,
  type: 'expense',
  name: 'ZOMATO LTD',
  method: 'upi',
  sender: 'AD-HDFCBK-S',
  body: 'Rs.250 debited from a/c XX1234 to ZOMATO LTD via UPI',
  timestamp: new Date(2026, 2, 10).getTime(),
  dedupeKey: 'k1',
  askName: true,
  ...extra,
});

const account = (id: string, name: string, extra: Partial<Account> = {}): Account => ({
  id,
  name,
  type: 'savings',
  icon: 'account_balance',
  color: 'primary',
  startingBalance: 0,
  balance: 0,
  ...extra,
});

const category = (id: string): Category => ({
  id,
  name: id,
  spent: 0,
  budget: 0,
  budgetEnabled: true,
  icon: 'restaurant',
  color: 'primary',
});

const cash = account('cash', 'Cash', { type: 'cash', icon: 'payments' });
const hdfc = account('hdfc', 'HDFC Bank', { bankId: 'hdfc' });
const hdfcCard = account('hdfc-card', 'HDFC Credit Card', { type: 'credit', bankId: 'hdfc' });
const sbi = account('sbi', 'SBI savings');
const sbiCard = account('sbi-card', 'SBI Card', { type: 'credit', bankId: 'sbi-card' });
const kotak = account('kotak', 'Kotak 811');

const state = (
  accounts: Account[],
  extra: { transactions?: Transaction[]; extractionRules?: ExtractionRule[] } = {},
) => ({
  accounts,
  categories: [category('food'), category('other')],
  transactions: extra.transactions ?? [],
  extractionRules: extra.extractionRules ?? [],
});

describe('guessDetails account', () => {
  it('goes by the bank that sent the message', () => {
    const accounts = [cash, hdfc, sbi];
    expect(guessDetails(message(), state(accounts)).accountId).toBe('hdfc');
    expect(guessDetails(message({ sender: 'JD-SBIUPI' }), state(accounts)).accountId).toBe('sbi');
  });

  it('puts credit card payments on the card', () => {
    const accounts = [cash, hdfc, hdfcCard];
    const card = message({ method: 'card', body: 'Rs.250 spent on HDFC Bank Credit Card xx4321 at ZOMATO' });
    expect(guessDetails(card, state(accounts)).accountId).toBe('hdfc-card');
  });

  it('keeps debit card payments on the bank account', () => {
    const accounts = [cash, hdfc, hdfcCard];
    const debit = message({ method: 'card', body: 'Rs.250 spent on HDFC Bank Debit Card xx4321 at ZOMATO' });
    expect(guessDetails(debit, state(accounts)).accountId).toBe('hdfc');
  });

  it('puts messages from a card company on its card', () => {
    const accounts = [cash, sbi, sbiCard];
    const spent = message({ sender: 'VM-SBICRD-T', body: 'Rs.250 spent on your card ending 1234 at ZOMATO' });
    expect(guessDetails(spent, state(accounts)).accountId).toBe('sbi-card');
  });

  it('uses the bank named in the message when the sender is unknown', () => {
    const accounts = [cash, hdfc, kotak];
    const text = message({ sender: 'VM-BNKALR', body: 'Rs.250 debited from your Kotak a/c to ZOMATO' });
    expect(guessDetails(text, state(accounts)).accountId).toBe('kotak');
  });

  it('does not take a UPI handle for the bank', () => {
    const accounts = [cash, hdfc];
    const text = message({ sender: 'VM-BNKALR', body: 'Rs.250 paid to zomato@okhdfcbank' });
    expect(guessDetails(text, state(accounts)).accountId).toBe('cash');
  });

  it('lets a rule with its own account win', () => {
    const rule: ExtractionRule = {
      id: 'mine',
      name: 'Food on Kotak',
      enabled: true,
      priority: 0,
      bodyPattern: 'zomato',
      transactionType: 'expense',
      accountId: 'kotak',
      promptCategory: true,
      promptAccount: false,
      promptNote: false,
    };
    const result = guessDetails(message(), state([cash, hdfc, kotak], { extractionRules: [rule] }));
    expect(result.accountId).toBe('kotak');
  });

  it('ignores the Cash account the built-in rules start with', () => {
    const result = guessDetails(
      message(),
      state([cash, hdfc], { extractionRules: DEFAULT_EXTRACTION_RULES }),
    );
    expect(result.accountId).toBe('hdfc');
  });
});

describe('guessDetails details', () => {
  it('uses what was corrected by hand last time', () => {
    const corrected: Transaction = {
      id: 'old',
      merchant: 'Zomato',
      createdAt: new Date(2026, 2, 1).toISOString(),
      amount: -300,
      icon: 'restaurant',
      iconColor: 'white',
      type: 'expense',
      categoryId: 'food',
      accountId: 'hdfc',
      smsName: 'ZOMATO LTD',
      correctedAt: new Date(2026, 2, 1).toISOString(),
    };
    const result = guessDetails(message(), state([cash, hdfc], { transactions: [corrected] }));
    expect(result).toMatchObject({ name: 'Zomato', categoryId: 'food', smsName: 'ZOMATO LTD' });
  });

  it('keeps the message name and asks when nothing is known', () => {
    const result = guessDetails(message(), state([cash, hdfc]));
    expect(result).toMatchObject({
      id: 'sms-1',
      amount: 250,
      type: 'expense',
      name: 'ZOMATO LTD',
      paymentMethod: 'upi',
      categoryId: undefined,
      skipAsking: false,
    });
  });
});

describe('guessDetails recurring', () => {
  const netflix: RecurringRule = {
    id: 'netflix',
    name: 'Netflix',
    amount: 250,
    type: 'expense',
    categoryId: 'other',
    cadence: 'monthly',
    interval: 1,
    startDate: '2026-02-12',
    nextRunAt: new Date(2026, 2, 12, 9).toISOString(),
    active: true,
  };
  const settings = { currency: 'INR' } as AppSettings;

  it('saves a payment of the right amount as the recurring payment, without asking', () => {
    const result = guessDetails(message(), { ...state([cash, hdfc]), recurringRules: [netflix], settings });
    expect(result).toMatchObject({
      name: 'Netflix',
      categoryId: 'other',
      accountId: 'hdfc',
      recurringRuleId: 'netflix',
      recurringDueAt: new Date(2026, 2, 12, 9).toISOString(),
      skipAsking: true,
    });
  });

  it('leaves other amounts alone', () => {
    const result = guessDetails(message({ amount: 400 }), { ...state([cash, hdfc]), recurringRules: [netflix], settings });
    expect(result).toMatchObject({ name: 'ZOMATO LTD', skipAsking: false });
    expect(result.recurringRuleId).toBeUndefined();
  });
});

describe('guessDetails salary', () => {
  const salaryText = message({
    type: 'income',
    amount: 85_000,
    name: 'ACME PVT LTD',
    body: 'Rs 85,000.00 credited to a/c XX1234 by NEFT ACME PVT LTD SALARY DEC26',
  });

  it('marks and names a salary credit', () => {
    expect(guessDetails(salaryText, state([cash, hdfc]))).toMatchObject({ name: 'Salary', salary: true });
  });

  it('keeps a name given before, still marked as salary', () => {
    const corrected: Transaction = {
      id: 'sms-0',
      merchant: 'Acme pay',
      amount: 85_000,
      createdAt: new Date(2026, 1, 1).toISOString(),
      icon: 'work',
      iconColor: 'secondary',
      type: 'income',
      smsName: 'ACME PVT LTD',
      correctedAt: new Date(2026, 1, 2).toISOString(),
    };
    expect(guessDetails(salaryText, state([cash, hdfc], { transactions: [corrected] }))).toMatchObject({
      name: 'Acme pay',
      salary: true,
    });
  });

  it('leaves other money coming in alone', () => {
    const refund = message({ type: 'income', body: 'Rs 250 credited to a/c XX1234 from ZOMATO refund' });
    expect(guessDetails(refund, state([cash, hdfc])).salary).toBeUndefined();
  });
});
