import { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  CalendarClock,
  Check,
  Copy,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import { db } from '../db/db';
import type { Budget, Recurring, RecurringFrequency } from '../db/types';
import { FREQUENCY_LABELS } from '../db/types';
import {
  addFrequency,
  currentMonth,
  frequencyLabel,
  monthLabel,
  shiftMonth,
  shortDate,
  todayISO,
} from '../lib/dates';
import { budgetSpent, categoryById } from '../lib/analytics';
import {
  centsToInput,
  currencySymbol,
  formatMoney,
  parseAmountToCents,
} from '../lib/money';
import { uid } from '../lib/ids';
import MonthPicker from '../components/MonthPicker';
import ModalShell from '../components/ModalShell';
import { useUI } from '../context/UIProvider';

type Tab = 'presupuestos' | 'recurrentes';

export default function Budgets() {
  const [searchParams, setSearchParams] = useSearchParams();
  const tab: Tab =
    searchParams.get('tab') === 'recurrentes'
      ? 'recurrentes'
      : 'presupuestos';

  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];
  const accounts = useLiveQuery(() => db.accounts.toArray(), []) ?? [];
  const transactions = useLiveQuery(() => db.transactions.toArray(), []) ?? [];
  const allBudgets = useLiveQuery(() => db.budgets.toArray(), []) ?? [];
  const recurring = useLiveQuery(() => db.recurring.toArray(), []) ?? [];
  const settings = useLiveQuery(() => db.settings.get('app'), []);
  const { showToast } = useUI();

  const [month, setMonth] = useState(currentMonth());
  const [budgetModal, setBudgetModal] = useState<{
    open: boolean;
    budget?: Budget;
    categoryId?: string;
  }>({ open: false });
  const [recurringModal, setRecurringModal] = useState<{
    open: boolean;
    item?: Recurring;
  }>({ open: false });

  const currency = settings?.currency || 'PEN';
  const locale = settings?.locale || 'es-PE';

  const currentBudgets = useMemo(
    () => allBudgets.filter((budget) => budget.month === month),
    [allBudgets, month],
  );

  const expenseCategories = useMemo(() => {
    const budgetedIds = new Set(
      currentBudgets.map((budget) => budget.categoryId),
    );
    return categories
      .filter(
        (category) =>
          category.kind === 'expense' &&
          (!category.archived || budgetedIds.has(category.id)),
      )
      .sort((a, b) => a.name.localeCompare(b.name));
  }, [categories, currentBudgets]);

  const budgetRows = useMemo(() => {
    const byCategory = new Map(
      currentBudgets.map((budget) => [budget.categoryId, budget]),
    );
    return expenseCategories
      .map((category) => ({
        category,
        budget: byCategory.get(category.id),
      }))
      .sort((a, b) => {
        if (Boolean(a.budget) !== Boolean(b.budget)) {
          return a.budget ? -1 : 1;
        }
        return a.category.name.localeCompare(b.category.name);
      });
  }, [expenseCategories, currentBudgets]);

  const budgetTotal = currentBudgets.reduce(
    (sum, budget) => sum + budget.limit,
    0,
  );
  const budgetUsed = currentBudgets.reduce(
    (sum, budget) =>
      sum + budgetSpent(transactions, budget.categoryId, month),
    0,
  );
  const budgetPercent =
    budgetTotal > 0 ? Math.min(100, (budgetUsed / budgetTotal) * 100) : 0;

  const pending = useMemo(
    () =>
      recurring
        .filter(
          (item) =>
            item.active &&
            item.nextDate <= todayISO() &&
            (!item.endDate || item.nextDate <= item.endDate),
        )
        .sort((a, b) => a.nextDate.localeCompare(b.nextDate)),
    [recurring],
  );

  const activeRecurring = useMemo(
    () =>
      [...recurring].sort((a, b) => {
        if (a.active !== b.active) return a.active ? -1 : 1;
        return a.nextDate.localeCompare(b.nextDate);
      }),
    [recurring],
  );

  const setTab = (value: Tab) => {
    if (value === 'recurrentes') {
      setSearchParams({ tab: 'recurrentes' });
    } else {
      setSearchParams({});
    }
  };

  const copyPreviousMonth = async () => {
    const previous = shiftMonth(month, -1);
    const previousBudgets = allBudgets.filter(
      (budget) => budget.month === previous,
    );
    const existing = new Set(currentBudgets.map((budget) => budget.categoryId));
    const toCopy = previousBudgets.filter(
      (budget) => !existing.has(budget.categoryId),
    );

    if (toCopy.length === 0) {
      showToast('No hay presupuestos nuevos para copiar del mes anterior.');
      return;
    }

    const now = new Date().toISOString();
    await db.budgets.bulkAdd(
      toCopy.map((budget) => ({
        ...budget,
        id: uid(),
        month,
        createdAt: now,
      })),
    );
    showToast(
      `${toCopy.length} ${
        toCopy.length === 1 ? 'presupuesto copiado' : 'presupuestos copiados'
      }.`,
    );
  };

  const confirmRecurring = async (item: Recurring) => {
    const category = categoryById(categories, item.categoryId);
    const label = item.note || category?.name || 'Pago recurrente';
    if (
      !window.confirm(
        `¿Registrar "${label}" por ${formatMoney(
          item.amount,
          currency,
          locale,
        )}?`,
      )
    ) {
      return;
    }

    const existing = await db.transactions
      .where('recurringId')
      .equals(item.id)
      .and((transaction) => transaction.date === item.nextDate)
      .first();

    const now = new Date().toISOString();
    if (!existing) {
      await db.transactions.add({
        id: uid(),
        type: item.type,
        amount: item.amount,
        date: item.nextDate,
        accountId: item.accountId,
        categoryId: item.categoryId,
        note: item.note,
        recurringId: item.id,
        createdAt: now,
        updatedAt: now,
      });
    }

    const nextDate = addFrequency(
      item.nextDate,
      item.frequency,
      item.interval,
    );
    const stillActive = !item.endDate || nextDate <= item.endDate;

    await db.recurring.update(item.id, {
      nextDate,
      lastPostedDate: item.nextDate,
      active: stillActive,
    });

    showToast(
      existing
        ? 'Ese periodo ya estaba registrado; se avanzó el recurrente.'
        : 'Pago recurrente registrado.',
    );
  };

  const toggleRecurring = async (item: Recurring) => {
    await db.recurring.update(item.id, { active: !item.active });
    showToast(item.active ? 'Recurrente pausado.' : 'Recurrente activado.');
  };

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">Presupuesto</h1>
          <p className="page-subtitle">
            {tab === 'presupuestos'
              ? 'Límites mensuales por categoría'
              : 'Pagos que se repiten'}
          </p>
        </div>
      </div>

      <div className="tabs" role="tablist">
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'presupuestos'}
          className={`tab${tab === 'presupuestos' ? ' active' : ''}`}
          onClick={() => setTab('presupuestos')}
        >
          Presupuestos
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={tab === 'recurrentes'}
          className={`tab${tab === 'recurrentes' ? ' active' : ''}`}
          onClick={() => setTab('recurrentes')}
        >
          Recurrentes
          {pending.length > 0 && <span className="badge">{pending.length}</span>}
        </button>
      </div>

      {tab === 'presupuestos' ? (
        <>
          <div className="month-row">
            <MonthPicker month={month} onChange={setMonth} />
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={copyPreviousMonth}
              title="Copiar presupuestos del mes anterior"
              aria-label="Copiar presupuestos del mes anterior"
            >
              <Copy size={15} /> Copiar
            </button>
          </div>

          <section className="card">
            <div className="card-head">
              <h2>{monthLabel(month)}</h2>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setBudgetModal({ open: true })}
              >
                <Plus size={15} /> Asignar
              </button>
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
              {budgetTotal === 0
                ? 'Asigna un límite a tus categorías para controlar el gasto.'
                : budgetUsed > budgetTotal
                  ? `Te pasaste por ${formatMoney(
                      budgetUsed - budgetTotal,
                      currency,
                      locale,
                    )}`
                  : `Disponible: ${formatMoney(
                      budgetTotal - budgetUsed,
                      currency,
                      locale,
                    )}`}
            </p>
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Categorías</h2>
            </div>
            <div className="budget-list">
              {budgetRows.map(({ category, budget }) => {
                const spent = budget
                  ? budgetSpent(transactions, category.id, month)
                  : 0;
                const percent = budget
                  ? Math.min(100, (spent / budget.limit) * 100)
                  : 0;
                return (
                  <div
                    className={`budget-row${category.archived ? ' archived' : ''}`}
                    key={category.id}
                  >
                    <div className="budget-head">
                      <span
                        className="tx-icon"
                        style={{
                          backgroundColor: `${category.color}1f`,
                          color: category.color,
                        }}
                        aria-hidden="true"
                      >
                        {category.icon}
                      </span>
                      <div className="budget-title">
                        <strong>
                          {category.name}
                          {category.archived ? ' · Archivada' : ''}
                        </strong>
                        <span className="muted">
                          {budget
                            ? `${formatMoney(
                                spent,
                                currency,
                                locale,
                              )} de ${formatMoney(
                                budget.limit,
                                currency,
                                locale,
                              )}`
                            : 'Sin límite asignado'}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="icon-button"
                        aria-label={
                          budget
                            ? `Editar presupuesto de ${category.name}`
                            : `Asignar presupuesto a ${category.name}`
                        }
                        onClick={() =>
                          setBudgetModal({
                            open: true,
                            budget,
                            categoryId: category.id,
                          })
                        }
                      >
                        {budget ? <Pencil size={16} /> : <Plus size={17} />}
                      </button>
                    </div>
                    {budget && (
                      <>
                        <div className="progress">
                          <span
                            className={`progress-fill${
                              spent > budget.limit
                                ? ' danger'
                                : percent >= 75
                                  ? ' warn'
                                  : ''
                            }`}
                            style={{ width: `${percent}%` }}
                          />
                        </div>
                        <p className="progress-caption">
                          {spent > budget.limit
                            ? `Te pasaste por ${formatMoney(
                                spent - budget.limit,
                                currency,
                                locale,
                              )}`
                            : `Te queda ${formatMoney(
                                budget.limit - spent,
                                currency,
                                locale,
                              )}`}
                          <span className="muted"> · {Math.round(percent)} %</span>
                        </p>
                      </>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
        </>
      ) : (
        <>
          <section className={`card${pending.length > 0 ? ' card-warm' : ''}`}>
            <div className="card-head">
              <h2>Pendientes</h2>
              <span className="muted">{pending.length}</span>
            </div>
            {pending.length > 0 ? (
              <div className="pending-list">
                {pending.map((item) => {
                  const category = categoryById(categories, item.categoryId);
                  const account = accounts.find(
                    (accountItem) => accountItem.id === item.accountId,
                  );
                  return (
                    <div className="pending-row" key={item.id}>
                      <span
                        className="tx-icon"
                        style={{
                          backgroundColor: `${category?.color || '#64748b'}1f`,
                          color: category?.color || '#64748b',
                        }}
                        aria-hidden="true"
                      >
                        {category?.icon || '🔁'}
                      </span>
                      <div className="pending-main">
                        <strong>
                          {item.note || category?.name || 'Pago recurrente'}
                        </strong>
                        <span className="muted">
                          {shortDate(item.nextDate)} ·{' '}
                          {formatMoney(item.amount, currency, locale)} ·{' '}
                          {account?.name || '—'}
                        </span>
                      </div>
                      <button
                        type="button"
                        className="btn btn-primary btn-sm"
                        onClick={() => confirmRecurring(item)}
                      >
                        <Check size={15} /> Registrar
                      </button>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty compact">
                <span className="empty-icon" aria-hidden="true">
                  <CalendarClock size={24} />
                </span>
                <p className="empty-text">
                  No tienes pagos pendientes. Los recurrentes aparecerán aquí
                  cuando llegue su fecha.
                </p>
              </div>
            )}
          </section>

          <section className="card">
            <div className="card-head">
              <h2>Todos los recurrentes</h2>
              <button
                type="button"
                className="btn btn-primary btn-sm"
                onClick={() => setRecurringModal({ open: true })}
              >
                <Plus size={15} /> Nuevo
              </button>
            </div>
            {activeRecurring.length > 0 ? (
              <div className="recurring-list">
                {activeRecurring.map((item) => {
                  const category = categoryById(categories, item.categoryId);
                  const account = accounts.find(
                    (accountItem) => accountItem.id === item.accountId,
                  );
                  return (
                    <div
                      className={`recurring-row${
                        item.active ? '' : ' paused'
                      }`}
                      key={item.id}
                    >
                      <span
                        className="tx-icon"
                        style={{
                          backgroundColor: `${category?.color || '#64748b'}1f`,
                          color: category?.color || '#64748b',
                        }}
                        aria-hidden="true"
                      >
                        {category?.icon || '🔁'}
                      </span>
                      <div className="recurring-main">
                        <strong>
                          {item.note || category?.name || 'Recurrente'}
                        </strong>
                        <span className="muted">
                          {frequencyLabel(item.frequency, item.interval)} ·{' '}
                          {account?.name || '—'}
                        </span>
                        <span className="recurring-amount">
                          {formatMoney(item.amount, currency, locale)} ·{' '}
                          {item.active
                            ? `Próximo ${shortDate(item.nextDate)}`
                            : 'Pausado'}
                        </span>
                      </div>
                      <div className="row-actions">
                        <button
                          type="button"
                          className={`switch${item.active ? ' on' : ''}`}
                          onClick={() => toggleRecurring(item)}
                          aria-label={
                            item.active
                              ? 'Pausar recurrente'
                              : 'Activar recurrente'
                          }
                          aria-pressed={item.active}
                        >
                          <span />
                        </button>
                        <button
                          type="button"
                          className="icon-button"
                          aria-label="Editar recurrente"
                          onClick={() =>
                            setRecurringModal({ open: true, item })
                          }
                        >
                          <Pencil size={16} />
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              <div className="empty compact">
                <span className="empty-icon" aria-hidden="true">
                  <CalendarClock size={24} />
                </span>
                <p className="empty-text">
                  Crea un recurrente para sueldo, alquiler, servicios o
                  suscripciones.
                </p>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => setRecurringModal({ open: true })}
                >
                  <Plus size={15} /> Crear recurrente
                </button>
              </div>
            )}
          </section>
        </>
      )}

      {budgetModal.open && (
        <BudgetModal
          month={month}
          budget={budgetModal.budget}
          initialCategoryId={budgetModal.categoryId}
          onClose={() => setBudgetModal({ open: false })}
        />
      )}

      {recurringModal.open && (
        <RecurringModal
          item={recurringModal.item}
          onClose={() => setRecurringModal({ open: false })}
        />
      )}
    </div>
  );
}

function BudgetModal({
  month,
  budget,
  initialCategoryId,
  onClose,
}: {
  month: string;
  budget?: Budget;
  initialCategoryId?: string;
  onClose: () => void;
}) {
  const categories = useLiveQuery(
    () =>
      db.categories
        .filter((category) => category.kind === 'expense')
        .toArray(),
    [],
  ) ?? [];
  const settings = useLiveQuery(() => db.settings.get('app'), []);
  const { showToast } = useUI();
  const [categoryId, setCategoryId] = useState(
    budget?.categoryId || initialCategoryId || '',
  );
  const [limit, setLimit] = useState(
    budget ? centsToInput(budget.limit) : '',
  );
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const currency = settings?.currency || 'PEN';
  const locale = settings?.locale || 'es-PE';
  const symbol = currencySymbol(currency, locale);

  const availableCategories = useMemo(
    () =>
      categories.filter(
        (category) => !category.archived || category.id === categoryId,
      ),
    [categories, categoryId],
  );

  useEffect(() => {
    if (!categoryId && availableCategories.length > 0) {
      setCategoryId(availableCategories[0].id);
    }
  }, [availableCategories, categoryId]);

  const handleSave = async () => {
    setError('');
    const cents = parseAmountToCents(limit);
    if (!categoryId) {
      setError('Selecciona una categoría.');
      return;
    }
    if (cents <= 0) {
      setError('Ingresa un límite mayor a cero.');
      return;
    }

    setSaving(true);
    try {
      const existing = budget
        ? budget
        : await db.budgets
            .where('[month+categoryId]')
            .equals([month, categoryId])
            .first();

      if (existing) {
        await db.budgets.update(existing.id, { limit: cents });
      } else {
        await db.budgets.add({
          id: uid(),
          month,
          categoryId,
          limit: cents,
          createdAt: new Date().toISOString(),
        });
      }

      onClose();
      showToast(budget ? 'Presupuesto actualizado.' : 'Presupuesto asignado.');
    } catch {
      setError('No se pudo guardar el presupuesto.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!budget) return;
    if (!window.confirm('¿Quitar este presupuesto del mes?')) return;
    await db.budgets.delete(budget.id);
    onClose();
    showToast('Presupuesto eliminado.');
  };

  return (
    <ModalShell title={budget ? 'Editar presupuesto' : 'Asignar presupuesto'} onClose={onClose}>
      <div className="modal-body">
        <label className="field">
          <span className="label">Categoría</span>
          <select
            className="select"
            value={categoryId}
            onChange={(event) => setCategoryId(event.target.value)}
            disabled={Boolean(budget)}
          >
            {availableCategories.map((category) => (
              <option key={category.id} value={category.id}>
                {category.icon} {category.name}
              </option>
            ))}
          </select>
        </label>

        <label className="field">
          <span className="label">Límite mensual</span>
          <div className="input-with-prefix">
            <span>{symbol}</span>
            <input
              className="input"
              inputMode="decimal"
              placeholder="0.00"
              value={limit}
              onChange={(event) => setLimit(event.target.value)}
            />
          </div>
        </label>

        <p className="form-hint">
          El límite aplica solo a {monthLabel(month)} y a la categoría
          seleccionada.
        </p>
        {error && <p className="form-error">{error}</p>}
      </div>

      <div className="modal-actions">
        {budget && (
          <button
            type="button"
            className="btn btn-danger-ghost"
            onClick={handleDelete}
          >
            <Trash2 size={16} /> Quitar
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary grow"
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </ModalShell>
  );
}

function RecurringModal({
  item,
  onClose,
}: {
  item?: Recurring;
  onClose: () => void;
}) {
  const accounts = useLiveQuery(() => db.accounts.toArray(), []) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];
  const settings = useLiveQuery(() => db.settings.get('app'), []);
  const { showToast } = useUI();

  const [type, setType] = useState<'income' | 'expense'>(
    item?.type || 'expense',
  );
  const [amount, setAmount] = useState(
    item ? centsToInput(item.amount) : '',
  );
  const [accountId, setAccountId] = useState(item?.accountId || '');
  const [categoryId, setCategoryId] = useState(item?.categoryId || '');
  const [note, setNote] = useState(item?.note || '');
  const [frequency, setFrequency] = useState<RecurringFrequency>(
    item?.frequency || 'monthly',
  );
  const [interval, setInterval] = useState(String(item?.interval || 1));
  const [startDate, setStartDate] = useState(item?.startDate || todayISO());
  const [endDate, setEndDate] = useState(item?.endDate || '');
  const [active, setActive] = useState(item?.active ?? true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const currency = settings?.currency || 'PEN';
  const locale = settings?.locale || 'es-PE';
  const symbol = currencySymbol(currency, locale);

  const availableAccounts = useMemo(
    () =>
      accounts.filter(
        (account) => !account.archived || account.id === accountId,
      ),
    [accounts, accountId],
  );

  const filteredCategories = useMemo(
    () =>
      categories.filter(
        (category) =>
          (type === 'income'
            ? category.kind === 'income'
            : category.kind === 'expense') &&
          (!category.archived || category.id === categoryId),
      ),
    [categories, type, categoryId],
  );

  useEffect(() => {
    if (!accountId && availableAccounts.length > 0) {
      setAccountId(availableAccounts[0].id);
    }
  }, [availableAccounts, accountId]);

  useEffect(() => {
    const current = categories.find((category) => category.id === categoryId);
    const kind = type === 'income' ? 'income' : 'expense';
    if (!current || current.kind !== kind) {
      const first = categories.find(
        (category) => category.kind === kind && !category.archived,
      );
      setCategoryId(first?.id || '');
    }
  }, [type, categories, categoryId]);

  const handleSave = async () => {
    setError('');
    const cents = parseAmountToCents(amount);
    if (cents <= 0) {
      setError('Ingresa un monto mayor a cero.');
      return;
    }
    if (!accountId) {
      setError('Selecciona una cuenta.');
      return;
    }
    if (!categoryId) {
      setError('Selecciona una categoría.');
      return;
    }
    if (!startDate) {
      setError('Elige una fecha de inicio.');
      return;
    }
    if (endDate && endDate < startDate) {
      setError('La fecha final no puede ser anterior a la de inicio.');
      return;
    }

    setSaving(true);
    try {
      const step = Math.max(1, Number.parseInt(interval, 10) || 1);
      const now = new Date().toISOString();
      const payload = {
        type,
        amount: cents,
        accountId,
        categoryId,
        note: note.trim() || undefined,
        frequency,
        interval: step,
        startDate,
        endDate: endDate || undefined,
        active,
      };

      if (item) {
        const nextDate = item.lastPostedDate ? item.nextDate : startDate;
        await db.recurring.update(item.id, { ...payload, nextDate });
      } else {
        await db.recurring.add({
          id: uid(),
          ...payload,
          nextDate: startDate,
          createdAt: now,
        });
      }

      onClose();
      showToast(item ? 'Recurrente actualizado.' : 'Recurrente creado.');
    } catch {
      setError('No se pudo guardar el recurrente.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!item) return;
    if (
      !window.confirm(
        '¿Eliminar este recurrente? Los movimientos ya registrados se conservan.',
      )
    ) {
      return;
    }
    await db.recurring.delete(item.id);
    onClose();
    showToast('Recurrente eliminado.');
  };

  return (
    <ModalShell
      title={item ? 'Editar recurrente' : 'Nuevo recurrente'}
      onClose={onClose}
    >
      <div className="modal-body">
        <div className="segmented" role="group" aria-label="Tipo">
          <button
            type="button"
            className={type === 'expense' ? 'active' : ''}
            onClick={() => setType('expense')}
          >
            Gasto
          </button>
          <button
            type="button"
            className={type === 'income' ? 'active' : ''}
            onClick={() => setType('income')}
          >
            Ingreso
          </button>
        </div>

        <label className="amount-field">
          <span className="amount-symbol">{symbol}</span>
          <input
            className="amount-input"
            inputMode="decimal"
            placeholder="0.00"
            value={amount}
            onChange={(event) => setAmount(event.target.value)}
            aria-label="Monto"
          />
        </label>

        <div className="two-col">
          <label className="field">
            <span className="label">Cuenta</span>
            <select
              className="select"
              value={accountId}
              onChange={(event) => setAccountId(event.target.value)}
            >
              {availableAccounts.map((account) => (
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
              value={categoryId}
              onChange={(event) => setCategoryId(event.target.value)}
            >
              {filteredCategories.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.icon} {category.name}
                </option>
              ))}
            </select>
          </label>
        </div>

        <label className="field">
          <span className="label">Nota</span>
          <input
            className="input"
            type="text"
            placeholder="Ej. Alquiler, Netflix, sueldo"
            value={note}
            onChange={(event) => setNote(event.target.value)}
            maxLength={120}
          />
        </label>

        <div className="two-col">
          <label className="field">
            <span className="label">Frecuencia</span>
            <select
              className="select"
              value={frequency}
              onChange={(event) =>
                setFrequency(event.target.value as RecurringFrequency)
              }
            >
              {(
                Object.keys(FREQUENCY_LABELS) as RecurringFrequency[]
              ).map((value) => (
                <option key={value} value={value}>
                  {FREQUENCY_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="label">Cada</span>
            <input
              className="input"
              type="number"
              min={1}
              step={1}
              value={interval}
              onChange={(event) => setInterval(event.target.value)}
            />
          </label>
        </div>

        <div className="two-col">
          <label className="field">
            <span className="label">Inicio</span>
            <input
              className="input"
              type="date"
              value={startDate}
              onChange={(event) => setStartDate(event.target.value)}
            />
          </label>
          <label className="field">
            <span className="label">Fin (opcional)</span>
            <input
              className="input"
              type="date"
              value={endDate}
              onChange={(event) => setEndDate(event.target.value)}
            />
          </label>
        </div>

        <label className="check-row">
          <input
            type="checkbox"
            checked={active}
            onChange={(event) => setActive(event.target.checked)}
          />
          <span>Activo</span>
        </label>

        <p className="form-hint">
          La app te avisará cuando llegue la fecha. Tú decides si registrarlo.
        </p>
        {error && <p className="form-error">{error}</p>}
      </div>

      <div className="modal-actions">
        {item && (
          <button
            type="button"
            className="btn btn-danger-ghost"
            onClick={handleDelete}
          >
            <Trash2 size={16} /> Eliminar
          </button>
        )}
        <button
          type="button"
          className="btn btn-primary grow"
          onClick={handleSave}
          disabled={saving}
        >
          {saving ? 'Guardando…' : 'Guardar'}
        </button>
      </div>
    </ModalShell>
  );
}
