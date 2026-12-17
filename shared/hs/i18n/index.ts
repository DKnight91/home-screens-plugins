// Stand-in for the host's '@/i18n'. Plugins can't reach the host's own
// dictionaries for built-in modules, so each plugin registers its English
// strings here, and the host's translator is tried first for any plugin keys.
import { format } from 'date-fns';

export type TranslateFn = (key: string, vars?: Record<string, string | number>) => string;
export const DEFAULT_LOCALE = 'en-US';

type Dict = { [k: string]: string | Dict };
const namespaces: Record<string, Dict> = {};

export function registerStrings(namespace: string, dict: Dict): void {
  namespaces[namespace] = { ...(namespaces[namespace] ?? {}), ...dict };
}

const plural = new Intl.PluralRules('en-US');

function lookup(dict: Dict | undefined, key: string): string | Dict | undefined {
  let cur: string | Dict | undefined = dict;
  for (const part of key.split('.')) {
    if (!cur || typeof cur === 'string') return undefined;
    cur = cur[part];
  }
  return cur;
}

export function translate(namespace: string, key: string, vars?: Record<string, string | number>): string {
  let hit = lookup(namespaces[namespace], key);
  if (hit && typeof hit !== 'string') {
    const count = typeof vars?.count === 'number' ? vars.count : 0;
    const form = plural.select(count);
    hit = (hit[form] ?? hit.other) as string | Dict | undefined;
  }
  if (typeof hit !== 'string') return key;
  return hit.replace(/\{(\w+)\}/g, (m, name) => (vars && vars[name] != null ? String(vars[name]) : m));
}

export function useTranslate(namespace: string): TranslateFn {
  return (key, vars) => translate(namespace, key, vars);
}

export function useFormattingLocale(): string {
  return DEFAULT_LOCALE;
}

export function formatDateSync(date: Date | number, pattern: string, _opts?: { locale?: string }): string {
  return format(date, pattern);
}
