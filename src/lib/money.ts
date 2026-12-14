export function formatMoney(
  cents: number,
  currency = 'PEN',
  locale = 'es-PE',
): string {
  try {
    return new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
      currencyDisplay: 'symbol',
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(cents / 100);
  } catch {
    return `S/ ${(cents / 100).toFixed(2)}`;
  }
}

export function formatAmountPlain(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function currencySymbol(currency = 'PEN', locale = 'es-PE'): string {
  try {
    const parts = new Intl.NumberFormat(locale, {
      style: 'currency',
      currency,
    }).formatToParts(0);
    return parts.find((part) => part.type === 'currency')?.value || currency;
  } catch {
    return currency;
  }
}

export function parseAmountToCents(input: string | number): number {
  if (typeof input === 'number') {
    return Number.isFinite(input) ? Math.round(input * 100) : 0;
  }

  let raw = input.trim().replace(/\s/g, '');
  if (!raw) return 0;

  raw = raw.replace(/^S\/?/i, '').replace(/[^\d.,-]/g, '');
  if (!raw || raw === '-' || raw === '.' || raw === ',') return 0;

  let normalized = raw;
  const hasComma = raw.includes(',');
  const hasDot = raw.includes('.');

  if (hasComma && hasDot) {
    // El separador que aparece más a la derecha es el decimal.
    if (raw.lastIndexOf(',') > raw.lastIndexOf('.')) {
      normalized = raw.replace(/\./g, '').replace(',', '.');
    } else {
      normalized = raw.replace(/,/g, '');
    }
  } else if (hasComma) {
    // "1,234" o "1,234,567" se interpretan como miles; "25,5" como decimal.
    normalized = /^-?\d{1,3}(,\d{3})+$/.test(raw)
      ? raw.replace(/,/g, '')
      : raw.replace(',', '.');
  } else if (hasDot && /^-?\d{1,3}(\.\d{3}){2,}$/.test(raw)) {
    normalized = raw.replace(/\./g, '');
  }

  const value = Number(normalized);
  return Number.isFinite(value) ? Math.round(value * 100) : 0;
}

export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function formatPercent(part: number, total: number): string {
  if (total <= 0) return '0 %';
  return `${Math.round((part / total) * 100)} %`;
}
