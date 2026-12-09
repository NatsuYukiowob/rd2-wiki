import { localizedPath, translate, type Catalog, type Locale } from './core';

const SKIP = new Set(['SCRIPT', 'STYLE', 'PRE', 'CODE', 'TEXTAREA']);
const VISIBLE_ATTRIBUTES = ['title', 'alt', 'placeholder', 'aria-label', 'aria-description', 'label'];

/** Walk real nodes, not serialized HTML, so translation cannot alter behavior keys. */
export function localizeTree(root: Node, locale: Locale, catalog?: Catalog): void {
  if (locale !== 'fr') return;
  if (root.nodeType === 3) {
    root.textContent = translate(root.textContent ?? '', locale, catalog);
    return;
  }
  if (root.nodeType === 1) {
    const element = root as Element;
    if (element.getAttribute('translate') === 'no' || SKIP.has(element.tagName.toUpperCase())) return;
    for (const attribute of VISIBLE_ATTRIBUTES) {
      const value = element.getAttribute(attribute);
      if (value) element.setAttribute(attribute, translate(value, locale, catalog));
    }
    if (element.tagName.toUpperCase() === 'A') {
      const href = element.getAttribute('href');
      if (href && !element.hasAttribute('hreflang')) element.setAttribute('href', localizedPath(href, locale));
    }
  }
  for (const child of [...root.childNodes]) localizeTree(child, locale, catalog);
}
