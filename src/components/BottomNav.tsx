import { NavLink } from 'react-router-dom';
import {
  Home,
  List,
  PieChart,
  Settings,
  Wallet,
} from 'lucide-react';

const items = [
  { to: '/', label: 'Inicio', icon: Home, end: true },
  { to: '/movimientos', label: 'Movimientos', icon: List, end: false },
  { to: '/presupuestos', label: 'Presupuesto', icon: Wallet, end: false },
  { to: '/informes', label: 'Informes', icon: PieChart, end: false },
  { to: '/ajustes', label: 'Ajustes', icon: Settings, end: false },
];

export default function BottomNav() {
  return (
    <nav className="bottom-nav" aria-label="Navegación principal">
      {items.map((item) => {
        const Icon = item.icon;
        return (
          <NavLink
            key={item.to}
            to={item.to}
            end={item.end}
            className={({ isActive }) =>
              `nav-item${isActive ? ' active' : ''}`
            }
          >
            <Icon size={21} strokeWidth={2} />
            <span>{item.label}</span>
          </NavLink>
        );
      })}
    </nav>
  );
}
