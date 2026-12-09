# French localization

The original site is in Traditional Chinese (`zh-Hant`). French pages live under `/fr/`; their Chinese counterparts keep their existing URLs. This is a presentation layer for the community wiki, not a second copy of the game data.

## Source of truth

Keep `data/nodes.json`, the other canonical `data/*.json` files, the generated `TreeData`, node IDs, keyword keys, filter category values, and saved simulator state in their original form. The simulator and cost calculations use some source strings as lookup keys. Changing them to French would change behavior and break existing saves. `data/locales/fr/*.json` contains only mappings from an original display string to French.

French names and descriptions are community translations. They are not official game terminology. Preserve game numbers, operators, levels, and placeholders when translating an effect; do not imply a different mechanic. If an official term is unclear, describe the effect accurately rather than inventing a rule.

French translations of game text retain the original **111 Percent Inc.** attribution described in [the data copyright notice](../NOTICE.md). This project claims no new rights over that game material.

## Catalog format

Each JSON file is a flat object with source text as its key:

```json
{
  "骰子覺醒": "Éveil du dé",
  "前置鏈（{0} 個節點）": "Chaîne de prérequis ({0} nœuds)"
}
```

Use `{0}`, `{1}`, and so on for variable parts of a phrase. The runtime matches the original rendered phrase and translates captured parts recursively. For example, `前置鏈（3 個節點）` uses the second entry and becomes `Chaîne de prérequis (3 nœuds)`. An exact key has priority; the translator can also replace known fragments in a composed label. Catalog files are merged at build time, and conflicting French values for the same source key fail the build.

Keep compact canvas labels, longer descriptions, accessibility text, and runtime status messages in the catalog. A source may be split into several DOM text nodes by links or icons; add translations for those visible fragments as well as a full phrase where needed. Check the resulting sentence in the browser, especially around keyword links and currency icons.

## Rendering boundaries

Astro renders the canonical content and localizes the French page during prerender. `build:data` writes a browser runtime catalog to `src/generated/fr-runtime.json`; Vite serves it as a shared asynchronous chunk loaded once for French browser pages. Browser code then uses synchronous `translate()` for generated text and canvas or image text, and `translateHtml()` for newly inserted markup. Internal page links use `localizedPath()`. Translation must leave `data-*` attributes, IDs, hidden JSON payloads, scripts, styles, assets, and external URLs untouched. Keyword links retain their original `data-term` value while showing a French label. A search entered in French also matches translated names and descriptions without requiring accents or matching case; canonical Chinese queries still work.

Do not add a page-wide observer or patch browser DOM APIs to catch missed strings. Translate at the code path that creates the displayed content.

## Validation

With Node 24 or newer:

```bash
npm run validate
npm run typecheck
npx vitest run tests/lib/i18n.test.ts tests/lib/filter.test.ts
npm run build
npx playwright test tests/e2e/french-runtime.spec.ts --project=desktop
```

Playwright tests the built `dist/`; `npx playwright test` does not rebuild it. Run `npm run build` again after changing a catalog or source file. Check representative French pages and interactions in a browser: tree search and a keyword detail, simulator acquisition and totals, board statistics, and both image exports. Compare the Chinese and French results for the same state to verify that localization has not changed calculations.
