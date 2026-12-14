import type { jsPDF } from 'jspdf';
import type {
  Account,
  AppSettings,
  Budget,
  Category,
  Recurring,
  Transaction,
} from '../db/types';
import { ACCOUNT_TYPE_LABELS } from '../db/types';
import {
  accountBalance,
  accountById,
  budgetSpent,
  categoryById,
  expensesByCategory,
  getTotals,
  typeLabel,
} from './analytics';
import { formatMoney, formatPercent } from './money';
import { format } from 'date-fns';
import { es } from 'date-fns/locale';

export interface ExportContext {
  transactions: Transaction[];
  allTransactions: Transaction[];
  accounts: Account[];
  categories: Category[];
  budgets: Budget[];
  settings: AppSettings;
  periodLabel: string;
  from: string;
  to: string;
  chartImage?: string;
}

export interface BackupPayload {
  app: 'ahorra-ya';
  schemaVersion: 1;
  exportedAt: string;
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  recurring: Recurring[];
  settings: AppSettings[];
}

interface TransactionRow {
  Fecha: string;
  Tipo: string;
  Categoría: string;
  Cuenta: string;
  Monto: number;
  Nota: string;
  'Transferencia a': string;
}

function sortForExport(transactions: Transaction[]): Transaction[] {
  return [...transactions].sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.createdAt.localeCompare(b.createdAt),
  );
}

function transactionRows(context: ExportContext): TransactionRow[] {
  return sortForExport(context.transactions).map((tx) => {
    const category = categoryById(context.categories, tx.categoryId);
    const account = accountById(context.accounts, tx.accountId);
    const toAccount = accountById(context.accounts, tx.toAccountId);

    return {
      Fecha: tx.date,
      Tipo: typeLabel(tx.type),
      Categoría:
        tx.type === 'transfer'
          ? 'Transferencia'
          : category?.name || 'Sin categoría',
      Cuenta: account?.name || '—',
      Monto: tx.amount / 100,
      Nota: tx.note || '',
      'Transferencia a':
        tx.type === 'transfer' ? toAccount?.name || '—' : '',
    };
  });
}

function csvCell(value: string | number): string {
  const text = typeof value === 'number' ? value.toFixed(2) : String(value ?? '');
  if (/[",\n\r]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

function rowsToCSV(rows: TransactionRow[]): string {
  const headers: Array<keyof TransactionRow> = [
    'Fecha',
    'Tipo',
    'Categoría',
    'Cuenta',
    'Monto',
    'Nota',
    'Transferencia a',
  ];
  const lines = [
    headers.join(','),
    ...rows.map((row) =>
      headers.map((header) => csvCell(row[header])).join(','),
    ),
  ];
  return `\ufeff${lines.join('\r\n')}`;
}

export function buildCSV(context: ExportContext): Blob {
  const csv = rowsToCSV(transactionRows(context));
  return new Blob([csv], { type: 'text/csv;charset=utf-8' });
}

export async function buildExcel(context: ExportContext): Promise<Blob> {
  const XLSX = await import('xlsx');
  const workbook = XLSX.utils.book_new();
  const rows = transactionRows(context);

  const transactionsSheet = XLSX.utils.json_to_sheet(rows);
  transactionsSheet['!cols'] = [
    { wch: 12 },
    { wch: 14 },
    { wch: 22 },
    { wch: 20 },
    { wch: 14 },
    { wch: 32 },
    { wch: 20 },
  ];
  XLSX.utils.book_append_sheet(workbook, transactionsSheet, 'Movimientos');

  const totals = getTotals(context.transactions);
  const summary = [
    ['Ahorra Ya!', 'Reporte de finanzas'],
    ['Periodo', context.periodLabel],
    ['Desde', context.from],
    ['Hasta', context.to],
    ['Ingresos', totals.income / 100],
    ['Gastos', totals.expense / 100],
    ['Balance', totals.balance / 100],
  ];
  const summarySheet = XLSX.utils.aoa_to_sheet(summary);
  summarySheet['!cols'] = [{ wch: 18 }, { wch: 32 }];
  XLSX.utils.book_append_sheet(workbook, summarySheet, 'Resumen');

  const budgetRows = context.budgets.map((budget) => {
    const category = categoryById(context.categories, budget.categoryId);
    const spent = budgetSpent(
      context.allTransactions,
      budget.categoryId,
      budget.month,
    );
    return {
      Mes: budget.month,
      Categoría: category?.name || 'Sin categoría',
      Límite: budget.limit / 100,
      Gastado: spent / 100,
      Restante: (budget.limit - spent) / 100,
      'Uso %': budget.limit > 0 ? Math.round((spent / budget.limit) * 100) : 0,
    };
  });
  const budgetSheet = XLSX.utils.json_to_sheet(budgetRows);
  budgetSheet['!cols'] = [
    { wch: 10 },
    { wch: 22 },
    { wch: 12 },
    { wch: 12 },
    { wch: 12 },
    { wch: 10 },
  ];
  XLSX.utils.book_append_sheet(workbook, budgetSheet, 'Presupuestos');

  const accountRows = context.accounts.map((account) => ({
    Cuenta: account.name,
    Tipo: ACCOUNT_TYPE_LABELS[account.type],
    'Saldo inicial': account.initialBalance / 100,
    'Saldo actual': accountBalance(account, context.allTransactions) / 100,
  }));
  const accountsSheet = XLSX.utils.json_to_sheet(accountRows);
  accountsSheet['!cols'] = [
    { wch: 24 },
    { wch: 18 },
    { wch: 14 },
    { wch: 14 },
  ];
  XLSX.utils.book_append_sheet(workbook, accountsSheet, 'Cuentas');

  const output = XLSX.write(workbook, {
    bookType: 'xlsx',
    type: 'array',
  }) as ArrayBuffer;

  return new Blob([output], {
    type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  });
}

type DocWithTable = jsPDF & {
  lastAutoTable?: { finalY: number };
};

function lastY(doc: jsPDF, fallback: number): number {
  return (doc as DocWithTable).lastAutoTable?.finalY ?? fallback;
}

export async function buildPDF(
  context: ExportContext,
): Promise<Blob> {
  const { jsPDF: JsPDF } = await import('jspdf');
  const { default: autoTable } = await import('jspdf-autotable');
  const doc = new JsPDF({ unit: 'mm', format: 'a4' });
  const pageWidth = doc.internal.pageSize.getWidth();
  const margin = 14;
  const currency = context.settings.currency;
  const locale = context.settings.locale;
  const totals = getTotals(context.transactions);
  const slices = expensesByCategory(context.transactions, context.categories);

  doc.setFillColor(22, 121, 74);
  doc.rect(0, 0, pageWidth, 30, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(20);
  doc.text('Ahorra Ya!', margin, 13);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(10);
  doc.text('Reporte de finanzas personales', margin, 20);

  doc.setTextColor(40, 50, 44);
  doc.setFontSize(11);
  doc.setFont('helvetica', 'bold');
  doc.text(context.periodLabel, margin, 40);
  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(100, 115, 105);
  doc.text(
    `Generado el ${format(new Date(), "d 'de' MMMM 'de' yyyy, HH:mm", {
      locale: es,
    })}`,
    margin,
    46,
  );

  autoTable(doc, {
    startY: 52,
    head: [['Ingresos', 'Gastos', 'Balance']],
    body: [
      [
        formatMoney(totals.income, currency, locale),
        formatMoney(totals.expense, currency, locale),
        formatMoney(totals.balance, currency, locale),
      ],
    ],
    theme: 'grid',
    headStyles: { fillColor: [22, 121, 74], fontSize: 9 },
    styles: { fontSize: 11, cellPadding: 3, halign: 'center' },
    margin: { left: margin, right: margin },
  });

  let y = lastY(doc, 70) + 10;

  doc.setFontSize(11);
  doc.setTextColor(40, 50, 44);
  doc.setFont('helvetica', 'bold');
  doc.text('Gastos por categoría', margin, y);
  y += 4;

  if (slices.length > 0) {
    autoTable(doc, {
      startY: y,
      head: [['Categoría', 'Monto', '% del gasto']],
      body: slices.map((slice) => [
        slice.name,
        formatMoney(slice.amount, currency, locale),
        formatPercent(slice.amount, totals.expense),
      ]),
      theme: 'striped',
      headStyles: { fillColor: [22, 121, 74], fontSize: 9 },
      styles: { fontSize: 9, cellPadding: 2.5 },
      margin: { left: margin, right: margin },
    });
    y = lastY(doc, y) + 8;
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 115, 105);
    doc.text('Sin gastos en el periodo.', margin, y + 5);
    y += 14;
  }

  if (context.chartImage) {
    if (y + 72 > 270) {
      doc.addPage();
      y = 20;
    }
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(40, 50, 44);
    doc.text('Distribución del gasto', margin, y);
    doc.addImage(context.chartImage, 'PNG', margin, y + 4, 105, 68);
    y += 78;
  }

  if (y > 240) {
    doc.addPage();
    y = 20;
  }

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(11);
  doc.setTextColor(40, 50, 44);
  doc.text('Movimientos', margin, y);
  y += 4;

  const body = sortForExport(context.transactions).map((tx) => {
    const category = categoryById(context.categories, tx.categoryId);
    const account = accountById(context.accounts, tx.accountId);
    const toAccount = accountById(context.accounts, tx.toAccountId);
    return [
      tx.date,
      typeLabel(tx.type),
      tx.type === 'transfer'
        ? `→ ${toAccount?.name || '—'}`
        : category?.name || 'Sin categoría',
      account?.name || '—',
      formatMoney(tx.amount, currency, locale),
      tx.note || '',
    ];
  });

  if (body.length > 0) {
    autoTable(doc, {
      startY: y,
      head: [['Fecha', 'Tipo', 'Categoría', 'Cuenta', 'Monto', 'Nota']],
      body,
      theme: 'striped',
      headStyles: { fillColor: [22, 121, 74], fontSize: 8 },
      styles: { fontSize: 7.5, cellPadding: 2 },
      columnStyles: {
        0: { cellWidth: 20 },
        1: { cellWidth: 22 },
        2: { cellWidth: 38 },
        3: { cellWidth: 32 },
        4: { cellWidth: 25, halign: 'right' },
        5: { cellWidth: 35 },
      },
      margin: { left: margin, right: margin },
    });
  } else {
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 115, 105);
    doc.text('Sin movimientos en el periodo.', margin, y + 5);
  }

  const pageCount = doc.getNumberOfPages();
  for (let page = 1; page <= pageCount; page += 1) {
    doc.setPage(page);
    doc.setFontSize(8);
    doc.setTextColor(130, 140, 132);
    doc.text(
      `Ahorra Ya! · Página ${page} de ${pageCount}`,
      pageWidth / 2,
      290,
      { align: 'center' },
    );
  }

  return doc.output('blob');
}

export function buildBackup(data: {
  accounts: Account[];
  categories: Category[];
  transactions: Transaction[];
  budgets: Budget[];
  recurring: Recurring[];
  settings: AppSettings[];
}): Blob {
  const payload: BackupPayload = {
    app: 'ahorra-ya',
    schemaVersion: 1,
    exportedAt: new Date().toISOString(),
    ...data,
  };
  return new Blob([JSON.stringify(payload, null, 2)], {
    type: 'application/json',
  });
}

export function parseBackup(text: string): BackupPayload {
  let parsed: unknown;
  try {
    parsed = JSON.parse(text);
  } catch {
    throw new Error('El archivo no es un respaldo válido.');
  }

  const data = parsed as Partial<BackupPayload>;
  if (
    !data ||
    data.app !== 'ahorra-ya' ||
    !Array.isArray(data.accounts) ||
    !Array.isArray(data.categories) ||
    !Array.isArray(data.transactions) ||
    !Array.isArray(data.budgets) ||
    !Array.isArray(data.recurring) ||
    !Array.isArray(data.settings)
  ) {
    throw new Error('El archivo no tiene el formato de respaldo de Ahorra Ya!.');
  }

  return data as BackupPayload;
}

export function exportFilename(
  prefix: string,
  from: string,
  to: string,
  extension: string,
): string {
  const range = from === to ? from : `${from}_${to}`;
  return `ahorra-ya-${prefix}-${range}.${extension}`;
}
