import type { ExtractionRule } from '../store/types';

type MatchInput = {
  sender: string;
  body: string;
  merchant: string;
  type: 'expense' | 'income';
};

function includesPattern(text: string, pattern?: string) {
  if (!pattern?.trim()) return true;
  return text.toLowerCase().includes(pattern.trim().toLowerCase());
}

export function ruleMatchesInput(rule: ExtractionRule, input: MatchInput) {
  if (!rule.enabled) return false;

  if (rule.transactionType !== 'any' && rule.transactionType !== input.type) {
    return false;
  }

  if (!includesPattern(input.sender, rule.senderPattern)) return false;
  if (!includesPattern(input.body, rule.bodyPattern)) return false;
  if (rule.merchantPattern?.trim()) {
    const pattern = rule.merchantPattern.trim().toLowerCase();
    const inMerchant = input.merchant.toLowerCase().includes(pattern);
    const inBody = input.body.toLowerCase().includes(pattern);
    if (!inMerchant && !inBody) return false;
  }

  const hasPattern =
    Boolean(rule.senderPattern?.trim()) ||
    Boolean(rule.bodyPattern?.trim()) ||
    Boolean(rule.merchantPattern?.trim()) ||
    rule.transactionType !== 'any';

  return hasPattern;
}

export function findMatchingRule(
  input: MatchInput,
  rules: ExtractionRule[],
): ExtractionRule | null {
  const sorted = [...rules]
    .filter((rule) => rule.enabled)
    .sort((a, b) => a.priority - b.priority);

  return sorted.find((rule) => ruleMatchesInput(rule, input)) ?? null;
}

export function applyNoteTemplate(template: string | undefined, merchant: string) {
  if (!template?.trim()) return merchant;
  return template.trim().replaceAll('{merchant}', merchant);
}

export function describeRuleMatch(rule: ExtractionRule) {
  const parts: string[] = [];
  if (rule.senderPattern?.trim()) parts.push(`sender “${rule.senderPattern.trim()}”`);
  if (rule.bodyPattern?.trim()) parts.push(`message “${rule.bodyPattern.trim()}”`);
  if (rule.merchantPattern?.trim()) parts.push(`merchant “${rule.merchantPattern.trim()}”`);
  if (rule.transactionType !== 'any') parts.push(rule.transactionType);
  return parts.length > 0 ? parts.join(', ') : 'Matches all SMS';
}
