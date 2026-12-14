import { useEffect, useMemo, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { X } from 'lucide-react';
import { db } from '../db/db';
import type { Transaction, TransactionType } from '../db/types';
import { useUI } from '../context/UIProvider';
import { todayISO } from '../lib/dates';
import {
  centsToInput,
  currencySymbol,
  formatMoney,
  parseAmountToCents,
} from '../lib/money';
import { uid } from '../lib/ids';

const TYPES: Array<{ value: TransactionType; label: string }> = [
  { value: 'expense', label: 'Gasto' },
  { value: 'income', label: 'Ingreso' },
  { value: 'transfer', label: 'Transferencia' },
];

export default function TransactionModal() {
  const { transactionModal, closeTransaction, showToast } = useUI();
  const { open, transaction } = transactionModal;
  const accounts = useLiveQuery(() => db.accounts.toArray(), []);
  const categories = useLiveQuery(() => db.categories.toArray(), []);
  const settings = useLiveQuery(() => db.settings.get('app'), []);

  const [type, setType] = useState<TransactionType>('expense');
  const [amount, setAmount] = useState('');
  const [accountId, setAccountId] = useState('');
  const [toAccountId, setToAccountId] = useState('');
  const [categoryId, setCategoryId] = useState('');
  const [date, setDate] = useState(todayISO());
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const currency = settings?.currency || 'PEN';
  const locale = settings?.locale || 'es-PE';
  const symbol = currencySymbol(currency, locale);

  const allAccounts = accounts ?? [];
  const allCategories = categories ?? [];

  const availableAccounts = useMemo(
    () =>
      allAccounts.filter(
        (account) =>
          !account.archived ||
          account.id === accountId ||
          account.id === toAccountId,
      ),
    [allAccounts, accountId, toAccountId],
  );

  const filteredCategories = useMemo(
    () =>
      allCategories.filter(
        (category) =>
          (type === 'income'
            ? category.kind === 'income'
            : category.kind === 'expense') &&
          (!category.archived || category.id === categoryId),
      ),
    [allCategories, type, categoryId],
  );

  useEffect(() => {
    if (!open) return;
    const defaults = transactionModal.defaults;
    setType(transaction?.type ?? defaults?.type ?? 'expense');
    setAmount(transaction ? centsToInput(transaction.amount) : '');
    setAccountId(transaction?.accountId ?? defaults?.accountId ?? '');
    setToAccountId(transaction?.toAccountId ?? '');
    setCategoryId(transaction?.categoryId ?? defaults?.categoryId ?? '');
    setDate(transaction?.date ?? defaults?.date ?? todayISO());
    setNote(transaction?.note ?? defaults?.note ?? '');
    setError('');
  }, [open, transaction, transactionModal.defaults]);

  useEffect(() => {
    if (!open) return;
    if (!accountId && availableAccounts.length > 0) {
      setAccountId(availableAccounts[0].id);
    }
    if (availableAccounts.length > 1 && !toAccountId) {
      setToAccountId(availableAccounts[1].id);
    }
    if (availableAccounts.length === 1 && !toAccountId) {
      setToAccountId(availableAccounts[0].id);
    }
  }, [open, accountId, toAccountId, availableAccounts]);

  useEffect(() => {
    if (!open || type === 'transfer') return;
    const current = allCategories.find(
      (category) => category.id === categoryId,
    );
    const kind = type === 'income' ? 'income' : 'expense';
    if (!current || current.kind !== kind) {
      const first = allCategories.find(
        (category) => category.kind === kind && !category.archived,
      );
      setCategoryId(first?.id ?? '');
    }
  }, [open, type, categoryId, allCategories]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape') closeTransaction();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, closeTransaction]);

  useEffect(() => {
    if (!open) return;
    const previous = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => {
      document.body.style.overflow = previous;
    };
  }, [open]);

  if (!open) return null;

  const handleSave = async () => {
    setError('');
    const cents = parseAmountToCents(amount);

    if (cents <= 0) {
      setError('Ingresa un monto mayor a cero.');
      return;
    }
    if (!date) {
      setError('Elige una fecha.');
      return;
    }
    if (!accountId) {
      setError('Selecciona una cuenta.');
      return;
    }
    if (type === 'transfer' && (!toAccountId || toAccountId === accountId)) {
      setError('Elige dos cuentas diferentes para la transferencia.');
      return;
    }
    if (type !== 'transfer' && !categoryId) {
      setError('Selecciona una categoría.');
      return;
    }

    setSaving(true);
    try {
      const now = new Date().toISOString();
      const payload: Omit<Transaction, 'id' | 'createdAt'> = {
        type,
        amount: cents,
        date,
        accountId,
        toAccountId: type === 'transfer' ? toAccountId : undefined,
        categoryId: type === 'transfer' ? undefined : categoryId,
        note: note.trim() || undefined,
        recurringId: transaction?.recurringId,
        updatedAt: now,
      };

      if (transaction) {
        await db.transactions.put({
          ...transaction,
          ...payload,
        });
      } else {
        await db.transactions.add({
          id: uid(),
          ...payload,
          createdAt: now,
        });
      }

      closeTransaction();
      showToast(
        transaction ? 'Movimiento actualizado' : 'Movimiento guardado',
      );
    } catch {
      setError('No se pudo guardar. Intenta de nuevo.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!transaction) return;
    if (!window.confirm('¿Eliminar este movimiento?')) return;

    await db.transactions.delete(transaction.id);
    closeTransaction();
    showToast('Movimiento eliminado', {
      label: 'Deshacer',
      onClick: async () => {
        await db.transactions.add(transaction);
        showToast('Movimiento restaurado');
      },
    });
  };

  const parsedCents = parseAmountToCents(amount);

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onMouseDown={(event) => {
        if (event.target === event.currentTarget) closeTransaction();
      }}
    >
      <div
        className="modal sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="transaction-modal-title"
      >
        <div className="modal-head">
          <h2 id="transaction-modal-title">
            {transaction ? 'Editar movimiento' : 'Nuevo movimiento'}
          </h2>
          <button
            type="button"
            className="icon-button"
            onClick={closeTransaction}
            aria-label="Cerrar"
          >
            <X size={20} />
          </button>
        </div>

        <div className="modal-body">
          <div className="segmented" role="group" aria-label="Tipo de movimiento">
            {TYPES.map((item) => (
              <button
                key={item.value}
                type="button"
                className={type === item.value ? 'active' : ''}
                onClick={() => setType(item.value)}
              >
                {item.label}
              </button>
            ))}
          </div>

          <label className="amount-field">
            <span className="amount-symbol">{symbol}</span>
            <input
              className="amount-input"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0.00"
              value={amount}
              onChange={(event) => setAmount(event.target.value)}
              aria-label="Monto"
            />
          </label>
          {parsedCents > 0 && (
            <p className="amount-preview">
              {formatMoney(parsedCents, currency, locale)}
            </p>
          )}

          {type !== 'transfer' ? (
            <div className="field">
              <span className="label">Categoría</span>
              {filteredCategories.length > 0 ? (
                <div className="chip-row" role="listbox" aria-label="Categoría">
                  {filteredCategories.map((category) => (
                    <button
                      key={category.id}
                      type="button"
                      role="option"
                      aria-selected={categoryId === category.id}
                      className={`chip${
                        categoryId === category.id ? ' active' : ''
                      }`}
                      onClick={() => setCategoryId(category.id)}
                    >
                      <span aria-hidden="true">{category.icon}</span>
                      {category.name}
                    </button>
                  ))}
                </div>
              ) : (
                <p className="form-hint">
                  No hay categorías de este tipo. Crea una en Ajustes.
                </p>
              )}
            </div>
          ) : null}

          {type === 'transfer' ? (
            <div className="two-col">
              <label className="field">
                <span className="label">Desde</span>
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
                <span className="label">Hacia</span>
                <select
                  className="select"
                  value={toAccountId}
                  onChange={(event) => setToAccountId(event.target.value)}
                >
                  {availableAccounts.map((account) => (
                    <option key={account.id} value={account.id}>
                      {account.name}
                    </option>
                  ))}
                </select>
              </label>
            </div>
          ) : (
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
          )}

          <div className="two-col">
            <label className="field">
              <span className="label">Fecha</span>
              <input
                type="date"
                className="input"
                value={date}
                onChange={(event) => setDate(event.target.value)}
              />
            </label>
            <label className="field">
              <span className="label">Nota</span>
              <input
                type="text"
                className="input"
                placeholder="Opcional"
                value={note}
                onChange={(event) => setNote(event.target.value)}
                maxLength={120}
              />
            </label>
          </div>

          {error && <p className="form-error">{error}</p>}
        </div>

        <div className="modal-actions">
          {transaction && (
            <button
              type="button"
              className="btn btn-danger-ghost"
              onClick={handleDelete}
            >
              Eliminar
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
      </div>
    </div>
  );
}
