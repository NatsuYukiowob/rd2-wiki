/// <reference types="vite/client" />
// Build-time only: never import this module from a browser entry point.
import { parseHTML } from 'linkedom';
import { localizeTree } from './dom';
import type { Locale } from './core';

const catalogs = import.meta.glob<Record<string, string>>('../../../data/locales/fr/*.json', { eager: true, import: 'default' });
export const frenchCatalog: Record<string, string> = {};
for (const filename of Object.keys(catalogs).sort()) {
  for (const [source, french] of Object.entries(catalogs[filename]!)) {
    if (Object.hasOwn(frenchCatalog, source) && frenchCatalog[source] !== french) {
      throw new Error(`Conflicting French translation: ${source}`);
    }
    frenchCatalog[source] = french;
  }
}

export function localizeHtml(html: string, locale: Locale): string {
  if (locale !== 'fr') return html;
  const { document } = parseHTML(`<html><head></head><body>${html}</body></html>`);
  localizeTree(document.body, locale, frenchCatalog);
  return document.body.innerHTML;
}
