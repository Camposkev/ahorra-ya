import { useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Search, SlidersHorizontal, X } from 'lucide-react';
import { db } from '../db/db';
import type { TransactionType } from '../db/types';
import { currentMonth, dayGroupLabel, monthRange } from '../lib/dates';
import {
  accountById,
  categoryById,
  getTotals,
  sortTransactions,
} from '../lib/analytics';
import { formatMoney } from '../lib/money';
import MonthPicker from '../components/MonthPicker';
import TransactionRow from '../components/TransactionRow';
import { useUI } from '../context/UIProvider';

type TypeFilter = 'all' | TransactionType;

const TYPE_FILTERS: Array<{ value: TypeFilter; label: string }> = [
  { value: 'all', label: 'Todos' },
  { value: 'income', label: 'Ingresos' },
  { value: 'expense', label: 'Gastos' },
  { value: 'transfer', label: 'Transferencias' },
];

export default function Transactions() {
  const accounts = useLiveQuery(() => db.accounts.toArray(), []) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];
  const transactions = useLiveQuery(() => db.transactions.toArray(), []) ?? [];
  const settings = useLiveQuery(() => db.settings.get('app'), []);
  const { openTransaction } = useUI();

  const [month, setMonth] = useState(currentMonth());
  const [allMonths, setAllMonths] = useState(false);
  const [search, setSearch] = useState('');
  const [typeFilter, setTypeFilter] = useState<TypeFilter>('all');
  const [accountFilter, setAccountFilter] = useState('');
  const [categoryFilter, setCategoryFilter] = useState('');
  const [showFilters, setShowFilters] = useState(false);

  const currency = settings?.currency || 'PEN';
  const locale = settings?.locale || 'es-PE';
  const { start, end } = monthRange(month);

  const filtered = useMemo(() => {
    const query = search.trim().toLowerCase();
    return sortTransactions(transactions).filter((transaction) => {
      if (!allMonths && (transaction.date < start || transaction.date > end)) {
        return false;
      }
      if (typeFilter !== 'all' && transaction.type !== typeFilter) {
        return false;
      }
      if (
        accountFilter &&
        transaction.accountId !== accountFilter &&
        transaction.toAccountId !== accountFilter
      ) {
        return false;
      }
      if (categoryFilter && transaction.categoryId !== categoryFilter) {
        return false;
      }
      if (query) {
        const category = categoryById(categories, transaction.categoryId);
        const account = accountById(accounts, transaction.accountId);
        const toAccount = accountById(accounts, transaction.toAccountId);
        const haystack = `${transaction.note || ''} ${category?.name || ''} ${
          account?.name || ''
        } ${toAccount?.name || ''}`.toLowerCase();
        if (!haystack.includes(query)) return false;
      }
      return true;
    });
  }, [
    transactions,
    allMonths,
    start,
    end,
    typeFilter,
    accountFilter,
    categoryFilter,
    search,
    categories,
    accounts,
  ]);

  const groups = useMemo(() => {
    const map = new Map<string, typeof filtered>();
    for (const transaction of filtered) {
      const list = map.get(transaction.date) || [];
      list.push(transaction);
      map.set(transaction.date, list);
    }
    return Array.from(map.entries());
  }, [filtered]);

  const totals = getTotals(filtered);
  const hasFilters =
    typeFilter !== 'all' ||
    Boolean(accountFilter) ||
    Boolean(categoryFilter) ||
    Boolean(search);

  const clearFilters = () => {
    setSearch('');
    setTypeFilter('all');
    setAccountFilter('');
    setCategoryFilter('');
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">Movimientos</h1>
          <p className="page-subtitle">
            {filtered.length}{' '}
            {filtered.length === 1 ? 'movimiento' : 'movimientos'} ·{' '}
            {allMonths ? 'Todo el historial' : 'Mes seleccionado'}
          </p>
        </div>
        <button
          type="button"
          className={`icon-button${showFilters ? ' active' : ''}`}
          onClick={() => setShowFilters((value) => !value)}
          aria-label="Mostrar filtros"
        >
          <SlidersHorizontal size={20} />
        </button>
      </div>

      <div className="month-row">
        <MonthPicker
          month={month}
          onChange={(value) => {
            setMonth(value);
            setAllMonths(false);
          }}
        />
        <button
          type="button"
          className={`btn btn-sm ${allMonths ? 'btn-primary' : 'btn-secondary'}`}
          onClick={() => setAllMonths((value) => !value)}
        >
          {allMonths ? 'Ver mes' : 'Ver todo'}
        </button>
      </div>

      <label className="search">
        <Search size={18} />
        <input
          type="search"
          placeholder="Buscar por nota, categoría o cuenta"
          value={search}
          onChange={(event) => setSearch(event.target.value)}
        />
        {search && (
          <button
            type="button"
            className="search-clear"
            onClick={() => setSearch('')}
            aria-label="Limpiar búsqueda"
          >
            <X size={16} />
          </button>
        )}
      </label>

      <div className="chip-row chip-row-scroll">
        {TYPE_FILTERS.map((filter) => (
          <button
            key={filter.value}
            type="button"
            className={`chip${typeFilter === filter.value ? ' active' : ''}`}
            onClick={() => setTypeFilter(filter.value)}
          >
            {filter.label}
          </button>
        ))}
      </div>

      {showFilters && (
        <div className="filters card">
          <label className="field">
            <span className="label">Cuenta</span>
            <select
              className="select"
              value={accountFilter}
              onChange={(event) => setAccountFilter(event.target.value)}
            >
              <option value="">Todas</option>
              {accounts.map((account) => (
                <option key={account.id} value={account.id}>
                  {account.name}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="label">Categoría</span>
            <select
              className="select"
              value={categoryFilter}
              onChange={(event) => setCategoryFilter(event.target.value)}
            >
              <option value="">Todas</option>
              {categories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.icon} {category.name}
                </option>
              ))}
            </select>
          </label>
          {hasFilters && (
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={clearFilters}
            >
              Limpiar filtros
            </button>
          )}
        </div>
      )}

      <div className="totals-bar">
        <div>
          <span className="muted">Ingresos</span>
          <strong className="income">
            {formatMoney(totals.income, currency, locale)}
          </strong>
        </div>
        <div>
          <span className="muted">Gastos</span>
          <strong className="expense">
            {formatMoney(totals.expense, currency, locale)}
          </strong>
        </div>
        <div>
          <span className="muted">Balance</span>
          <strong className={totals.balance < 0 ? 'negative' : 'positive'}>
            {formatMoney(totals.balance, currency, locale)}
          </strong>
        </div>
      </div>

      {groups.length > 0 ? (
        <div className="day-groups">
          {groups.map(([date, items]) => {
            const dayTotals = getTotals(items);
            return (
              <section key={date} className="day-group">
                <div className="day-head">
                  <h2>{dayGroupLabel(date)}</h2>
                  <span
                    className={
                      dayTotals.balance < 0 ? 'negative' : 'positive'
                    }
                  >
                    {formatMoney(dayTotals.balance, currency, locale)}
                  </span>
                </div>
                <div className="card tx-list">
                  {items.map((transaction) => (
                    <TransactionRow
                      key={transaction.id}
                      transaction={transaction}
                      category={categoryById(
                        categories,
                        transaction.categoryId,
                      )}
                      account={accountById(accounts, transaction.accountId)}
                      toAccount={accountById(
                        accounts,
                        transaction.toAccountId,
                      )}
                      currency={currency}
                      locale={locale}
                      onClick={() => openTransaction(transaction)}
                    />
                  ))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="empty card">
          <span className="empty-icon" aria-hidden="true">
            <Search size={26} />
          </span>
          <p className="empty-text">
            No hay movimientos con estos filtros. Prueba con otro periodo o
            limpia los filtros.
          </p>
          {hasFilters && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={clearFilters}
            >
              Limpiar filtros
            </button>
          )}
        </div>
      )}
    </div>
  );
}
