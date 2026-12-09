/** Presentation-only localization. Source data and identifiers stay canonical. */
export type Locale = 'zh-Hant' | 'fr';
export type Catalog = Readonly<Record<string, string>>;

export function localeFromPath(path: string): Locale {
  return /^\/fr(?:\/|$)/.test(path) ? 'fr' : 'zh-Hant';
}

export function unprefixedPath(path: string): string {
  return path.replace(/^\/fr(?=\/|[?#]|$)/, '') || '/';
}

export function browserLocale(): Locale {
  return typeof document !== 'undefined' && document.documentElement.lang === 'fr' ? 'fr' : 'zh-Hant';
}

/** Localize page URLs only; assets, API paths and external URLs keep their meaning. */
export function localizedPath(path: string, locale: Locale = browserLocale()): string {
  if (!path.startsWith('/') || path.startsWith('//')) return path;
  const canonical = unprefixedPath(path);
  const pathname = canonical.split(/[?#]/, 1)[0] || '/';
  if (/\/[^/]*\.[^/]+$/.test(pathname)) return path;
  if (!/^\/(?:$|(?:tree|dice|board|sim|tactic|boss|rift-shop|relic|season|events|rewards|guide|about|404)(?:\/|$))/.test(pathname)) return path;
  return locale === 'fr' ? `/fr${canonical.startsWith('/') ? canonical : `/${canonical}`}` : canonical;
}

// Vite emits this JSON as a shared async chunk. The French browser waits for it
// once at module evaluation, so translate() remains synchronous for every caller.
// SSR and Traditional Chinese pages never request the chunk.
const defaultCatalog: Catalog = typeof document !== 'undefined' && document.documentElement.lang === 'fr'
  ? (await import('../../generated/fr-runtime.json')).default as Catalog
  : {};

export const normalizeText = (text: string): string => text.replace(/\s+/gu, ' ').trim();
const escapeRegex = (text: string): string => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
interface CompiledCatalog {
  exact: Map<string, string>;
  templates: { match: RegExp; value: string; slots: string[] }[];
  fragments: RegExp | null;
}
const compiled = new WeakMap<Catalog, CompiledCatalog>();

function compile(catalog: Catalog): CompiledCatalog {
  const existing = compiled.get(catalog);
  if (existing) return existing;
  const exact = new Map(Object.entries(catalog).map(([key, value]) => [normalizeText(key), value]));
  const templates: CompiledCatalog['templates'] = [];
  for (const [key, value] of exact) {
    const slots: string[] = [];
    let pattern = '';
    let offset = 0;
    for (const match of key.matchAll(/\{(\d+)\}/g)) {
      pattern += escapeRegex(key.slice(offset, match.index));
      pattern += '([\\s\\S]+?)';
      slots.push(match[1]!);
      offset = match.index + match[0].length;
    }
    if (slots.length) templates.push({ match: new RegExp(`^${pattern}${escapeRegex(key.slice(offset))}$`, 'u'), value, slots });
  }
  // Whole phrases win. The fallback handles labels composed with numbers/units,
  // never identifiers or source data: callers use this only at display boundaries.
  const keys = [...exact.keys()].filter(key => /\p{Script=Han}/u.test(key) && !/\{\d+\}/.test(key)).sort((a, b) => b.length - a.length);
  const value = { exact, templates, fragments: keys.length ? new RegExp(keys.map(escapeRegex).join('|'), 'gu') : null };
  compiled.set(catalog, value);
  return value;
}

export function translate(source: string, locale: Locale = browserLocale(), catalog: Catalog = defaultCatalog): string {
  if (locale !== 'fr' || !source) return source;
  const strings = compile(catalog);
  const resolve = (text: string, depth: number): string => {
    const normalized = normalizeText(text);
    const exact = strings.exact.get(normalized);
    if (exact !== undefined) return exact;
    if (depth < 6) {
      for (const template of strings.templates) {
        const match = template.match.exec(normalized);
        if (!match) continue;
        const values = new Map(template.slots.map((slot, index) => [slot, resolve(match[index + 1]!, depth + 1)]));
        return template.value.replace(/\{(\d+)\}/g, (original, slot: string) => values.get(slot) ?? original);
      }
    }
    return strings.fragments ? normalized.replace(strings.fragments, word => strings.exact.get(word) ?? word) : normalized;
  };
  const leading = source.match(/^\s*/u)?.[0] ?? '';
  const trailing = source.match(/\s*$/u)?.[0] ?? '';
  if (!source.trim()) return source;
  return leading + resolve(source, 0) + trailing;
}
