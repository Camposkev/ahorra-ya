import { Outlet } from 'react-router-dom';
import { Plus } from 'lucide-react';
import Logo from './Logo';
import BottomNav from './BottomNav';
import TransactionModal from './TransactionModal';
import { useUI } from '../context/UIProvider';

export default function Layout() {
  const { openTransaction } = useUI();

  return (
    <div className="app-shell">
      <header className="app-header">
        <div className="brand">
          <Logo size={38} />
          <div className="brand-text">
            <span className="brand-name">Ahorra Ya!</span>
            <span className="brand-tagline">Tus finanzas, en orden</span>
          </div>
        </div>
      </header>

      <main className="app-main">
        <Outlet />
      </main>

      <button
        type="button"
        className="fab"
        onClick={() => openTransaction()}
        aria-label="Registrar nuevo movimiento"
      >
        <Plus size={28} strokeWidth={2.4} />
      </button>

      <BottomNav />
      <TransactionModal />
    </div>
  );
}
