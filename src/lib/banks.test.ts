import { describe, expect, it } from 'vitest';
import type { Account } from '../store/types';
import {
  BANKS,
  bankAccountName,
  findBankBySender,
  findBankInText,
  findBankOfAccount,
  getBank,
} from './banks';

const account = (name: string, extra: Partial<Account> = {}): Account => ({
  id: name,
  name,
  type: 'savings',
  icon: 'account_balance',
  color: 'primary',
  startingBalance: 0,
  balance: 0,
  ...extra,
});

describe('findBankBySender', () => {
  it.each([
    ['AD-HDFCBK', 'hdfc'],
    ['AD-HDFCBK-S', 'hdfc'],
    ['JD-SBIUPI', 'sbi'],
    ['VM-SBIINB-T', 'sbi'],
    ['AX-ICICIT-S', 'icici'],
    ['BP-AXISBK', 'axis'],
    ['VK-KOTAKB', 'kotak'],
    ['JM-BOBTXN', 'bob'],
    ['JD-BOIIND', 'boi'],
    ['VM-UNIONB', 'union'],
    ['AD-IDFCFB', 'idfc'],
    ['HDFCBK', 'hdfc'],
  ])('%s is %s', (sender, id) => {
    expect(findBankBySender(sender)?.id).toBe(id);
  });

  it('tells SBI Card from SBI', () => {
    expect(findBankBySender('VM-SBICRD-T')?.id).toBe('sbi-card');
    expect(findBankBySender('VM-SBICRD-T')?.card).toBe(true);
  });

  it('finds no bank for phone numbers or other senders', () => {
    expect(findBankBySender('+919876543210')).toBeUndefined();
    expect(findBankBySender('9876543210')).toBeUndefined();
    expect(findBankBySender('AD-AMAZON')).toBeUndefined();
    expect(findBankBySender('JIOINF')).toBeUndefined();
    expect(findBankBySender('')).toBeUndefined();
  });

  it('reads the sender id, not the two-letter prefix', () => {
    // "AX" would otherwise be part of the search text
    expect(findBankBySender('AX-IOBCHN')?.id).toBe('iob');
  });
});

describe('findBankInText', () => {
  it('finds the first bank named', () => {
    expect(findBankInText('Rs.500 debited from SBI a/c to HDFC Bank')?.bank.id).toBe('sbi');
  });

  it('ignores bank names inside UPI handles', () => {
    const text = 'Rs.500 debited from A/c XX1234 to VPA abc@okhdfcbank. -SBI';
    expect(findBankInText(text)?.bank.id).toBe('sbi');
    expect(findBankInText('paid to abc@okicici')).toBeUndefined();
  });

  it('does not take other banks "of India" for Bank of India', () => {
    expect(findBankInText('Your Union Bank of India a/c credited')?.bank.id).toBe('union');
    expect(findBankInText('State Bank of India: Rs 10 debited')?.bank.id).toBe('sbi');
    expect(findBankInText('Central Bank of India: Rs 10 debited')?.bank.id).toBe('central');
    expect(findBankInText('Bank of India: Rs 10 debited')?.bank.id).toBe('boi');
  });

  it('is not fooled by case', () => {
    expect(findBankInText('SPENT ON HDFC BANK CREDIT CARD')?.bank.id).toBe('hdfc');
  });

  it('returns where the bank is named', () => {
    expect(findBankInText('Dear customer, ICICI Bank')?.at).toBe(15);
  });
});

describe('findBankOfAccount', () => {
  it('uses the bank picked for the account', () => {
    expect(findBankOfAccount(account('Salary', { bankId: 'kotak' }))?.id).toBe('kotak');
  });

  it('reads the bank from the name otherwise', () => {
    expect(findBankOfAccount(account('SBI savings'))?.id).toBe('sbi');
    expect(findBankOfAccount(account('HDFC'))?.id).toBe('hdfc');
    expect(findBankOfAccount(account('Main Checking'))).toBeUndefined();
  });

  it('never gives cash a bank', () => {
    expect(findBankOfAccount(account('HDFC cash', { type: 'cash' }))).toBeUndefined();
  });

  it('gives nothing for a bank that is no longer listed', () => {
    expect(findBankOfAccount(account('Old', { bankId: 'gone' }))).toBeUndefined();
  });
});

describe('bank list', () => {
  it('has unique ids', () => {
    expect(new Set(BANKS.map((b) => b.id)).size).toBe(BANKS.length);
  });

  it('names card accounts', () => {
    expect(bankAccountName(getBank('hdfc')!, false)).toBe('HDFC Bank');
    expect(bankAccountName(getBank('hdfc')!, true)).toBe('HDFC Credit Card');
    expect(bankAccountName(getBank('sbi-card')!, true)).toBe('SBI Card');
    expect(getBank(undefined)).toBeUndefined();
  });
});
