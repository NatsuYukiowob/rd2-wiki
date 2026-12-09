import { browserLocale } from './core';
import { localizeTree } from './dom';

/** Localize freshly rendered markup before it enters the live document. */
export function translateHtml(html: string): string {
  if (browserLocale() !== 'fr') return html;
  const template = document.createElement('template');
  template.innerHTML = html;
  localizeTree(template.content, 'fr');
  return template.innerHTML;
}

export function localizeElement(element: Element): void {
  localizeTree(element, browserLocale());
}
