import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  ArrowRight,
  CalendarClock,
  TrendingDown,
  TrendingUp,
  Wallet,
} from 'lucide-react';
import { db } from '../db/db';
import {
  currentMonth,
  monthLabel,
  monthRange,
  todayISO,
} from '../lib/dates';
import {
  accountBalance,
  budgetSpent,
  expensesByCategory,
  getTotals,
  sortTransactions,
} from '../lib/analytics';
import { formatMoney } from '../lib/money';
import MonthPicker from '../components/MonthPicker';
import CategoryDoughnut from '../components/CategoryDoughnut';
import TransactionRow from '../components/TransactionRow';
import { useUI } from '../context/UIProvider';

export default function Dashboard() {
  const accounts = useLiveQuery(() => db.accounts.toArray(), []) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];
  const transactions = useLiveQuery(() => db.transactions.toArray(), []) ?? [];
  const recurring = useLiveQuery(() => db.recurring.toArray(), []) ?? [];
  const settings = useLiveQuery(() => db.settings.get('app'), []);
  const { openTransaction } = useUI();

  const [month, setMonth] = useState(currentMonth());
  const { start, end } = monthRange(month);

  const monthTransactions = useMemo(
    () =>
      transactions.filter(
        (transaction) =>
          transaction.date >= start && transaction.date <= end,
      ),
    [transactions, start, end],
  );

  const budgets = useLiveQuery(
    () => db.budgets.where('month').equals(month).toArray(),
    [month],
  ) ?? [];

  const totals = getTotals(monthTransactions);
  const totalBalance = accounts.reduce(
    (sum, account) => sum + accountBalance(account, transactions),
    0,
  );
  const slices = expensesByCategory(monthTransactions, categories);
  const pending = recurring.filter(
    (item) =>
      item.active &&
      item.nextDate <= todayISO() &&
      (!item.endDate || item.nextDate <= item.endDate),
  );
  const recent = sortTransactions(transactions).slice(0, 5);

  const budgetTotal = budgets.reduce((sum, budget) => sum + budget.limit, 0);
  const budgetUsed = budgets.reduce(
    (sum, budget) =>
      sum + budgetSpent(monthTransactions, budget.categoryId, month),
    0,
  );
  const budgetPercent =
    budgetTotal > 0 ? Math.min(100, (budgetUsed / budgetTotal) * 100) : 0;

  const currency = settings?.currency || 'PEN';
  const locale = settings?.locale || 'es-PE';

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">Inicio</h1>
          <p className="page-subtitle">{monthLabel(month)}</p>
        </div>
      </div>

      <MonthPicker month={month} onChange={setMonth} />

      <section className="hero card">
        <div className="hero-label">
          <Wallet size={16} />
          <span>Saldo total</span>
        </div>
        <div
          className={`hero-amount${totalBalance < 0 ? ' negative' : ''}`}
        >
          {formatMoney(totalBalance, currency, locale)}
        </div>

        <div className="hero-row">
          <div className="hero-stat">
            <span className="hero-stat-label">
              <TrendingUp size={13} /> Ingresos
            </span>
            <span className="hero-stat-value income">
              {formatMoney(totals.income, currency, locale)}
            </span>
          </div>
          <div className="hero-stat">
            <span className="hero-stat-label">
              <TrendingDown size={13} /> Gastos
            </span>
            <span className="hero-stat-value expense">
              {formatMoney(totals.expense, currency, locale)}
            </span>
          </div>
          <div className="hero-stat">
            <span className="hero-stat-label">Balance del mes</span>
            <span
              className={`hero-stat-value${
                totals.balance < 0 ? ' negative' : ' positive'
              }`}
            >
              {formatMoney(totals.balance, currency, locale)}
            </span>
          </div>
        </div>
      </section>

      {pending.length > 0 && (
        <Link
          className="banner banner-warm"
          to="/presupuestos?tab=recurrentes"
        >
          <span className="banner-icon">
            <CalendarClock size={20} />
          </span>
          <span className="banner-content">
            <strong>
              {pending.length}{' '}
              {pending.length === 1
                ? 'pago recurrente pendiente'
                : 'pagos recurrentes pendientes'}
            </strong>
            <span>Revísalos y confirma el registro.</span>
          </span>
          <ArrowRight size={18} />
        </Link>
      )}

      {budgetTotal > 0 && (
        <section className="card">
          <div className="card-head">
            <h2>Presupuesto del mes</h2>
            <Link className="text-link" to="/presupuestos">
              Gestionar
            </Link>
          </div>
          <div className="budget-summary">
            <div>
              <span className="muted">Gastado</span>
              <strong>{formatMoney(budgetUsed, currency, locale)}</strong>
            </div>
            <div className="align-right">
              <span className="muted">Límite</span>
              <strong>{formatMoney(budgetTotal, currency, locale)}</strong>
            </div>
          </div>
          <div className="progress">
            <span
              className={`progress-fill${
                budgetUsed > budgetTotal
                  ? ' danger'
                  : budgetPercent >= 75
                    ? ' warn'
                    : ''
              }`}
              style={{ width: `${budgetPercent}%` }}
            />
          </div>
          <p className="progress-caption">
            {budgetUsed > budgetTotal
              ? `Te pasaste por ${formatMoney(
                  budgetUsed - budgetTotal,
                  currency,
                  locale,
                )}`
              : `Te queda ${formatMoney(
                  budgetTotal - budgetUsed,
                  currency,
                  locale,
                )} de presupuesto`}
          </p>
        </section>
      )}

      <section className="card">
        <div className="card-head">
          <h2>Gastos por categoría</h2>
          <Link className="text-link" to="/informes">
            Ver informe
          </Link>
        </div>
        <CategoryDoughnut
          slices={slices}
          currency={currency}
          locale={locale}
          height={210}
        />
      </section>

      <section className="card">
        <div className="card-head">
          <h2>Últimos movimientos</h2>
          <Link className="text-link" to="/movimientos">
            Ver todos
          </Link>
        </div>
        {recent.length > 0 ? (
          <div className="tx-list">
            {recent.map((transaction) => {
              const category = categories.find(
                (item) => item.id === transaction.categoryId,
              );
              const account = accounts.find(
                (item) => item.id === transaction.accountId,
              );
              const toAccount = accounts.find(
                (item) => item.id === transaction.toAccountId,
              );
              return (
                <TransactionRow
                  key={transaction.id}
                  transaction={transaction}
                  category={category}
                  account={account}
                  toAccount={toAccount}
                  currency={currency}
                  locale={locale}
                  showDate
                  onClick={() => openTransaction(transaction)}
                />
              );
            })}
          </div>
        ) : (
          <div className="empty">
            <span className="empty-icon" aria-hidden="true">
              <Wallet size={26} />
            </span>
            <p className="empty-text">
              Aún no tienes movimientos. Toca el botón <strong>+</strong> para
              registrar el primero.
            </p>
          </div>
        )}
      </section>
    </div>
  );
}
