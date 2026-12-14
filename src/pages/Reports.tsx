import { useMemo, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  FileSpreadsheet,
  FileText,
  Share2,
  Table2,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import type { Chart as ChartInstance } from 'chart.js';
import { db } from '../db/db';
import type { AppSettings } from '../db/types';
import {
  currentMonth,
  getPeriod,
  lastMonths,
  monthRange,
  todayISO,
  type PeriodPreset,
} from '../lib/dates';
import {
  accountBalance,
  expensesByCategory,
  getTotals,
  monthlySeries,
} from '../lib/analytics';
import { formatMoney } from '../lib/money';
import {
  buildCSV,
  buildExcel,
  buildPDF,
  exportFilename,
  type ExportContext,
} from '../lib/exports';
import { shareFile } from '../lib/share';
import CategoryDoughnut from '../components/CategoryDoughnut';
import MonthlyBars from '../components/MonthlyBars';
import { useUI } from '../context/UIProvider';

const PRESETS: Array<{ value: PeriodPreset; label: string }> = [
  { value: 'this-month', label: 'Este mes' },
  { value: 'last-month', label: 'Mes anterior' },
  { value: 'last-3-months', label: '3 meses' },
  { value: 'this-year', label: 'Este año' },
  { value: 'custom', label: 'Personalizado' },
];

export default function Reports() {
  const transactions = useLiveQuery(() => db.transactions.toArray(), []) ?? [];
  const accounts = useLiveQuery(() => db.accounts.toArray(), []) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];
  const budgets = useLiveQuery(() => db.budgets.toArray(), []) ?? [];
  const settings = useLiveQuery(() => db.settings.get('app'), []);
  const { showToast } = useUI();

  const [preset, setPreset] = useState<PeriodPreset>('this-month');
  const [customFrom, setCustomFrom] = useState(
    monthRange(currentMonth()).start,
  );
  const [customTo, setCustomTo] = useState(todayISO());
  const [exporting, setExporting] = useState<string | null>(null);

  const chartRef = useRef<ChartInstance<'doughnut'> | null>(null);

  const period = getPeriod(preset, customFrom, customTo);
  const periodTransactions = useMemo(
    () =>
      transactions.filter(
        (transaction) =>
          transaction.date >= period.start &&
          transaction.date <= period.end,
      ),
    [transactions, period.start, period.end],
  );

  const totals = getTotals(periodTransactions);
  const slices = expensesByCategory(periodTransactions, categories);
  const series = useMemo(
    () => monthlySeries(transactions, lastMonths(6)),
    [transactions],
  );

  const currency = settings?.currency || 'PEN';
  const locale = settings?.locale || 'es-PE';

  const accountRows = accounts.map((account) => ({
    account,
    balance: accountBalance(account, transactions),
  }));

  const periodBudgets = budgets.filter(
    (budget) =>
      budget.month >= period.start.slice(0, 7) &&
      budget.month <= period.end.slice(0, 7),
  );

  const settingsValue: AppSettings =
    settings ?? {
      id: 'app',
      currency: 'PEN',
      locale: 'es-PE',
      theme: 'system',
    };

  const handleExport = async (kind: 'csv' | 'xlsx' | 'pdf') => {
    setExporting(kind);
    try {
      const context: ExportContext = {
        transactions: periodTransactions,
        allTransactions: transactions,
        accounts,
        categories,
        budgets: periodBudgets,
        settings: settingsValue,
        periodLabel: period.label,
        from: period.start,
        to: period.end,
      };

      let blob: Blob;
      let extension: string;
      let label: string;

      if (kind === 'csv') {
        blob = buildCSV(context);
        extension = 'csv';
        label = 'CSV';
      } else if (kind === 'xlsx') {
        blob = await buildExcel(context);
        extension = 'xlsx';
        label = 'Excel';
      } else {
        context.chartImage = chartRef.current?.toBase64Image();
        blob = await buildPDF(context);
        extension = 'pdf';
        label = 'PDF';
      }

      const filename = exportFilename(
        'reporte',
        period.start,
        period.end,
        extension,
      );
      const result = await shareFile(
        blob,
        filename,
        'Ahorra Ya!',
        `${label} de ${period.label}`,
      );

      if (result === 'cancelled') {
        showToast('Exportación cancelada.');
      } else if (result === 'shared') {
        showToast('Archivo compartido.');
      } else {
        showToast('Archivo descargado.');
      }
    } catch {
      showToast('No se pudo generar el archivo. Intenta de nuevo.');
    } finally {
      setExporting(null);
    }
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">Informes</h1>
          <p className="page-subtitle">{period.label}</p>
        </div>
      </div>

      <section className="card">
        <div className="chip-row">
          {PRESETS.map((item) => (
            <button
              key={item.value}
              type="button"
              className={`chip${preset === item.value ? ' active' : ''}`}
              onClick={() => setPreset(item.value)}
            >
              {item.label}
            </button>
          ))}
        </div>

        {preset === 'custom' && (
          <div className="two-col custom-range">
            <label className="field">
              <span className="label">Desde</span>
              <input
                type="date"
                className="input"
                value={customFrom}
                max={customTo}
                onChange={(event) => setCustomFrom(event.target.value)}
              />
            </label>
            <label className="field">
              <span className="label">Hasta</span>
              <input
                type="date"
                className="input"
                value={customTo}
                min={customFrom}
                onChange={(event) => setCustomTo(event.target.value)}
              />
            </label>
          </div>
        )}
      </section>

      <div className="stat-grid">
        <div className="stat-card">
          <span className="stat-label">
            <TrendingUp size={14} /> Ingresos
          </span>
          <strong className="stat-value income">
            {formatMoney(totals.income, currency, locale)}
          </strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">
            <TrendingDown size={14} /> Gastos
          </span>
          <strong className="stat-value expense">
            {formatMoney(totals.expense, currency, locale)}
          </strong>
        </div>
        <div className="stat-card">
          <span className="stat-label">
            <Wallet size={14} /> Balance
          </span>
          <strong
            className={`stat-value ${
              totals.balance < 0 ? 'negative' : 'positive'
            }`}
          >
            {formatMoney(totals.balance, currency, locale)}
          </strong>
        </div>
      </div>

      <section className="card">
        <div className="card-head">
          <h2>Gastos por categoría</h2>
        </div>
        <CategoryDoughnut
          slices={slices}
          currency={currency}
          locale={locale}
          height={230}
          chartRef={chartRef}
        />
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Ingresos vs. gastos</h2>
          <span className="muted">Últimos 6 meses</span>
        </div>
        <MonthlyBars series={series} locale={locale} height={230} />
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Saldos por cuenta</h2>
        </div>
        {accountRows.length > 0 ? (
          <div className="account-list">
            {accountRows.map(({ account, balance }) => (
              <div
                className={`account-row${account.archived ? ' archived' : ''}`}
                key={account.id}
              >
                <span
                  className="color-dot"
                  style={{ backgroundColor: account.color }}
                />
                <span className="account-name">
                  {account.name}
                  {account.archived ? ' · Archivada' : ''}
                </span>
                <strong className={balance < 0 ? 'negative' : ''}>
                  {formatMoney(balance, currency, locale)}
                </strong>
              </div>
            ))}
          </div>
        ) : (
          <p className="muted">No hay cuentas registradas.</p>
        )}
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Exportar</h2>
        </div>
        <p className="form-hint">
          Se exportan los movimientos del periodo seleccionado. En Android
          puedes compartir por WhatsApp, correo o Drive; en el navegador se
          descarga el archivo.
        </p>
        <div className="export-grid">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => handleExport('csv')}
            disabled={exporting !== null}
          >
            <Table2 size={18} />
            {exporting === 'csv' ? 'Generando…' : 'CSV'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => handleExport('xlsx')}
            disabled={exporting !== null}
          >
            <FileSpreadsheet size={18} />
            {exporting === 'xlsx' ? 'Generando…' : 'Excel'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => handleExport('pdf')}
            disabled={exporting !== null}
          >
            <FileText size={18} />
            {exporting === 'pdf' ? 'Generando…' : 'PDF'}
          </button>
        </div>
        <p className="export-note">
          <Share2 size={14} /> El respaldo completo en JSON está en Ajustes.
        </p>
      </section>
    </div>
  );
}
