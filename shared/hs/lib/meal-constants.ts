import { formatDateSync, DEFAULT_LOCALE } from '@/i18n';

/** Day names indexed Sun..Sat. Same contract as the host helper. */
export function getLocalizedDayNames(locale: string = DEFAULT_LOCALE, fmt: 'short' | 'full' = 'full'): string[] {
  const pattern = fmt === 'short' ? 'EEE' : 'EEEE';
  return Array.from({ length: 7 }, (_, dow) => formatDateSync(new Date(2024, 0, 7 + dow), pattern, { locale }));
}
