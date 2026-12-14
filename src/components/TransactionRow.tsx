import { ArrowLeftRight } from 'lucide-react';
import type {
  Account,
  Category,
  Transaction,
  TransactionType,
} from '../db/types';
import { formatMoney } from '../lib/money';
import { shortDate } from '../lib/dates';

interface TransactionRowProps {
  transaction: Transaction;
  category?: Category;
  account?: Account;
  toAccount?: Account;
  currency: string;
  locale: string;
  onClick?: () => void;
  showDate?: boolean;
}

const SIGN: Record<TransactionType, string> = {
  income: '+',
  expense: '−',
  transfer: '',
};

export default function TransactionRow({
  transaction,
  category,
  account,
  toAccount,
  currency,
  locale,
  onClick,
  showDate = false,
}: TransactionRowProps) {
  const isTransfer = transaction.type === 'transfer';
  const title = isTransfer
    ? 'Transferencia'
    : category?.name || 'Sin categoría';
  const icon = isTransfer ? null : category?.icon || '📦';
  const color = isTransfer ? '#2563eb' : category?.color || '#64748b';
  const subtitle = isTransfer
    ? `${account?.name || '—'} → ${toAccount?.name || '—'}`
    : account?.name || '—';
  const amount = `${SIGN[transaction.type]}${formatMoney(
    transaction.amount,
    currency,
    locale,
  )}`;

  const content = (
    <>
      <span
        className="tx-icon"
        style={{ backgroundColor: `${color}1f`, color }}
        aria-hidden="true"
      >
        {icon || <ArrowLeftRight size={19} />}
      </span>
      <span className="tx-info">
        <span className="tx-title">{title}</span>
        <span className="tx-sub">
          {subtitle}
          {showDate ? ` · ${shortDate(transaction.date)}` : ''}
          {transaction.note ? ` · ${transaction.note}` : ''}
        </span>
      </span>
      <span className={`tx-amount ${transaction.type}`}>{amount}</span>
    </>
  );

  if (!onClick) {
    return <div className="tx-row">{content}</div>;
  }

  return (
    <button type="button" className="tx-row" onClick={onClick}>
      {content}
    </button>
  );
}
