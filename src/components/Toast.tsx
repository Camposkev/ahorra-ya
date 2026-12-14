import { X } from 'lucide-react';
import type { ToastAction } from '../context/UIProvider';

interface ToastProps {
  message: string;
  action?: ToastAction;
  onAction: () => void | Promise<void>;
  onClose: () => void;
}

export default function Toast({
  message,
  action,
  onAction,
  onClose,
}: ToastProps) {
  return (
    <div className="toast" role="status" aria-live="polite">
      <span className="toast-message">{message}</span>
      {action && (
        <button type="button" className="toast-action" onClick={onAction}>
          {action.label}
        </button>
      )}
      <button
        type="button"
        className="toast-close"
        onClick={onClose}
        aria-label="Cerrar aviso"
      >
        <X size={16} />
      </button>
    </div>
  );
}
