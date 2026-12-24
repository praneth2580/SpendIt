export type CalcResult = { ok: true; value: number } | { ok: false; error: string };

const MAX_LENGTH = 60;
const MAX_WHOLE_DIGITS = 10;
const OPERATORS = '+-*/';

const isOperator = (ch: string | undefined) => ch != null && ch !== '' && OPERATORS.includes(ch);
const isDigit = (ch: string | undefined) => ch != null && /^\d$/.test(ch);
const endsValue = (ch: string | undefined) => isDigit(ch) || ch === ')' || ch === '%';

class CalcError extends Error {}

/**
 * Evaluates + - * / ( ) and %. After + or -, a percentage is taken of the running
 * total, so 500+18% is 590.
 */
export function evaluateExpression(expr: string): CalcResult {
  const s = expr.replace(/\s+/g, '');
  let i = 0;

  const factor = (): { value: number; percent: boolean } => {
    let value: number;
    if (s[i] === '(') {
      i += 1;
      value = sum();
      if (s[i] !== ')') throw new CalcError('Close the bracket');
      i += 1;
    } else {
      const match = /^(\d+\.?\d*|\.\d+)/.exec(s.slice(i));
      if (!match) throw new CalcError('Finish the calculation');
      value = Number.parseFloat(match[0]);
      i += match[0].length;
    }
    if (s[i] !== '%') return { value, percent: false };
    i += 1;
    return { value: value / 100, percent: true };
  };

  const product = (): { value: number; percent: boolean } => {
    let left = factor();
    while (s[i] === '*' || s[i] === '/') {
      const op = s[i];
      i += 1;
      const right = factor().value;
      if (op === '/' && right === 0) throw new CalcError('Can’t divide by 0');
      left = { value: op === '*' ? left.value * right : left.value / right, percent: false };
    }
    return left;
  };

  const sum = (): number => {
    let total = product().value;
    while (s[i] === '+' || s[i] === '-') {
      const sign = s[i] === '+' ? 1 : -1;
      i += 1;
      const right = product();
      total += sign * (right.percent ? total * right.value : right.value);
    }
    return total;
  };

  try {
    const value = sum();
    if (i < s.length || !Number.isFinite(value)) throw new CalcError('Check the calculation');
    return { ok: true, value };
  } catch (e) {
    if (e instanceof CalcError) return { ok: false, error: e.message };
    throw e;
  }
}

const openBrackets = (expr: string) =>
  [...expr].reduce((n, ch) => n + (ch === '(' ? 1 : ch === ')' ? -1 : 0), 0);

/** Drop a dangling operator and close open brackets: `(100+50*` becomes `(100+50)`. */
function completeExpression(expr: string): string {
  const trimmed = expr.replace(/[+\-*/(.]+$/, '');
  return trimmed + ')'.repeat(Math.max(0, openBrackets(trimmed)));
}

/** Money value of a possibly unfinished expression, rounded to 2 decimals. */
export function evaluateAmount(expr: string): CalcResult {
  const complete = completeExpression(expr);
  if (!complete) return { ok: true, value: 0 };
  const result = evaluateExpression(complete);
  if (!result.ok) return result;
  const value = Math.round((result.value + Number.EPSILON) * 100) / 100;
  if (value < 0) return { ok: false, error: 'Amount can’t be below 0' };
  return { ok: true, value };
}

export function isCalculation(expr: string): boolean {
  return /[+\-*/%(]/.test(expr);
}

export type CalcKey =
  | '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9'
  | '.' | '+' | '-' | '*' | '/' | '%' | 'brackets' | 'back' | 'clear' | 'equals';

/** Next expression after a key press. Presses that make no sense are ignored. */
export function pressCalcKey(expr: string, key: CalcKey): string {
  const last = expr.at(-1);

  if (key === 'clear') return '';
  if (key === 'back') return expr.slice(0, -1);
  if (key === 'equals') {
    const result = evaluateAmount(expr);
    return result.ok && result.value > 0 ? String(result.value) : expr;
  }
  if (expr.length >= MAX_LENGTH) return expr;

  if (isOperator(key)) {
    if (!expr || last === '(') return expr;
    if (isOperator(last) || last === '.') return expr.slice(0, -1) + key;
    return expr + key;
  }
  if (key === '%') return isDigit(last) || last === ')' ? `${expr}%` : expr;
  if (key === 'brackets') {
    if (endsValue(last)) return openBrackets(expr) > 0 ? `${expr})` : `${expr}*(`;
    return last === '.' ? expr : `${expr}(`;
  }

  // Digit or decimal point
  if (last === ')' || last === '%') return `${expr}*${key === '.' ? '0.' : key}`;
  const current = /[\d.]*$/.exec(expr)![0];
  const [whole = '', decimals] = current.split('.');
  if (key === '.') {
    if (decimals != null) return expr;
    return `${expr}${whole ? '' : '0'}.`;
  }
  if (decimals != null) return decimals.length >= 2 ? expr : expr + key;
  if (whole === '0') return expr.slice(0, -1) + key;
  return whole.length >= MAX_WHOLE_DIGITS ? expr : expr + key;
}

/** Reads `900/3` or `(500+400)/3` as a split of the whole amount. */
export function readSplit(expr: string): { base: string; people: number } | null {
  const match = /^(.+)\/(\d)$/.exec(expr);
  if (!match) return null;
  const base = match[1]!;
  if (/^[\d.]+$/.test(base)) return { base, people: Number(match[2]) };
  if (!base.startsWith('(') || !base.endsWith(')')) return null;
  // The first bracket must close only at the very end.
  for (let i = 1; i < base.length; i += 1) {
    if (openBrackets(base.slice(0, i)) === 0) return null;
  }
  return { base: base.slice(1, -1), people: Number(match[2]) };
}

/** Split the amount between people. Choosing the current split again removes it. */
export function toggleSplit(expr: string, people: number): string {
  const current = readSplit(expr);
  const base = current?.base ?? completeExpression(expr);
  if (!base || current?.people === people) return base;
  return `${/^[\d.]+$/.test(base) ? base : `(${base})`}/${people}`;
}

const SYMBOLS: Record<string, string> = { '+': ' + ', '-': ' − ', '*': ' × ', '/': ' ÷ ' };

export function formatExpression(expr: string): string {
  return expr.replace(/\d+(\.\d*)?|[+\-*/]/g, (part) => {
    if (SYMBOLS[part]) return SYMBOLS[part];
    const [whole = '', decimals] = part.split('.');
    return Number(whole).toLocaleString() + (decimals != null ? `.${decimals}` : '');
  });
}

/** Amount shown while typing: grouped, with decimals only when there are some. */
export function formatAmountValue(value: number): string {
  return value.toLocaleString(undefined, {
    minimumFractionDigits: Number.isInteger(value) ? 0 : 2,
    maximumFractionDigits: 2,
  });
}
