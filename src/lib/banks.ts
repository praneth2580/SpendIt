import type { Account } from '../store/types';

export interface Bank {
  id: string;
  name: string;
  /** What messages and account names usually call it */
  short: string;
  /** Parts of the sender id, like HDFCBK in "AD-HDFCBK-S" */
  senders: string[];
  /** How a message or an account name says it, in lower case */
  words: RegExp;
  /** Only gives out credit cards */
  card?: boolean;
}

/** Well-known Indian banks. A card company comes before its bank, which has a shorter sender id. */
export const BANKS: Bank[] = [
  { id: 'sbi-card', name: 'SBI Card', short: 'SBI Card', senders: ['SBICRD', 'SBMCRD', 'SBICARD'], words: /\bsbi ?card\b/, card: true },
  { id: 'sbi', name: 'State Bank of India', short: 'SBI', senders: ['SBI'], words: /\bsbi\b|\bstate bank\b/ },
  { id: 'hdfc', name: 'HDFC Bank', short: 'HDFC', senders: ['HDFC'], words: /\bhdfc\b/ },
  { id: 'icici', name: 'ICICI Bank', short: 'ICICI', senders: ['ICICI'], words: /\bicici\b/ },
  { id: 'axis', name: 'Axis Bank', short: 'Axis', senders: ['AXIS'], words: /\baxis\b/ },
  { id: 'kotak', name: 'Kotak Mahindra Bank', short: 'Kotak', senders: ['KOTAK'], words: /\bkotak\b/ },
  { id: 'pnb', name: 'Punjab National Bank', short: 'PNB', senders: ['PNB', 'PUNB'], words: /\bpnb\b|\bpunjab national\b/ },
  { id: 'bob', name: 'Bank of Baroda', short: 'BoB', senders: ['BOB', 'BARODA'], words: /\bbaroda\b/ },
  { id: 'canara', name: 'Canara Bank', short: 'Canara', senders: ['CANBNK', 'CNRB', 'CANARA'], words: /\bcanara\b/ },
  { id: 'union', name: 'Union Bank of India', short: 'Union Bank', senders: ['UNIONB', 'UBOI', 'UBIN'], words: /\bunion bank\b/ },
  { id: 'boi', name: 'Bank of India', short: 'BOI', senders: ['BOIIND', 'BOISMS', 'BOIBNK'], words: /\bboi\b|(?<!(?:union|state|central) )\bbank of india\b/ },
  { id: 'idfc', name: 'IDFC FIRST Bank', short: 'IDFC', senders: ['IDFC'], words: /\bidfc\b/ },
  { id: 'indusind', name: 'IndusInd Bank', short: 'IndusInd', senders: ['INDUS'], words: /\bindusind\b/ },
  { id: 'yes', name: 'Yes Bank', short: 'Yes Bank', senders: ['YESB'], words: /\byes bank\b/ },
  { id: 'idbi', name: 'IDBI Bank', short: 'IDBI', senders: ['IDBI'], words: /\bidbi\b/ },
  { id: 'federal', name: 'Federal Bank', short: 'Federal', senders: ['FEDBK', 'FEDBNK', 'FEDFIB', 'FEDERL'], words: /\bfederal bank\b/ },
  { id: 'au', name: 'AU Small Finance Bank', short: 'AU Bank', senders: ['AUBANK', 'AUBNK', 'AUSFB'], words: /\bau (?:small finance )?bank\b/ },
  { id: 'rbl', name: 'RBL Bank', short: 'RBL', senders: ['RBL'], words: /\brbl\b/ },
  { id: 'indian', name: 'Indian Bank', short: 'Indian Bank', senders: ['INDBNK', 'INDIANB'], words: /\bindian bank\b/ },
  { id: 'iob', name: 'Indian Overseas Bank', short: 'IOB', senders: ['IOB'], words: /\biob\b|\bindian overseas\b/ },
  { id: 'central', name: 'Central Bank of India', short: 'Central Bank', senders: ['CENTBK', 'CBOI', 'CENTRL'], words: /\bcentral bank\b/ },
  { id: 'bandhan', name: 'Bandhan Bank', short: 'Bandhan', senders: ['BANDHN', 'BDNBNK'], words: /\bbandhan\b/ },
  { id: 'paytm', name: 'Paytm Payments Bank', short: 'Paytm Bank', senders: ['PAYTMB', 'PYTMBK'], words: /\bpaytm payments bank\b/ },
  { id: 'airtel', name: 'Airtel Payments Bank', short: 'Airtel Bank', senders: ['AIRBNK', 'APBANK', 'ARTLPB'], words: /\bairtel payments bank\b/ },
  { id: 'hsbc', name: 'HSBC', short: 'HSBC', senders: ['HSBC'], words: /\bhsbc\b/ },
  { id: 'stanchart', name: 'Standard Chartered', short: 'StanChart', senders: ['SCBANK', 'STANCB', 'SCBL'], words: /\bstandard chartered\b|\bstanchart\b/ },
  { id: 'amex', name: 'American Express', short: 'Amex', senders: ['AMEX'], words: /\bamex\b|\bamerican express\b/, card: true },
];

export function getBank(id: string | undefined): Bank | undefined {
  return id ? BANKS.find((bank) => bank.id === id) : undefined;
}

/** The bank that sent a message, from ids like "AD-HDFCBK-S". A phone number has none. */
export function findBankBySender(sender: string): Bank | undefined {
  const code = sender
    .toUpperCase()
    .split('-')
    .reduce((longest, part) => (part.length > longest.length ? part : longest), '');
  if (!/[A-Z]/.test(code)) return undefined;
  return BANKS.find((bank) => bank.senders.some((part) => code.includes(part)));
}

/** Where the text first names a bank, earliest first. */
export function findBankInText(text: string): { bank: Bank; at: number } | undefined {
  const lower = text.toLowerCase();
  return BANKS.map((bank) => ({ bank, at: lower.search(bank.words) }))
    .filter(({ at }) => at >= 0)
    .sort((a, b) => a.at - b.at)[0];
}

/** The bank picked for the account, or the one its name says, like "SBI savings". */
export function findBankOfAccount(account: Account): Bank | undefined {
  if (account.bankId) return getBank(account.bankId);
  if (account.type === 'cash') return undefined;
  return findBankInText(account.name)?.bank;
}

/** "HDFC Bank", or "HDFC Credit Card" for a card. */
export function bankAccountName(bank: Bank, card: boolean): string {
  return card && !bank.card ? `${bank.short} Credit Card` : bank.name;
}
