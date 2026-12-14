import { db } from './db';
import type { Account, AppSettings, Category } from './types';
import { uid } from '../lib/ids';

let seedPromise: Promise<void> | null = null;

export function seedIfEmpty(): Promise<void> {
  if (!seedPromise) {
    seedPromise = doSeed();
  }
  return seedPromise;
}

async function doSeed(): Promise<void> {
  await db.open();
  const existing = await db.settings.get('app');
  if (existing) return;

  const now = new Date().toISOString();

  const accounts: Account[] = [
    {
      id: uid(),
      name: 'Efectivo',
      type: 'cash',
      initialBalance: 0,
      color: '#16a34a',
      archived: false,
      createdAt: now,
    },
    {
      id: uid(),
      name: 'Cuenta bancaria',
      type: 'bank',
      initialBalance: 0,
      color: '#2563eb',
      archived: false,
      createdAt: now,
    },
    {
      id: uid(),
      name: 'Ahorros',
      type: 'savings',
      initialBalance: 0,
      color: '#f59e0b',
      archived: false,
      createdAt: now,
    },
  ];

  const expenseCategories: Array<[string, string, string]> = [
    ['Alimentación', '🍽️', '#ef6c4d'],
    ['Transporte', '🚌', '#3b82f6'],
    ['Vivienda', '🏠', '#8b5cf6'],
    ['Servicios', '💡', '#f59e0b'],
    ['Salud', '💊', '#ec4899'],
    ['Educación', '📚', '#14b8a6'],
    ['Ocio', '🎬', '#6366f1'],
    ['Ropa', '👕', '#84cc16'],
    ['Mascotas', '🐾', '#eab308'],
    ['Otros gastos', '📦', '#64748b'],
  ];

  const incomeCategories: Array<[string, string, string]> = [
    ['Sueldo', '💼', '#16a34a'],
    ['Negocio', '🏪', '#0ea5e9'],
    ['Freelance', '💻', '#8b5cf6'],
    ['Regalos', '🎁', '#f59e0b'],
    ['Otros ingresos', '💰', '#22c55e'],
  ];

  const categories: Category[] = [
    ...expenseCategories.map(([name, icon, color]) => ({
      id: uid(),
      name,
      kind: 'expense' as const,
      icon,
      color,
      archived: false,
      createdAt: now,
    })),
    ...incomeCategories.map(([name, icon, color]) => ({
      id: uid(),
      name,
      kind: 'income' as const,
      icon,
      color,
      archived: false,
      createdAt: now,
    })),
  ];

  const settings: AppSettings = {
    id: 'app',
    currency: 'PEN',
    locale: 'es-PE',
    theme: 'system',
  };

  await db.transaction('rw', db.accounts, db.categories, db.settings, async () => {
    if (await db.settings.get('app')) return;
    await db.accounts.bulkAdd(accounts);
    await db.categories.bulkAdd(categories);
    await db.settings.add(settings);
  });
}
