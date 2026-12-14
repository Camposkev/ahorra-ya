export type AccountType = 'cash' | 'bank' | 'card' | 'savings';
export type CategoryKind = 'income' | 'expense';
export type TransactionType = 'income' | 'expense' | 'transfer';
export type RecurringFrequency = 'daily' | 'weekly' | 'monthly' | 'yearly';
export type ThemeMode = 'light' | 'dark' | 'system';

export interface Account {
  id: string;
  name: string;
  type: AccountType;
  initialBalance: number;
  color: string;
  archived: boolean;
  createdAt: string;
}

export interface Category {
  id: string;
  name: string;
  kind: CategoryKind;
  icon: string;
  color: string;
  archived: boolean;
  createdAt: string;
}

export interface Transaction {
  id: string;
  type: TransactionType;
  amount: number;
  date: string;
  accountId: string;
  toAccountId?: string;
  categoryId?: string;
  note?: string;
  recurringId?: string;
  createdAt: string;
  updatedAt: string;
}

export interface Budget {
  id: string;
  month: string;
  categoryId: string;
  limit: number;
  createdAt: string;
}

export interface Recurring {
  id: string;
  type: 'income' | 'expense';
  amount: number;
  accountId: string;
  categoryId: string;
  note?: string;
  frequency: RecurringFrequency;
  interval: number;
  startDate: string;
  endDate?: string;
  nextDate: string;
  lastPostedDate?: string;
  active: boolean;
  createdAt: string;
}

export interface AppSettings {
  id: 'app';
  currency: string;
  locale: string;
  theme: ThemeMode;
  lastBackupAt?: string;
}

export const ACCOUNT_TYPE_LABELS: Record<AccountType, string> = {
  cash: 'Efectivo',
  bank: 'Cuenta bancaria',
  card: 'Tarjeta',
  savings: 'Ahorros',
};

export const TRANSACTION_TYPE_LABELS: Record<TransactionType, string> = {
  income: 'Ingreso',
  expense: 'Gasto',
  transfer: 'Transferencia',
};

export const FREQUENCY_LABELS: Record<RecurringFrequency, string> = {
  daily: 'Diaria',
  weekly: 'Semanal',
  monthly: 'Mensual',
  yearly: 'Anual',
};
