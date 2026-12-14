import { useEffect, useState } from 'react';
import { Route, Routes } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import type { ThemeMode } from './db/types';
import { db } from './db/db';
import { seedIfEmpty } from './db/seed';
import { UIProvider } from './context/UIProvider';
import Layout from './components/Layout';
import Logo from './components/Logo';
import Dashboard from './pages/Dashboard';
import Transactions from './pages/Transactions';
import Budgets from './pages/Budgets';
import Reports from './pages/Reports';
import Settings from './pages/Settings';

function useTheme(theme: ThemeMode | undefined) {
  useEffect(() => {
    const root = document.documentElement;
    const media = window.matchMedia('(prefers-color-scheme: dark)');

    const apply = () => {
      const dark =
        theme === 'dark' ||
        ((!theme || theme === 'system') && media.matches);
      root.dataset.theme = dark ? 'dark' : 'light';
      document
        .querySelector('meta[name="theme-color"]')
        ?.setAttribute('content', dark ? '#0b1711' : '#16794a');
    };

    apply();

    if (!theme || theme === 'system') {
      media.addEventListener('change', apply);
      return () => media.removeEventListener('change', apply);
    }
  }, [theme]);
}

function Splash() {
  return (
    <div className="splash">
      <Logo size={76} />
      <span className="splash-name">Ahorra Ya!</span>
      <span className="splash-text">Preparando tus finanzas…</span>
    </div>
  );
}

export default function App() {
  const [ready, setReady] = useState(false);
  const settings = useLiveQuery(() => db.settings.get('app'), []);
  useTheme(settings?.theme);

  useEffect(() => {
    let active = true;
    seedIfEmpty().finally(() => {
      if (active) setReady(true);
    });
    return () => {
      active = false;
    };
  }, []);

  if (!ready) {
    return <Splash />;
  }

  return (
    <UIProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="movimientos" element={<Transactions />} />
          <Route path="presupuestos" element={<Budgets />} />
          <Route path="informes" element={<Reports />} />
          <Route path="ajustes" element={<Settings />} />
          <Route path="*" element={<Dashboard />} />
        </Route>
      </Routes>
    </UIProvider>
  );
}
