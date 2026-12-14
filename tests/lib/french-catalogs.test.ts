import { describe, expect, it } from 'vitest';
import { BATTLE_DICT } from '../../src/lib/battle-i18n';
import { BOARD_DICT } from '../../src/lib/board-i18n';
import { DICE_DICT } from '../../src/lib/dice-i18n';
import { GUIDE_DICT, GUIDE_GROUP_TEXT } from '../../src/lib/guide-i18n';
import { RELIC_DICT } from '../../src/lib/relic-i18n';
import { REWARDS_DICT } from '../../src/lib/rewards-i18n';
import { readFileSync } from 'node:fs';
import { namedEffects, type OffgameFile } from '../../src/lib/offgame';
import { treeDataFor } from '../../src/lib/tree-data';
import { PAGES_DICT } from '../../src/lib/pages-i18n';

const placeholders = (text: string) => [...text.matchAll(/\{(\w+)\}/g)].map(m => m[1]).sort();

describe('French site-owned catalogs', () => {
  it('preserves placeholders and has no Chinese fallback in translated entries', () => {
    for (const [catalog, dict] of Object.entries({
      battle: BATTLE_DICT, board: BOARD_DICT, dice: DICE_DICT,
      guide: GUIDE_DICT, relic: RELIC_DICT, rewards: REWARDS_DICT, pages: PAGES_DICT,
    })) {
      const zh = dict['zh-Hant'] as Record<string, string>;
      const fr = dict.fr as Record<string, string>;
      expect(Object.keys(fr).length, catalog).toBeGreaterThan(0);
      for (const [key, text] of Object.entries(fr)) {
        expect(placeholders(text), `${catalog}.${key}`).toEqual(placeholders(zh[key]!));
        expect(text, `${catalog}.${key}`).not.toMatch(/[㐀-鿿＀-￯]|[—–→←]/);
      }
    }
  });

  it('translates glossary group and tab descriptions', () => {
    for (const group of Object.values(GUIDE_GROUP_TEXT.groups.fr!)) {
      expect(`${group.title} ${group.blurb}`).not.toMatch(/[㐀-鿿]/);
    }
    for (const tab of Object.values(GUIDE_GROUP_TEXT.tabs.fr!)) {
      expect(`${tab.title} ${tab.intro}`).not.toMatch(/[㐀-鿿]/);
    }
  });

  it('uses French templates for board effect descriptions', () => {
    const raw = JSON.parse(readFileSync('data/offgame-effects.json', 'utf8')) as OffgameFile;
    const templates = JSON.parse(readFileSync('data/locales/fr/offgame-effects.json', 'utf8')) as Record<string, { template: string }>;
    const nodes = Object.fromEntries(treeDataFor('fr').nodes.map(n => [n.id, { name: n.name, description: n.description }]));
    const effects = namedEffects(raw, nodes, templates);
    for (const [id, { template }] of Object.entries(templates)) {
      expect(effects[id]?.template, id).toBe(template);
      expect(template, id).not.toMatch(/[㐀-鿿]/);
    }
  });
});
