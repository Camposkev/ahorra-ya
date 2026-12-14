import { useMemo, useRef, useState, type ChangeEvent } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import {
  Download,
  FileSpreadsheet,
  FileText,
  Pencil,
  Plus,
  ShieldCheck,
  Smartphone,
  Table2,
  Trash2,
  Upload,
} from 'lucide-react';
import { db } from '../db/db';
import type {
  Account,
  AccountType,
  AppSettings,
  Budget,
  Category,
  CategoryKind,
  Recurring,
  ThemeMode,
  Transaction,
} from '../db/types';
import { ACCOUNT_TYPE_LABELS } from '../db/types';
import { todayISO } from '../lib/dates';
import { accountBalance } from '../lib/analytics';
import {
  centsToInput,
  currencySymbol,
  formatMoney,
  parseAmountToCents,
} from '../lib/money';
import {
  buildBackup,
  buildCSV,
  buildExcel,
  buildPDF,
  exportFilename,
  parseBackup,
  type ExportContext,
} from '../lib/exports';
import { shareFile } from '../lib/share';
import { uid } from '../lib/ids';
import { useInstallPrompt } from '../hooks/useInstallPrompt';
import { useUI } from '../context/UIProvider';
import ModalShell from '../components/ModalShell';

const FALLBACK_SETTINGS: AppSettings = {
  id: 'app',
  currency: 'PEN',
  locale: 'es-PE',
  theme: 'system',
};

const THEME_OPTIONS: Array<{ value: ThemeMode; label: string }> = [
  { value: 'system', label: 'Según el sistema' },
  { value: 'light', label: 'Claro' },
  { value: 'dark', label: 'Oscuro' },
];

const CURRENCY_OPTIONS = [
  { value: 'PEN', label: 'Sol peruano (PEN)' },
  { value: 'USD', label: 'Dólar (USD)' },
  { value: 'EUR', label: 'Euro (EUR)' },
  { value: 'MXN', label: 'Peso mexicano (MXN)' },
  { value: 'COP', label: 'Peso colombiano (COP)' },
];

const EMOJI_OPTIONS = [
  '🍽️',
  '🛒',
  '🚌',
  '🚗',
  '🏠',
  '💡',
  '💊',
  '📚',
  '🎬',
  '👕',
  '🐾',
  '📦',
  '💼',
  '🏪',
  '💻',
  '🎁',
  '💰',
  '✈️',
  '🎓',
  '🔧',
  '🎮',
  '☕',
  '📱',
  '💳',
  '🏥',
];

export default function Settings() {
  const accounts = useLiveQuery(() => db.accounts.toArray(), []) ?? [];
  const categories = useLiveQuery(() => db.categories.toArray(), []) ?? [];
  const transactions = useLiveQuery(() => db.transactions.toArray(), []) ?? [];
  const budgets = useLiveQuery(() => db.budgets.toArray(), []) ?? [];
  const recurring = useLiveQuery(() => db.recurring.toArray(), []) ?? [];
  const settings = useLiveQuery(() => db.settings.get('app'), []);
  const { showToast } = useUI();
  const { available, installed, install } = useInstallPrompt();

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [accountModal, setAccountModal] = useState<{
    open: boolean;
    account?: Account;
  }>({ open: false });
  const [categoryModal, setCategoryModal] = useState<{
    open: boolean;
    category?: Category;
    kind?: CategoryKind;
  }>({ open: false });

  const settingsValue: AppSettings = settings ?? FALLBACK_SETTINGS;
  const currency = settingsValue.currency;
  const locale = settingsValue.locale;

  const accountRows = useMemo(
    () =>
      [...accounts]
        .sort(
          (a, b) =>
            Number(a.archived) - Number(b.archived) ||
            a.name.localeCompare(b.name),
        )
        .map((account) => ({
          account,
          balance: accountBalance(account, transactions),
        })),
    [accounts, transactions],
  );

  const sortedCategories = useMemo(
    () =>
      [...categories].sort(
        (a, b) =>
          Number(a.archived) - Number(b.archived) ||
          a.name.localeCompare(b.name),
      ),
    [categories],
  );
  const expenseCategories = sortedCategories.filter(
    (category) => category.kind === 'expense',
  );
  const incomeCategories = sortedCategories.filter(
    (category) => category.kind === 'income',
  );

  const updateSettings = async (patch: Partial<AppSettings>) => {
    await db.settings.put({
      ...settingsValue,
      ...patch,
      id: 'app',
    });
  };

  const handleShareBackup = async () => {
    setBusy('backup');
    try {
      const blob = buildBackup({
        accounts,
        categories,
        transactions,
        budgets,
        recurring,
        settings: [settingsValue],
      });
      const filename = `ahorra-ya-respaldo-${todayISO()}.json`;
      const result = await shareFile(
        blob,
        filename,
        'Ahorra Ya! - Respaldo',
        'Respaldo completo de mis finanzas',
      );

      if (result === 'cancelled') {
        showToast('Respaldo cancelado.');
        return;
      }

      await updateSettings({ lastBackupAt: new Date().toISOString() });
      showToast(
        result === 'shared'
          ? 'Respaldo compartido.'
          : 'Respaldo descargado.',
      );
    } catch {
      showToast('No se pudo crear el respaldo.');
    } finally {
      setBusy(null);
    }
  };

  const buildAllContext = (): ExportContext => {
    const sorted = [...transactions].sort((a, b) =>
      a.date.localeCompare(b.date),
    );
    return {
      transactions,
      allTransactions: transactions,
      accounts,
      categories,
      budgets,
      settings: settingsValue,
      periodLabel: 'Todo el historial',
      from: sorted[0]?.date || todayISO(),
      to: sorted[sorted.length - 1]?.date || todayISO(),
    };
  };

  const handleExportAll = async (kind: 'csv' | 'xlsx' | 'pdf') => {
    setBusy(kind);
    try {
      const context = buildAllContext();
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
        blob = await buildPDF(context);
        extension = 'pdf';
        label = 'PDF';
      }

      const filename = exportFilename(
        'todo',
        context.from,
        context.to,
        extension,
      );
      const result = await shareFile(
        blob,
        filename,
        'Ahorra Ya!',
        `${label} de todo el historial`,
      );

      if (result === 'cancelled') {
        showToast('Exportación cancelada.');
      } else if (result === 'shared') {
        showToast('Archivo compartido.');
      } else {
        showToast('Archivo descargado.');
      }
    } catch {
      showToast('No se pudo generar el archivo.');
    } finally {
      setBusy(null);
    }
  };

  const handleRestoreFile = async (
    event: ChangeEvent<HTMLInputElement>,
  ) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;

    setBusy('restore');
    try {
      const text = await file.text();
      const payload = parseBackup(text);
      const summary = `${payload.transactions.length} movimientos, ${payload.accounts.length} cuentas y ${payload.categories.length} categorías`;

      if (
        !window.confirm(
          `Se reemplazarán todos los datos actuales por el respaldo (${summary}). ¿Continuar?`,
        )
      ) {
        return;
      }

      await db.transaction(
        'rw',
        [
          db.accounts,
          db.categories,
          db.transactions,
          db.budgets,
          db.recurring,
          db.settings,
        ],
        async () => {
          await db.accounts.clear();
          await db.categories.clear();
          await db.transactions.clear();
          await db.budgets.clear();
          await db.recurring.clear();
          await db.settings.clear();

          await db.accounts.bulkAdd(payload.accounts);
          await db.categories.bulkAdd(payload.categories);
          await db.transactions.bulkAdd(payload.transactions);
          await db.budgets.bulkAdd(payload.budgets);
          await db.recurring.bulkAdd(payload.recurring);
          await db.settings.bulkAdd(
            payload.settings.length > 0
              ? payload.settings
              : [FALLBACK_SETTINGS],
          );
        },
      );

      showToast('Respaldo restaurado. Recargando…');
      window.setTimeout(() => window.location.reload(), 800);
    } catch (error) {
      showToast(
        error instanceof Error
          ? error.message
          : 'No se pudo restaurar el respaldo.',
      );
    } finally {
      setBusy(null);
    }
  };

  const handleClearData = async () => {
    if (
      !window.confirm(
        'Se borrarán TODOS tus movimientos, cuentas, categorías, presupuestos y recurrentes. Esta acción no se puede deshacer. ¿Continuar?',
      )
    ) {
      return;
    }

    setBusy('clear');
    try {
      await db.delete();
      window.location.reload();
    } catch {
      showToast('No se pudieron borrar los datos.');
      setBusy(null);
    }
  };

  const handleInstall = async () => {
    const accepted = await install();
    showToast(
      accepted ? 'Instalación iniciada.' : 'Instalación cancelada.',
    );
  };

  const lastBackup = settingsValue.lastBackupAt
    ? new Date(settingsValue.lastBackupAt).toLocaleString(locale)
    : 'Nunca';

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1 className="page-title">Ajustes</h1>
          <p className="page-subtitle">Personaliza y respalda tu información</p>
        </div>
      </div>

      <section className="card settings-section">
        <div className="card-head">
          <h2>Apariencia y moneda</h2>
        </div>
        <div className="two-col">
          <label className="field">
            <span className="label">Tema</span>
            <select
              className="select"
              value={settingsValue.theme}
              onChange={(event) =>
                updateSettings({ theme: event.target.value as ThemeMode })
              }
            >
              {THEME_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="label">Moneda</span>
            <select
              className="select"
              value={currency}
              onChange={(event) =>
                updateSettings({ currency: event.target.value })
              }
            >
              {CURRENCY_OPTIONS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        <p className="form-hint">
          Cambiar la moneda solo ajusta el símbolo y el formato; no convierte
          los montos existentes.
        </p>
      </section>

      <section className="card settings-section">
        <div className="card-head">
          <h2>Cuentas</h2>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() => setAccountModal({ open: true })}
          >
            <Plus size={15} /> Nueva
          </button>
        </div>
        <div className="settings-list">
          {accountRows.map(({ account, balance }) => (
            <div
              className={`settings-row${account.archived ? ' archived' : ''}`}
              key={account.id}
            >
              <span
                className="color-dot"
                style={{ backgroundColor: account.color }}
              />
              <div className="settings-row-main">
                <strong>{account.name}</strong>
                <span className="muted">
                  {ACCOUNT_TYPE_LABELS[account.type]}
                  {account.archived ? ' · Archivada' : ''}
                </span>
              </div>
              <strong className={balance < 0 ? 'negative' : ''}>
                {formatMoney(balance, currency, locale)}
              </strong>
              <button
                type="button"
                className="icon-button"
                aria-label={`Editar cuenta ${account.name}`}
                onClick={() => setAccountModal({ open: true, account })}
              >
                <Pencil size={16} />
              </button>
            </div>
          ))}
        </div>
      </section>

      <section className="card settings-section">
        <div className="card-head">
          <h2>Categorías</h2>
          <button
            type="button"
            className="btn btn-primary btn-sm"
            onClick={() =>
              setCategoryModal({ open: true, kind: 'expense' })
            }
          >
            <Plus size={15} /> Nueva
          </button>
        </div>

        <h3 className="settings-subtitle">Gastos</h3>
        <div className="settings-list">
          {expenseCategories.map((category) => (
            <CategorySettingsRow
              key={category.id}
              category={category}
              onEdit={() =>
                setCategoryModal({ open: true, category })
              }
            />
          ))}
        </div>

        <h3 className="settings-subtitle">Ingresos</h3>
        <div className="settings-list">
          {incomeCategories.map((category) => (
            <CategorySettingsRow
              key={category.id}
              category={category}
              onEdit={() =>
                setCategoryModal({ open: true, category })
              }
            />
          ))}
        </div>
      </section>

      <section className="card settings-section">
        <div className="card-head">
          <h2>Datos y respaldo</h2>
        </div>
        <p className="form-hint">
          Tus datos viven solo en este dispositivo. Exporta un respaldo con
          frecuencia para no perderlos si cambias de teléfono o borras los
          datos del navegador.
        </p>
        <p className="backup-status">
          Último respaldo: <strong>{lastBackup}</strong>
        </p>

        <div className="data-actions">
          <button
            type="button"
            className="btn btn-primary btn-block"
            onClick={handleShareBackup}
            disabled={busy !== null}
          >
            <Download size={18} />
            {busy === 'backup'
              ? 'Generando respaldo…'
              : 'Compartir respaldo JSON'}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-block"
            onClick={() => fileInputRef.current?.click()}
            disabled={busy !== null}
          >
            <Upload size={18} />
            {busy === 'restore' ? 'Restaurando…' : 'Restaurar respaldo'}
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept="application/json,.json"
            className="sr-only"
            onChange={handleRestoreFile}
          />
        </div>

        <h3 className="settings-subtitle">Exportar todo el historial</h3>
        <div className="export-grid">
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => handleExportAll('csv')}
            disabled={busy !== null}
          >
            <Table2 size={18} />
            {busy === 'csv' ? 'Generando…' : 'CSV'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => handleExportAll('xlsx')}
            disabled={busy !== null}
          >
            <FileSpreadsheet size={18} />
            {busy === 'xlsx' ? 'Generando…' : 'Excel'}
          </button>
          <button
            type="button"
            className="btn btn-secondary"
            onClick={() => handleExportAll('pdf')}
            disabled={busy !== null}
          >
            <FileText size={18} />
            {busy === 'pdf' ? 'Generando…' : 'PDF'}
          </button>
        </div>

        <button
          type="button"
          className="btn btn-danger-ghost btn-block clear-data"
          onClick={handleClearData}
          disabled={busy !== null}
        >
          <Trash2 size={17} /> Borrar todos los datos
        </button>
      </section>

      <section className="card settings-section">
        <div className="card-head">
          <h2>Instalar en el celular</h2>
          {installed && <span className="badge badge-green">Instalada</span>}
        </div>
        {installed ? (
          <p className="form-hint">
            Ahorra Ya! ya está instalada. Ábrela desde el icono de tu pantalla
            de inicio.
          </p>
        ) : available ? (
          <>
            <p className="form-hint">
              Instálala para abrirla como una app, en pantalla completa y sin
              internet.
            </p>
            <button
              type="button"
              className="btn btn-primary btn-block"
              onClick={handleInstall}
            >
              <Smartphone size={18} /> Instalar Ahorra Ya!
            </button>
          </>
        ) : (
          <div className="install-help">
            <p className="form-hint">Para instalarla en tu Android:</p>
            <ol>
              <li>Abre esta página en Chrome.</li>
              <li>
                Toca el menú <strong>⋮</strong> y elige{' '}
                <strong>Instalar aplicación</strong> o{' '}
                <strong>Añadir a pantalla de inicio</strong>.
              </li>
              <li>Confirma. Aparecerá como una app más.</li>
            </ol>
          </div>
        )}
      </section>

      <section className="card settings-section about">
        <div className="card-head">
          <h2>Acerca de</h2>
        </div>
        <p className="privacy-note">
          <ShieldCheck size={17} />
          <span>
            Ahorra Ya! no tiene servidor ni cuentas: tus ingresos y gastos se
            guardan solo en este dispositivo. Nada se sube a GitHub ni a
            terceros.
          </span>
        </p>
        <p className="muted about-version">Versión 1.0.0 · Uso personal</p>
      </section>

      {accountModal.open && (
        <AccountModal
          account={accountModal.account}
          transactions={transactions}
          recurring={recurring}
          currency={currency}
          onClose={() => setAccountModal({ open: false })}
        />
      )}

      {categoryModal.open && (
        <CategoryModal
          category={categoryModal.category}
          initialKind={categoryModal.kind}
          transactions={transactions}
          budgets={budgets}
          recurring={recurring}
          onClose={() => setCategoryModal({ open: false })}
        />
      )}
    </div>
  );
}

function CategorySettingsRow({
  category,
  onEdit,
}: {
  category: Category;
  onEdit: () => void;
}) {
  return (
    <div
      className={`settings-row${category.archived ? ' archived' : ''}`}
      key={category.id}
    >
      <span
        className="tx-icon small"
        style={{
          backgroundColor: `${category.color}1f`,
          color: category.color,
        }}
        aria-hidden="true"
      >
        {category.icon}
      </span>
      <div className="settings-row-main">
        <strong>{category.name}</strong>
        {category.archived && <span className="muted">Archivada</span>}
      </div>
      <button
        type="button"
        className="icon-button"
        aria-label={`Editar categoría ${category.name}`}
        onClick={onEdit}
      >
        <Pencil size={16} />
      </button>
    </div>
  );
}

function AccountModal({
  account,
  transactions,
  recurring,
  currency,
  onClose,
}: {
  account?: Account;
  transactions: Transaction[];
  recurring: Recurring[];
  currency: string;
  onClose: () => void;
}) {
  const { showToast } = useUI();
  const locale = 'es-PE';
  const [name, setName] = useState(account?.name || '');
  const [type, setType] = useState<AccountType>(account?.type || 'cash');
  const [initialBalance, setInitialBalance] = useState(
    account ? centsToInput(account.initialBalance) : '',
  );
  const [color, setColor] = useState(account?.color || '#16a34a');
  const [archived, setArchived] = useState(account?.archived || false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const symbol = currencySymbol(currency, locale);
  const used = account
    ? transactions.some(
        (transaction) =>
          transaction.accountId === account.id ||
          transaction.toAccountId === account.id,
      ) || recurring.some((item) => item.accountId === account.id)
    : false;

  const handleSave = async () => {
    setError('');
    if (!name.trim()) {
      setError('Escribe un nombre para la cuenta.');
      return;
    }

    const cents = parseAmountToCents(initialBalance);
    setSaving(true);
    try {
      if (account) {
        await db.accounts.put({
          ...account,
          name: name.trim(),
          type,
          initialBalance: cents,
          color,
          archived,
        });
      } else {
        await db.accounts.add({
          id: uid(),
          name: name.trim(),
          type,
          initialBalance: cents,
          color,
          archived: false,
          createdAt: new Date().toISOString(),
        });
      }
      onClose();
      showToast(account ? 'Cuenta actualizada.' : 'Cuenta creada.');
    } catch {
      setError('No se pudo guardar la cuenta.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!account) return;
    if (used) {
      showToast(
        'Esta cuenta tiene movimientos o recurrentes: archívala en lugar de eliminarla.',
      );
      return;
    }
    if (!window.confirm(`¿Eliminar la cuenta "${account.name}"?`)) return;
    await db.accounts.delete(account.id);
    onClose();
    showToast('Cuenta eliminada.');
  };

  return (
    <ModalShell
      title={account ? 'Editar cuenta' : 'Nueva cuenta'}
      onClose={onClose}
    >
      <div className="modal-body">
        <label className="field">
          <span className="label">Nombre</span>
          <input
            type="text"
            className="input"
            placeholder="Ej. Efectivo, BCP, Yape"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={40}
          />
        </label>

        <div className="two-col">
          <label className="field">
            <span className="label">Tipo</span>
            <select
              className="select"
              value={type}
              onChange={(event) =>
                setType(event.target.value as AccountType)
              }
            >
              {(
                Object.keys(ACCOUNT_TYPE_LABELS) as AccountType[]
              ).map((value) => (
                <option key={value} value={value}>
                  {ACCOUNT_TYPE_LABELS[value]}
                </option>
              ))}
            </select>
          </label>
          <label className="field">
            <span className="label">Color</span>
            <input
              type="color"
              className="color-input"
              value={color}
              onChange={(event) => setColor(event.target.value)}
            />
          </label>
        </div>

        <label className="field">
          <span className="label">Saldo inicial</span>
          <div className="input-with-prefix">
            <span>{symbol}</span>
            <input
              className="input"
              inputMode="decimal"
              placeholder="0.00"
              value={initialBalance}
              onChange={(event) => setInitialBalance(event.target.value)}
            />
          </div>
        </label>
        <p className="form-hint">
          Puedes usar un número negativo si es una tarjeta o cuenta por pagar.
        </p>

        {account && (
          <label className="check-row">
            <input
              type="checkbox"
              checked={archived}
              onChange={(event) => setArchived(event.target.checked)}
            />
            <span>Archivar cuenta (se oculta al registrar movimientos)</span>
          </label>
        )}
        {used && (
          <p className="form-hint">
            Esta cuenta tiene movimientos o recurrentes, por eso no se puede
            eliminar.
          </p>
        )}
        {error && <p className="form-error">{error}</p>}
      </div>

      <div className="modal-actions">
        {account && !used && (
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

function CategoryModal({
  category,
  initialKind,
  transactions,
  budgets,
  recurring,
  onClose,
}: {
  category?: Category;
  initialKind?: CategoryKind;
  transactions: Transaction[];
  budgets: Budget[];
  recurring: Recurring[];
  onClose: () => void;
}) {
  const { showToast } = useUI();
  const [name, setName] = useState(category?.name || '');
  const [kind, setKind] = useState<CategoryKind>(
    category?.kind || initialKind || 'expense',
  );
  const [icon, setIcon] = useState(category?.icon || '📦');
  const [color, setColor] = useState(category?.color || '#16a34a');
  const [archived, setArchived] = useState(category?.archived || false);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const used = category
    ? transactions.some(
        (transaction) => transaction.categoryId === category.id,
      ) ||
      budgets.some((budget) => budget.categoryId === category.id) ||
      recurring.some((item) => item.categoryId === category.id)
    : false;

  const handleSave = async () => {
    setError('');
    if (!name.trim()) {
      setError('Escribe un nombre para la categoría.');
      return;
    }
    if (!icon.trim()) {
      setError('Elige un icono para la categoría.');
      return;
    }

    setSaving(true);
    try {
      if (category) {
        await db.categories.put({
          ...category,
          name: name.trim(),
          kind,
          icon: icon.trim(),
          color,
          archived,
        });
      } else {
        await db.categories.add({
          id: uid(),
          name: name.trim(),
          kind,
          icon: icon.trim(),
          color,
          archived: false,
          createdAt: new Date().toISOString(),
        });
      }
      onClose();
      showToast(category ? 'Categoría actualizada.' : 'Categoría creada.');
    } catch {
      setError('No se pudo guardar la categoría.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!category) return;
    if (used) {
      showToast(
        'Esta categoría tiene movimientos, presupuestos o recurrentes: archívala en lugar de eliminarla.',
      );
      return;
    }
    if (!window.confirm(`¿Eliminar la categoría "${category.name}"?`)) return;
    await db.categories.delete(category.id);
    onClose();
    showToast('Categoría eliminada.');
  };

  return (
    <ModalShell
      title={category ? 'Editar categoría' : 'Nueva categoría'}
      onClose={onClose}
    >
      <div className="modal-body">
        <div className="segmented" role="group" aria-label="Tipo de categoría">
          <button
            type="button"
            className={kind === 'expense' ? 'active' : ''}
            onClick={() => setKind('expense')}
            disabled={used}
          >
            Gasto
          </button>
          <button
            type="button"
            className={kind === 'income' ? 'active' : ''}
            onClick={() => setKind('income')}
            disabled={used}
          >
            Ingreso
          </button>
        </div>

        <label className="field">
          <span className="label">Nombre</span>
          <input
            type="text"
            className="input"
            placeholder="Ej. Comida, Mascotas, Bonus"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={40}
          />
        </label>

        <div className="two-col">
          <label className="field">
            <span className="label">Icono</span>
            <input
              type="text"
              className="input emoji-input"
              value={icon}
              onChange={(event) => setIcon(event.target.value)}
              maxLength={8}
            />
          </label>
          <label className="field">
            <span className="label">Color</span>
            <input
              type="color"
              className="color-input"
              value={color}
              onChange={(event) => setColor(event.target.value)}
            />
          </label>
        </div>

        <div className="emoji-grid" aria-label="Sugerencias de iconos">
          {EMOJI_OPTIONS.map((emoji) => (
            <button
              key={emoji}
              type="button"
              className={`emoji-option${icon === emoji ? ' active' : ''}`}
              onClick={() => setIcon(emoji)}
              aria-label={`Usar ${emoji}`}
            >
              {emoji}
            </button>
          ))}
        </div>

        {used && (
          <p className="form-hint">
            Esta categoría está en uso: no puedes cambiar su tipo ni
            eliminarla, pero sí archivarla.
          </p>
        )}
        {category && (
          <label className="check-row">
            <input
              type="checkbox"
              checked={archived}
              onChange={(event) => setArchived(event.target.checked)}
            />
            <span>Archivar categoría</span>
          </label>
        )}
        {error && <p className="form-error">{error}</p>}
      </div>

      <div className="modal-actions">
        {category && !used && (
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
