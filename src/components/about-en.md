# Contribute

This is an unofficial fan wiki for Random Dice 2. It is not affiliated with the game's developer.
The data comes from the game client, and the site is maintained by players on
[GitHub](https://github.com/NatsuYukiowob/rd2-wiki).

## Report a data error

If a number, name or description on the site does not match the game, please
[open an issue](https://github.com/NatsuYukiowob/rd2-wiki/issues/new) and attach an in-game screenshot
that shows what the game displays. Writing in English is fine.

## Translations

The English version is a work in progress; progress and discussion are in
[issue #146](https://github.com/NatsuYukiowob/rd2-wiki/issues/146).

- **Game text** (node names, descriptions, keywords, tactics, monsters, artifacts, rewards) is generated from the
  official language columns of the game client, so it always matches what the game shows. Please do not edit
  `data/locales/` by hand; if a translated name looks wrong, open an issue with a screenshot instead.
- **Site text** (menus, buttons, explanations) lives in `src/lib/i18n-dicts.ts` and the `src/lib/*-i18n.ts` files. Pull requests are welcome;
  missing strings fall back to Traditional Chinese, so partial translations are fine.
- **A new language**: the game client also has Korean, Japanese, German, French, Russian, Portuguese and Spanish.
  Please open an issue first, so the game text can be generated before you translate the site text.

## Full contributor guide

The complete guide (how the data is organized, what CI checks, how to send a pull request) is written in
Traditional Chinese: [Contribute (Traditional Chinese)](https://rd2wiki.org/about/), or
[CONTRIBUTING.md](https://github.com/NatsuYukiowob/rd2-wiki/blob/main/CONTRIBUTING.md) on GitHub.
