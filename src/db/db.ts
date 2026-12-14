import Dexie, { type Table } from 'dexie';
import type {
  Account,
  AppSettings,
  Budget,
  Category,
  Recurring,
  Transaction,
} from './types';

export class AhorraDB extends Dexie {
  accounts!: Table<Account, string>;
  categories!: Table<Category, string>;
  transactions!: Table<Transaction, string>;
  budgets!: Table<Budget, string>;
  recurring!: Table<Recurring, string>;
  settings!: Table<AppSettings, string>;

  constructor() {
    super('ahorra-ya');
    this.version(1).stores({
      accounts: 'id, name, createdAt',
      categories: 'id, name, kind, createdAt',
      transactions: 'id, date, type, accountId, categoryId, recurringId, createdAt',
      budgets: 'id, month, categoryId, &[month+categoryId]',
      recurring: 'id, nextDate, createdAt',
      settings: 'id',
    });
  }
}

export const db = new AhorraDB();
