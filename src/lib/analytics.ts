import type {
  Account,
  Category,
  Transaction,
  TransactionType,
} from '../db/types';
import { TRANSACTION_TYPE_LABELS } from '../db/types';
import { formatPercent } from './money';

export interface Totals {
  income: number;
  expense: number;
  balance: number;
}

export interface CategorySlice {
  categoryId: string;
  name: string;
  icon: string;
  color: string;
  amount: number;
}

export interface MonthlyPoint {
  month: string;
  income: number;
  expense: number;
}

export function getTotals(transactions: Transaction[]): Totals {
  let income = 0;
  let expense = 0;

  for (const tx of transactions) {
    if (tx.type === 'income') income += tx.amount;
    if (tx.type === 'expense') expense += tx.amount;
  }

  return { income, expense, balance: income - expense };
}

export function accountBalance(
  account: Account,
  transactions: Transaction[],
): number {
  let balance = account.initialBalance;

  for (const tx of transactions) {
    if (tx.type === 'income' && tx.accountId === account.id) {
      balance += tx.amount;
    }
    if (tx.type === 'expense' && tx.accountId === account.id) {
      balance -= tx.amount;
    }
    if (tx.type === 'transfer') {
      if (tx.accountId === account.id) balance -= tx.amount;
      if (tx.toAccountId === account.id) balance += tx.amount;
    }
  }

  return balance;
}

export function expensesByCategory(
  transactions: Transaction[],
  categories: Category[],
): CategorySlice[] {
  const byId = new Map(categories.map((category) => [category.id, category]));
  const totals = new Map<string, number>();

  for (const tx of transactions) {
    if (tx.type !== 'expense') continue;
    const key = tx.categoryId || 'sin-categoria';
    totals.set(key, (totals.get(key) || 0) + tx.amount);
  }

  const slices: CategorySlice[] = [];

  for (const [categoryId, amount] of totals) {
    const category = byId.get(categoryId);
    slices.push({
      categoryId,
      name: category?.name || 'Sin categoría',
      icon: category?.icon || '📦',
      color: category?.color || '#64748b',
      amount,
    });
  }

  return slices.sort((a, b) => b.amount - a.amount);
}

export function monthlySeries(
  transactions: Transaction[],
  months: string[],
): MonthlyPoint[] {
  const series: MonthlyPoint[] = months.map((month) => ({
    month,
    income: 0,
    expense: 0,
  }));
  const index = new Map(series.map((item, i) => [item.month, i]));

  for (const tx of transactions) {
    const month = tx.date.slice(0, 7);
    const i = index.get(month);
    if (i === undefined) continue;
    if (tx.type === 'income') series[i].income += tx.amount;
    if (tx.type === 'expense') series[i].expense += tx.amount;
  }

  return series;
}

export function budgetSpent(
  transactions: Transaction[],
  categoryId: string,
  month: string,
): number {
  return transactions
    .filter(
      (tx) =>
        tx.type === 'expense' &&
        tx.categoryId === categoryId &&
        tx.date.slice(0, 7) === month,
    )
    .reduce((sum, tx) => sum + tx.amount, 0);
}

export function categoryById(
  categories: Category[],
  id?: string,
): Category | undefined {
  if (!id) return undefined;
  return categories.find((category) => category.id === id);
}

export function accountById(
  accounts: Account[],
  id?: string,
): Account | undefined {
  if (!id) return undefined;
  return accounts.find((account) => account.id === id);
}

export function typeLabel(type: TransactionType): string {
  return TRANSACTION_TYPE_LABELS[type];
}

export function percentage(part: number, total: number): string {
  return formatPercent(part, total);
}

export function sortTransactions(transactions: Transaction[]): Transaction[] {
  return [...transactions].sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      b.createdAt.localeCompare(a.createdAt),
  );
}
