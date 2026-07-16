import type { AppSettings, Budget, Category } from '../store/types';

function todayYmd(now = new Date()): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

/** Build budgets from legacy monthlyBudget + per-category budgets. */
export function buildBudgetsFromLegacy(args: {
  settings: AppSettings;
  categories: Category[];
  now?: Date;
}): Budget[] {
  const now = args.now ?? new Date();
  const anchorDate = todayYmd(now);
  const budgets: Budget[] = [];
  let sortOrder = 0;

  if (args.settings.monthlyBudget > 0) {
    budgets.push({
      id: crypto.randomUUID(),
      name: 'Monthly overall',
      amount: args.settings.monthlyBudget,
      period: 'monthly',
      anchorDate,
      includeTypes: ['expense'],
      icon: 'account_balance_wallet',
      color: 'primary',
      active: true,
      sortOrder: sortOrder++,
      rolloverEnabled: false,
    });
  }

  for (const category of args.categories) {
    if (!category.budgetEnabled || !(category.budget > 0)) continue;
    budgets.push({
      id: crypto.randomUUID(),
      name: category.name,
      amount: category.budget,
      period: 'monthly',
      anchorDate,
      categoryIds: [category.id],
      includeTypes: ['expense'],
      icon: category.icon || 'payments',
      color: category.color,
      active: true,
      sortOrder: sortOrder++,
      rolloverEnabled: category.rolloverEnabled ?? false,
    });
  }

  return budgets;
}

export function sortBudgets(budgets: Budget[]): Budget[] {
  return [...budgets].sort((a, b) => {
    const ao = a.sortOrder ?? 0;
    const bo = b.sortOrder ?? 0;
    if (ao !== bo) return ao - bo;
    return a.name.localeCompare(b.name);
  });
}
