import { ChevronLeft, ChevronRight } from 'lucide-react';
import { monthLabel, shiftMonth } from '../lib/dates';

interface MonthPickerProps {
  month: string;
  onChange: (month: string) => void;
}

export default function MonthPicker({ month, onChange }: MonthPickerProps) {
  return (
    <div className="month-picker">
      <button
        type="button"
        className="icon-button"
        onClick={() => onChange(shiftMonth(month, -1))}
        aria-label="Mes anterior"
      >
        <ChevronLeft size={20} />
      </button>
      <span className="month-label">{monthLabel(month)}</span>
      <button
        type="button"
        className="icon-button"
        onClick={() => onChange(shiftMonth(month, 1))}
        aria-label="Mes siguiente"
      >
        <ChevronRight size={20} />
      </button>
    </div>
  );
}
