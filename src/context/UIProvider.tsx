import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import type { Transaction } from '../db/types';
import Toast from '../components/Toast';

export interface ToastAction {
  label: string;
  onClick: () => void | Promise<void>;
}

interface ToastState {
  id: number;
  message: string;
  action?: ToastAction;
}

interface TransactionModalState {
  open: boolean;
  transaction?: Transaction;
  defaults?: Partial<Transaction>;
}

interface UIContextValue {
  transactionModal: TransactionModalState;
  openTransaction: (
    transaction?: Transaction,
    defaults?: Partial<Transaction>,
  ) => void;
  closeTransaction: () => void;
  showToast: (message: string, action?: ToastAction) => void;
}

const UIContext = createContext<UIContextValue | null>(null);

export function UIProvider({ children }: { children: ReactNode }) {
  const [transactionModal, setTransactionModal] =
    useState<TransactionModalState>({ open: false });
  const [toast, setToast] = useState<ToastState | null>(null);
  const timerRef = useRef<number | null>(null);

  const showToast = useCallback((message: string, action?: ToastAction) => {
    if (timerRef.current) window.clearTimeout(timerRef.current);
    setToast({ id: Date.now(), message, action });
    timerRef.current = window.setTimeout(
      () => setToast(null),
      action ? 7000 : 3500,
    );
  }, []);

  const openTransaction = useCallback(
    (transaction?: Transaction, defaults?: Partial<Transaction>) => {
      setTransactionModal({ open: true, transaction, defaults });
    },
    [],
  );

  const closeTransaction = useCallback(() => {
    setTransactionModal({ open: false });
  }, []);

  const value = useMemo(
    () => ({
      transactionModal,
      openTransaction,
      closeTransaction,
      showToast,
    }),
    [transactionModal, openTransaction, closeTransaction, showToast],
  );

  return (
    <UIContext.Provider value={value}>
      {children}
      {toast && (
        <Toast
          key={toast.id}
          message={toast.message}
          action={toast.action}
          onAction={async () => {
            const action = toast.action;
            setToast(null);
            if (timerRef.current) window.clearTimeout(timerRef.current);
            await action?.onClick();
          }}
          onClose={() => setToast(null)}
        />
      )}
    </UIContext.Provider>
  );
}

export function useUI(): UIContextValue {
  const context = useContext(UIContext);
  if (!context) {
    throw new Error('useUI debe usarse dentro de UIProvider');
  }
  return context;
}
