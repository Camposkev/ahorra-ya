import {
  addDays,
  addMonths,
  addWeeks,
  addYears,
  endOfMonth,
  endOfYear,
  format,
  isValid,
  parseISO,
  startOfMonth,
  startOfYear,
  subMonths,
} from 'date-fns';
import { es } from 'date-fns/locale';
import type { RecurringFrequency } from '../db/types';

export type PeriodPreset =
  | 'this-month'
  | 'last-month'
  | 'last-3-months'
  | 'this-year'
  | 'custom';

export interface PeriodRange {
  start: string;
  end: string;
  label: string;
}

export const todayISO = (): string => format(new Date(), 'yyyy-MM-dd');
export const currentMonth = (): string => format(new Date(), 'yyyy-MM');

export function monthRange(month: string): { start: string; end: string } {
  const date = parseISO(`${month}-01`);
  return {
    start: format(startOfMonth(date), 'yyyy-MM-dd'),
    end: format(endOfMonth(date), 'yyyy-MM-dd'),
  };
}

export function monthLabel(month: string): string {
  const date = parseISO(`${month}-01`);
  const label = format(date, "MMMM 'de' yyyy", { locale: es });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function shiftMonth(month: string, delta: number): string {
  return format(addMonths(parseISO(`${month}-01`), delta), 'yyyy-MM');
}

export function monthShortLabel(month: string): string {
  const label = format(parseISO(`${month}-01`), 'MMM', { locale: es });
  return label.charAt(0).toUpperCase() + label.slice(1).replace('.', '');
}

export function lastMonths(count: number, endMonth = currentMonth()): string[] {
  const end = parseISO(`${endMonth}-01`);
  return Array.from({ length: count }, (_, index) =>
    format(addMonths(end, index - (count - 1)), 'yyyy-MM'),
  );
}

export function isISOValid(value: string): boolean {
  return isValid(parseISO(value));
}

export function humanDate(iso: string): string {
  const date = parseISO(iso);
  const label = format(date, "EEEE d 'de' MMMM", { locale: es });
  return label.charAt(0).toUpperCase() + label.slice(1);
}

export function shortDate(iso: string): string {
  return format(parseISO(iso), 'd MMM yyyy', { locale: es });
}

export function dayGroupLabel(iso: string): string {
  const today = todayISO();
  if (iso === today) return 'Hoy';
  const yesterday = format(addDays(new Date(), -1), 'yyyy-MM-dd');
  if (iso === yesterday) return 'Ayer';
  return humanDate(iso);
}

export function dateRangeLabel(start: string, end: string): string {
  if (start === end) return shortDate(start);
  return `${shortDate(start)} — ${shortDate(end)}`;
}

export function getPeriod(
  preset: PeriodPreset,
  customFrom?: string,
  customTo?: string,
): PeriodRange {
  const now = new Date();

  switch (preset) {
    case 'last-month': {
      const start = startOfMonth(subMonths(now, 1));
      const end = endOfMonth(start);
      return {
        start: format(start, 'yyyy-MM-dd'),
        end: format(end, 'yyyy-MM-dd'),
        label: monthLabel(format(start, 'yyyy-MM')),
      };
    }
    case 'last-3-months': {
      const end = endOfMonth(now);
      const start = startOfMonth(subMonths(now, 2));
      return {
        start: format(start, 'yyyy-MM-dd'),
        end: format(end, 'yyyy-MM-dd'),
        label: 'Últimos 3 meses',
      };
    }
    case 'this-year': {
      return {
        start: format(startOfYear(now), 'yyyy-MM-dd'),
        end: format(endOfYear(now), 'yyyy-MM-dd'),
        label: `Año ${format(now, 'yyyy')}`,
      };
    }
    case 'custom': {
      const start = customFrom || format(startOfMonth(now), 'yyyy-MM-dd');
      const end = customTo || format(now, 'yyyy-MM-dd');
      return {
        start: start <= end ? start : end,
        end: start <= end ? end : start,
        label: dateRangeLabel(start <= end ? start : end, start <= end ? end : start),
      };
    }
    case 'this-month':
    default: {
      const start = startOfMonth(now);
      const end = endOfMonth(now);
      return {
        start: format(start, 'yyyy-MM-dd'),
        end: format(end, 'yyyy-MM-dd'),
        label: monthLabel(format(start, 'yyyy-MM')),
      };
    }
  }
}

export function addFrequency(
  iso: string,
  frequency: RecurringFrequency,
  interval = 1,
): string {
  const base = parseISO(iso);
  const step = Math.max(1, Math.round(interval));

  switch (frequency) {
    case 'daily':
      return format(addDays(base, step), 'yyyy-MM-dd');
    case 'weekly':
      return format(addWeeks(base, step), 'yyyy-MM-dd');
    case 'monthly':
      return format(addMonths(base, step), 'yyyy-MM-dd');
    case 'yearly':
      return format(addYears(base, step), 'yyyy-MM-dd');
    default:
      return format(addMonths(base, step), 'yyyy-MM-dd');
  }
}

export function frequencyLabel(
  frequency: RecurringFrequency,
  interval: number,
): string {
  const base: Record<RecurringFrequency, string> = {
    daily: 'día',
    weekly: 'semana',
    monthly: 'mes',
    yearly: 'año',
  };
  const every = Math.max(1, interval);
  if (every === 1) {
    const labels: Record<RecurringFrequency, string> = {
      daily: 'Cada día',
      weekly: 'Cada semana',
      monthly: 'Cada mes',
      yearly: 'Cada año',
    };
    return labels[frequency];
  }
  return `Cada ${every} ${base[frequency]}s`;
}
