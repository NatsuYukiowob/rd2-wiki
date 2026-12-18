import { describe, it, expect } from 'vitest';
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { deflateSync } from 'node:zlib';
import { join } from 'node:path';
import { tmpDir } from '../helpers/tmp';
import { validate, webpMetadataChunks } from '../../tools/validate';
import type { GlossaryEntry, MaxLevelOfficial, UpgradeCostTable } from '../../src/lib/types';
import { riftIconGroup } from '../../tools/lib/icon-group';
import { readLocales, type LocaleFile } from '../../tools/lib/locales';

const svg = readFileSync('data/dice-tree.svg', 'utf8');
const nodeText: Record<string, Record<string, unknown>> = JSON.parse(readFileSync('data/nodes.json', 'utf8'));
const keywords: Record<string, GlossaryEntry> = JSON.parse(readFileSync('data/keywords.json', 'utf8'));
const upgradeCostTable: UpgradeCostTable = JSON.parse(readFileSync('data/upgrade-cost.json', 'utf8'));
const maxLevelOfficial: MaxLevelOfficial = JSON.parse(readFileSync('data/maxlevel-official.json', 'utf8'));
const unlockExceptions: Record<string, { unlockVia: string; note?: string }> =
  JSON.parse(readFileSync('data/unlock-exceptions.json', 'utf8'));
const changelog: unknown = JSON.parse(readFileSync('data/changelog.json', 'utf8'));
const iconsDir = 'data/icons';
const dataDir = 'data';
const boardIcons: Record<string, string> = JSON.parse(readFileSync('data/board-icons.json', 'utf8'));
const boardIconsDir = 'data/board-icons';
const dice3Icons: Record<string, string> = JSON.parse(readFileSync('data/dice3-icons.json', 'utf8'));
const dice3IconsDir = 'data/dice3-icons';
const passiveUpgradeCost: unknown = JSON.parse(readFileSync('data/passive-upgrade-cost.json', 'utf8'));
const diceStats: unknown = JSON.parse(readFileSync('data/dice-stats.json', 'utf8'));
const tactics: unknown = JSON.parse(readFileSync('data/tactics.json', 'utf8'));
const tacticIconsDir = 'data/tactic-icons';
const boss: unknown = JSON.parse(readFileSync('data/boss.json', 'utf8'));
const bossIconsDir = 'data/boss-icons';
const prereqRanks: unknown = JSON.parse(readFileSync('data/prereq-ranks.json', 'utf8'));
const riftShop: unknown = JSON.parse(readFileSync('data/rift-shop.json', 'utf8'));
const riftShopIconsDir = 'data/rift-shop-icons';
const offgameEffects: unknown = JSON.parse(readFileSync('data/offgame-effects.json', 'utf8'));
const relics: unknown = JSON.parse(readFileSync('data/relics.json', 'utf8'));
const relicIconsDir = 'data/relic-icons';
const relicLevels: unknown = JSON.parse(readFileSync('data/relic-levels.json', 'utf8'));
const relicCrystal: unknown = JSON.parse(readFileSync('data/relic-crystal.json', 'utf8'));
const seasons: unknown = JSON.parse(readFileSync('data/seasons.json', 'utf8'));
const rewards: unknown = JSON.parse(readFileSync('data/rewards.json', 'utf8'));
const events: unknown = JSON.parse(readFileSync('data/events.json', 'utf8'));
const eventShotsDir = 'public/events';
const opts = {
  keywords, nodeText, upgradeCostTable, maxLevelOfficial, unlockExceptions, changelog, iconsDir, dataDir,
  boardIcons, boardIconsDir, dice3Icons, dice3IconsDir, passiveUpgradeCost, diceStats,
  tactics, tacticIconsDir, boss, bossIconsDir, prereqRanks, riftShop, riftShopIconsDir, offgameEffects,
  events, eventShotsDir, relics, relicIconsDir, relicLevels, relicCrystal, seasons, rewards,
  locales: readLocales('data/locales'),
};

/** 換掉升級費用表、其餘照舊。深拷貝理由同 patch()。 */
const withTiers = (over: unknown) => ({ ...opts, passiveUpgradeCost: over });
/** 真實資料的深拷貝，給「只改一個地方」的破壞測試用。 */
const tiers = () => structuredClone(passiveUpgradeCost) as {
  tiers: Record<string, { maxLevel: number; unlockGold: number; bands: { from: number; to: number; gold: number; core: number }[] }>;
  // mythic（超越核心）是選填的（見 LevelCost）：只有超越骰子符文的 special 表用得到，寫了才驗。
  special: Record<string, { maxLevel: number; levels: { level: number; gold: number; core: number; mythic?: Record<string, number> }[] }>;
};

/**
 * 產生一份「只改了某幾筆」的 nodes.json。文案搬進 JSON 之後，破壞文案的測試不再是對 SVG 字串
 * 做 replace，而是改這份物件——這正是 #21 要換到的東西：一筆改動就是一行 diff。
 *
 * 深拷貝而不是淺層展開：`{...nodeText, '1001': {...}}` 只換掉被指名的那幾筆，但測試若寫成
 * `patch({'1001': {...nodeText['1001'], name: 'x'}})` 之外的形式（例如直接 mutate），
 * 就會污染其他測試共用的 `nodeText`，而症狀是「單獨跑綠、全部一起跑紅」。
 */
const patch = (over: Record<string, unknown>) => ({
  ...opts,
  nodeText: { ...structuredClone(nodeText), ...over },
});

/**
 * 從正本裡把邊的 `d` 屬性全撈出來。規則 5／6 的測試要「挑一條真實存在的邊來破壞」，
 * 以前是把座標字面值寫死在測試裡——版面一改，replace 就變成 no-op，測試安靜地什麼都沒驗到
 * 卻仍然是綠的（這正是這次改版時被抓到的情形）。改成從資料當場取，版面再怎麼變都還是在驗
 * 「破壞一條真的邊會不會被擋下來」這件事。
 */
const edgeDs = [...svg.matchAll(/<path class="edge"[^>]*d="([^"]+)"/g)].map(m => m[1]!);

/** 一張真的 48x31 PNG（全透明），用來驗「解析度太低」這條規則——必須是合法 PNG，否則會先被
 *  「不是有效的 PNG」那條擋掉，測不到解析度檢查。 */
const TINY_PNG = (() => {
  const chunk = (type: string, data: Buffer) => {
    const len = Buffer.alloc(4);
    len.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'ascii'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body) >>> 0);
    return Buffer.concat([len, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(48, 0);
  ihdr.writeUInt32BE(31, 4);
  ihdr[8] = 8; ihdr[9] = 6; // 8-bit RGBA
  const raw = Buffer.alloc(31 * (1 + 48 * 4));
  return Buffer.concat([
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    chunk('IHDR', ihdr),
    chunk('IDAT', deflateSync(raw)),
    chunk('IEND', Buffer.alloc(0)),
  ]);
})();

function crc32(buf: Buffer): number {
  let c = ~0;
  for (const byte of buf) {
    c ^= byte;
    for (let k = 0; k < 8; k++) c = (c >>> 1) ^ (0xedb88320 & -(c & 1));
  }
  return ~c;
}

describe('validate', () => {
  it('現有資料為黃金樣本：errors 與 warnings 都必須為零', () => {
    const result = validate(svg, opts);
    expect(result.errors).toEqual([]);
    // 圖示都存在、雜湊相符、尺寸合格、且都被引用，沒有 data-wip 節點；2026-08-20 起
    // 描述裡也不再有 `{n}` 佔位符（改成遊戲內實際顯示的文字），所以警告應該一條都沒有。
    // ⚠️ 這裡刻意驗「等於空陣列」而不是「每一條都符合某個樣式」——後者在陣列為空時
    // 恆為真，等於什麼都沒驗。
    expect(result.warnings).toEqual([]);
  });

  it('規則 9：描述裡出現 {n} 佔位符會被列進 warnings（不擋 PR）', () => {
    // 真實資料現在一個佔位符都沒有，這條就是那個機制唯一的守門員——上游隨時可能再冒出
    // 新的 `{n}`，沒有它的話整段偵測邏輯被拿掉也不會有人發現。
    // （#21 之前這裡要同時改 data-description 與 <title> 兩處，因為舊的規則 1 要求兩者逐字
    // 相同；文案搬進 nodes.json 之後副本沒了，改一個欄位就是改一個欄位。）
    const result = validate(svg, patch({
      '5302': { ...nodeText['5302'], description: nodeText['5302']!.description!.toString().replace('#僵硬範圍增加30%', '#僵硬範圍增加30%(+{1}%)') },
    }));
    expect(result.errors).toEqual([]);                       // 佔位符只警告、不擋
    expect(result.warnings.some(w => /規則 9.*5302.*佔位符/.test(w))).toBe(true);
  });

  it('規則 2：重複 id 會被擋', () => {
    const broken = svg.replace('data-id="1002"', 'data-id="1001"');
    expect(validate(broken, opts).errors.some(e => /重複.*id/.test(e))).toBe(true);
  });

  it('規則 3：支援節點換成分支色、或節點畫成別的分支的顏色，都會被擋', () => {
    // 支援節點的 stroke 換成自然色：type 說支援、stroke 說不是。
    const support = svg.replace(/(data-id="1114"><polygon [^>]*stroke=")#f3c5ff/, '$1#ef625e');
    expect(support).not.toBe(svg);
    expect(validate(support, opts).errors.some(e => /規則 3: 節點 1114 的 stroke 與 type 不對應/.test(e))).toBe(true);
    // 自然系（1xxx）的骰子畫成工程色：type 與 stroke 都不是支援，前一條放得過它，畫面上卻是錯色。
    const branch = svg.replace(/(data-id="1002"><rect [^>]*stroke=")#ef625e/, '$1#50b7d8');
    expect(branch).not.toBe(svg);
    expect(validate(branch, opts).errors.some(e => /規則 3: 節點 1002 的 stroke #50b7d8 是 engineering 分支的顏色，與 id 的分支 nature 不符/.test(e))).toBe(true);
  });

  it('規則 4：不合文法的成本會被擋', () => {
    expect(validate(svg, patch({ '1001': { ...nodeText['1001'], cost: '免費' } }))
      .errors.some(e => /成本/.test(e))).toBe(true);
  });

  it('規則 5：邊的端點沒對上節點中心會被擋', () => {
    // 把第一條邊的終點挪到 (7, 7)——畫布左上角的空白處，不可能是任何節點中心。
    const d = edgeDs[0]!;
    const broken = svg.replace(d, d.replace(/L [-\d.]+ [-\d.]+$/, 'L 7 7'));
    expect(broken).not.toBe(svg);
    expect(validate(broken, opts).errors.some(e => /端點/.test(e))).toBe(true);
  });

  it('規則 10：中央樞紐的放射線指向不存在的節點會被擋', () => {
    const broken = svg.replace(/(<g class="tree-center" data-links=")[^"]*"/, '$19999 2001 3001 4008 5002"');
    expect(broken).not.toBe(svg);
    expect(validate(broken, opts).errors.some(e => /規則 10.*9999/.test(e))).toBe(true);
  });

  it('規則 10：中央樞紐的圖檔不存在會被擋', () => {
    const broken = svg.replace('href="tree-center.png"', 'href="tree-center-not-here.png"');
    expect(broken).not.toBe(svg);
    expect(validate(broken, opts).errors.some(e => /規則 10.*不存在/.test(e))).toBe(true);
  });

  it('規則 10：樞紐的連線跟預期的根不一致時只警告、不擋 PR', () => {
    // 少接一條線不會讓資料變不合法，但幾乎一定是漏改——列進 warnings 讓 PR 摘要看得到。
    const broken = svg
      .replace(/(<g class="tree-center" data-links=")[^"]*"/, '$11001 2001 3001 4008"')
      .replace(/\n<path class="tree-center-link"[^>]*\/>(?=\n<image href="tree-center)/, '');
    expect(broken).not.toBe(svg);
    const result = validate(broken, opts);
    expect(result.errors).toEqual([]);
    expect(result.warnings.some(w => /規則 10.*5002/.test(w))).toBe(true);
  });

  it('規則 10：放射線的終點沒對上 data-links 指定的節點中心會被擋', () => {
    // 站台是拿 links 的 id 去查節點座標、自己重畫這五條線，所以正本畫歪了站台完全看不出來，
    // 只有 CI 擋得住——正本與線上版會安靜地長得不一樣。
    const d = /tree-center-link" d="([^"]+)"/.exec(svg)![1]!;
    const broken = svg.replace(d, d.replace(/L [-\d.]+ [-\d.]+$/, 'L 7.00 7.00'));
    expect(broken).not.toBe(svg);
    expect(validate(broken, opts).errors.some(e => /規則 10.*放射線.*沒對上/.test(e))).toBe(true);
  });

  it('規則 10：data-links 順序被調換會被擋（線與 id 對不上）', () => {
    const broken = svg.replace(/(<g class="tree-center" data-links=")[^"]*"/, '$12001 1001 3001 4008 5002"');
    expect(broken).not.toBe(svg);
    expect(validate(broken, opts).errors.some(e => /規則 10.*放射線/.test(e))).toBe(true);
  });

  it('規則 10：樞紐的圖解析度低於顯示尺寸兩倍會被擋', () => {
    const tinyDir = tmpDir('rd2-center-');
    for (const f of readdirSync(iconsDir)) writeFileSync(join(tinyDir, f), readFileSync(join(iconsDir, f)));
    // 48x31 的縮圖：建置期會把它放大四倍，成品是一團糊，過去什麼規則都沒擋
    writeFileSync(join(tinyDir, 'tree-center.png'), TINY_PNG);
    const result = validate(svg, { ...opts, dataDir: tinyDir });
    expect(result.errors.some(e => /規則 10.*小於顯示尺寸的兩倍/.test(e))).toBe(true);
  });

  it('規則 7(e)：顯示尺寸相對圖示解析度過大會被擋', () => {
    // 顯示尺寸 2026-08-18 改成逐節點寫在正本裡（不再由類型推導），這條是它唯一的守門員：
    // 少了它，一個 width="500" 的節點會讓 sprite 為它開一個 500×500 分區、拿 104px 的來源
    // 拉上去，站台上是一塊糊掉的巨型貼圖，而 CI 全綠。
    const broken = svg.replace(
      /(<image href="icons\/[0-9a-f]{12}\.png" x="[-\d.]+" y="[-\d.]+" )width="[\d.]+" height="[\d.]+"/,
      '$1width="500" height="500"',
    );
    expect(broken).not.toBe(svg);
    expect(validate(broken, opts).errors.some(e => /規則 7\(e\)/.test(e))).toBe(true);
  });

  it('規則 7(f)：同一張圖被不同顯示尺寸的節點共用會被擋，同尺寸共用則放行', () => {
    // sprite 的格子是按引用者的顯示尺寸打包的，一圖兩種尺寸時有一顆拿到錯的格子、被縮放過去畫。
    // 1115（被動，34×34）改指 1002（骰子，50×53）的圖。
    const icon1002 = /data-id="1002">[^]*?<image href="icons\/([0-9a-f]{12})\.png"/.exec(svg)![1]!;
    const broken = svg.replace(/(data-id="1115">[^]*?<image href="icons\/)[0-9a-f]{12}(\.png")/, `$1${icon1002}$2`);
    expect(broken).not.toBe(svg);
    expect(validate(broken, opts).errors.some(e => /規則 7\(f\): 圖示 [0-9a-f]{12} 被不同顯示尺寸的節點共用（.*1115 是 34x34/.test(e))).toBe(true);
    // 真實資料裡就有同尺寸共用的一組（黃金樣本零錯誤），不需要另造。
    expect(validate(svg, opts).errors.filter(e => /規則 7\(f\)/.test(e))).toEqual([]);
    // href 寫壞的節點 icon 是空字串：那是 7(a) 的事，不能擠進同一個空名字的桶多報一條尺寸衝突。
    const badHref = svg
      .replace(/(data-id="1002">[^]*?<image href=")icons\//, '$1img/')
      .replace(/(data-id="1115">[^]*?<image href=")icons\//, '$1img/');
    const r = validate(badHref, opts).errors;
    expect(r.filter(e => /規則 7\(a\)/.test(e))).toHaveLength(2);
    expect(r.filter(e => /規則 7\(f\)/.test(e))).toEqual([]);
  });

  it('規則 5：邊少了 marker-end 會被擋', () => {
    const broken = svg.replace('<path class="edge" marker-end="url(#arrow)"', '<path class="edge"');
    expect(validate(broken, opts).errors.some(e => /marker-end/.test(e))).toBe(true);
  });

  it('規則 5：同一條邊寫兩次會被擋，而且指得出是哪一條', () => {
    // 寫死邊數的測試擋得到這件事，但說不出是哪一條；而貢獻者可能以為自己加了一條邊，順手把數字也改了。
    const edge = svg.match(/<path class="edge"[^>]*\/>/)![0];
    const broken = svg.replace('</svg>', `${edge}\n</svg>`);
    expect(validate(broken, opts).errors.some(e => /規則 5: 邊 \d{4} → \d{4} 重複出現/.test(e))).toBe(true);
  });

  it('規則 6：從根不可達的節點會被擋', () => {
    // 要讓某個節點真的變不可達，必須挑「終點只有這一條入邊」的邊來刪；隨便刪一條的話，
    // 多重前置的節點（實際資料有 14 個）還有別的爸爸，圖仍然連通，測試就變成偽陰性。
    const inDegree = new Map<string, number>();
    for (const d of edgeDs) {
      const to = d.slice(d.indexOf(' L ') + 3);
      inDegree.set(to, (inDegree.get(to) ?? 0) + 1);
    }
    const soleParentEdge = edgeDs.find(d => inDegree.get(d.slice(d.indexOf(' L ') + 3)) === 1)!;
    expect(soleParentEdge).toBeDefined();
    const broken = svg.replace(new RegExp(`<path class="edge"[^>]*d="${soleParentEdge.replace(/[.]/g, '\\.')}"\\s*/>`), '');
    expect(broken).not.toBe(svg);
    const errors = validate(broken, opts).errors;
    expect(errors.some(e => /不可達/.test(e))).toBe(true);
    // 那顆沒了入邊就成了根：「非預期的根」要指名它，不只有下游的不可達。
    // 邊的終點落在那顆節點的中心（規則 5 的容差內），用數值比對找它，不比字串。
    const [ox, oy] = soleParentEdge.slice(soleParentEdge.indexOf(' L ') + 3).split(' ').map(Number);
    const orphanId = [...svg.matchAll(/transform="translate\(([\d.]+),([\d.]+)\)" data-id="(\d+)"/g)]
      .find(m => Math.hypot(Number(m[1]) - ox!, Number(m[2]) - oy!) < 1)?.[3];
    expect(orphanId, '前提：找得到那條邊終點上的節點').toBeDefined();
    expect(errors.some(e => e.includes('非預期的根') && e.includes(orphanId!))).toBe(true);
  });

  it('規則 6：加一條反向邊造出環會被擋', () => {
    const [from, to] = edgeDs[0]!.slice(2).split(' L ');
    const broken = svg.replace('</svg>', `<path class="edge" marker-end="url(#arrow)" d="M ${to} L ${from}" />\n</svg>`);
    expect(validate(broken, opts).errors.some(e => /規則 6: 偵測到環/.test(e))).toBe(true);
  });

  it('規則 6：預期的根被接上一條入邊（不再是根）會被擋', () => {
    // 刪掉根節點會連帶觸發規則 19 與一長串「從根不可達」；讓它多一條入邊才是只動這一件事。
    const centerOf = (id: string) => {
      const m = new RegExp(`transform="translate\\(([\\d.]+),([\\d.]+)\\)" data-id="${id}"`).exec(svg)!;
      return `${m[1]} ${m[2]}`;
    };
    const broken = svg.replace('</svg>', `<path class="edge" marker-end="url(#arrow)" d="M ${centerOf('2001')} L ${centerOf('1001')}" />\n</svg>`);
    expect(validate(broken, opts).errors.some(e => /規則 6: 缺少預期的根 1001/.test(e))).toBe(true);
  });

  it('規則 6：帶 data-wip 的新節點不會被誤擋（偽陽性測試），且會被列入 warnings', () => {
    const wip = svg.replace('</svg>',
      '<g class="node" data-wip="1" transform="translate(300.00,300.00)" data-id="1099">' +
      '<rect x="-36" y="-28" width="72" height="56" stroke="#ef625e"/>' +
      '<image href="icons/000000000000.png" width="56" height="56"/></g></svg>');
    const wipText = {
      ...nodeText,
      '1099': { name: '測試骰子', label: '測試骰子', type: '骰子', gameId: 'D999', cost: '核心 5', maxLevel: 1, description: '測試', awakening: '測試覺醒' },
    };
    // 圖示內容檢查（規則 7b/7c）與這條測試的重點無關，所以用一個獨立的暫存目錄放假圖示，
    // 不動到真正的 data/icons；假圖示的雜湊／格式不會通過規則 7，但那是預期中的另一個
    // 錯誤，不影響本測試只關心的「不可達」斷言。
    const tmpIconsDir = tmpDir('rd2-wiki-icons-');
    writeFileSync(join(tmpIconsDir, '000000000000.png'), Buffer.from('not-a-real-png'));
    const result = validate(wip, { ...opts, nodeText: wipText, iconsDir: tmpIconsDir });
    expect(result.errors.some(e => /不可達/.test(e))).toBe(false);
    expect(result.warnings.some(w => /規則 6\(c\)/.test(w) && w.includes('1099'))).toBe(true);
  });

  it('規則 8：# 標記比不到白名單會被擋', () => {
    expect(validate(svg, patch({ '1002': { ...nodeText['1002'], description: '於怪物移動路徑上，設置#不存在的關鍵字' } }))
      .errors.some(e => /白名單/.test(e))).toBe(true);
  });

  it('規則 8(b)：詞彙表缺 desc、色碼不合法、或解釋裡的 # 查不到，都會被擋', () => {
    const bad = (patch: Record<string, unknown>) =>
      validate(svg, { ...opts, keywords: { ...keywords, ...patch } as typeof keywords }).errors;

    expect(bad({ 冰凍: { code: 'FROZEN', color: '#9B6BFF', desc: '' } }).some(e => /缺少 desc/.test(e))).toBe(true);
    expect(bad({ 冰凍: { code: 'FROZEN', color: '藍色', desc: '移動速度減少' } }).some(e => /color/.test(e))).toBe(true);
    expect(bad({ 冰凍: { code: '', color: '#9B6BFF', desc: '移動速度減少' } }).some(e => /缺少 code/.test(e))).toBe(true);
    // 解釋文字會跟著節點一起顯示給玩家，裡面的 # 指到不存在的詞就是面板上一個查不到東西的標記，
    // 而逐節點的規則 8 只掃 data-description，永遠掃不到它。
    expect(bad({ 冰凍: { code: 'FROZEN', color: '#9B6BFF', desc: '對#根本沒這個詞 生效' } })
      .some(e => /8\(b\).*白名單/.test(e))).toBe(true);
    // 沒有動過的正本＋正本詞彙表不該有任何 8(b) 問題
    expect(validate(svg, opts).errors.filter(e => /8\(b\)/.test(e))).toEqual([]);
  });

  it('規則 14：骰子漏填覺醒、或非骰子多填覺醒，都會被擋', () => {
    const { awakening: _dropped, ...noAwakening } = nodeText['1001']!;
    expect(validate(svg, patch({ '1001': noAwakening })).errors.some(e => /規則 14.*缺少 awakening/.test(e))).toBe(true);

    // 把覺醒掛到一個符文節點上
    expect(validate(svg, patch({ '1201': { ...nodeText['1201'], awakening: '不該出現在這裡' } }))
      .errors.some(e => /規則 14.*不該有 awakening/.test(e))).toBe(true);

    // 覺醒文字裡的 # 一樣要在白名單裡
    expect(validate(svg, patch({ '1001': { ...nodeText['1001'], awakening: '賦予#根本沒這個詞' } }))
      .errors.some(e => /規則 14.*白名單/.test(e))).toBe(true);
  });

  it('規則 8(b)：別名只准指到有解釋的本尊，而且不准鏈', () => {
    const bad = (patch: Record<string, unknown>) =>
      validate(svg, { ...opts, keywords: { ...keywords, ...patch } as typeof keywords }).errors;
    expect(bad({ 播種: { aliasOf: '沒有這個詞' } }).some(e => /aliasOf 指向不存在/.test(e))).toBe(true);
    expect(bad({ 播種: { aliasOf: '傳送' } }).some(e => /指向另一個別名/.test(e))).toBe(true);
    expect(validate(svg, opts).errors.filter(e => /8\(b\)/.test(e))).toEqual([]);
  });

  // code 從 2026-08-22 起是 /dice 與 /guide/* 上詞條的 HTML id 與網址錨點
  // （`/guide/keywords#FROZEN`），撞號的兩個詞在同一頁上只有第一個連得到。
  it('規則 8(b)：code 撞號或不是合法錨點都會被擋', () => {
    const bad = (patch: Record<string, unknown>) =>
      validate(svg, { ...opts, keywords: { ...keywords, ...patch } as typeof keywords }).errors;
    // 把「冰凍」的 code 改成跟「燙傷」一樣
    expect(bad({ 冰凍: { ...keywords['冰凍'], code: 'BURN' } }).some(e => /code BURN 重複/.test(e))).toBe(true);
    expect(bad({ 冰凍: { ...keywords['冰凍'], code: '冰凍' } }).some(e => /不是合法的錨點/.test(e))).toBe(true);
    expect(bad({ 冰凍: { ...keywords['冰凍'], code: 'A B' } }).some(e => /不是合法的錨點/.test(e))).toBe(true);
    // 色碼決定這個詞印在 /guide 的哪一頁。沒見過的顏色＝那個詞從每一頁消失，而引用它的
    // `#關鍵字` 全部連到不存在的錨點，兩件事在畫面上都不報錯。
    expect(bad({ 冰凍: { ...keywords['冰凍'], color: '#123456' } })
      .some(e => /不屬於已知的關鍵字分組/.test(e))).toBe(true);
    expect(validate(svg, opts).errors.filter(e => /8\(b\)/.test(e))).toEqual([]);
  });

  // 規則 20 擋的不是「日誌寫錯」，是「資料改了、日誌沒改」——那件事沒有其他規則看得到。
  it('規則 20：更新日誌的最新資料條目必須跟資料正本的版本欄位一致', () => {
    const withLog = (c: unknown) => validate(svg, { ...opts, changelog: c }).errors.filter(e => /規則 20/.test(e));
    const log = structuredClone(changelog) as { entries: Record<string, unknown>[] };
    const latestDataIndex = log.entries.findIndex(e => e.data !== undefined);

    // 資料版本往前走、日誌沒跟上
    const stale = structuredClone(log);
    (stale.entries[latestDataIndex]!.data as Record<string, string>).gameVersion = '1.0.2';
    expect(withLog(stale).some(e => /寫遊戲版本 1\.0\.2/.test(e))).toBe(true);

    const staleBundle = structuredClone(log);
    (staleBundle.entries[latestDataIndex]!.data as Record<string, string>).gameBundle = '0.0.5';
    expect(withLog(staleBundle).some(e => /寫資源包 0\.0\.5/.test(e))).toBe(true);

    const staleDate = structuredClone(log);
    staleDate.entries[latestDataIndex]!.date = '2026-08-21';
    expect(withLog(staleDate).some(e => /日期 2026-08-21 與資料正本/.test(e))).toBe(true);

    // 條目順序寫反、結構壞掉、以及完全沒有資料條目
    const outOfOrder = structuredClone(log);
    outOfOrder.entries[0]!.date = '2026-01-01';
    expect(withLog(outOfOrder).some(e => /必須由新到舊排列/.test(e))).toBe(true);
    expect(withLog({ entries: [] }).some(e => /entries 必須是非空陣列/.test(e))).toBe(true);
    expect(withLog({ entries: log.entries.filter(e => e.data === undefined) })
      .some(e => /沒有任何日誌記錄/.test(e))).toBe(true);

    // `"data": null` 要報成規則 20 的錯，不能讓 validate 自己炸成堆疊追蹤——這支是資料的
    // 守門員，它壞掉時給貢獻者的訊息必須仍然是「哪一筆、哪裡不對」。
    const nulled = structuredClone(log);
    nulled.entries[latestDataIndex]!.data = null;
    expect(() => withLog(nulled)).not.toThrow();
    expect(withLog(nulled).some(e => /data 必須是同時有 gameVersion 與 gameBundle 的物件/.test(e))).toBe(true);

    // 現行資料是黃金樣本
    expect(withLog(changelog)).toEqual([]);
  });

  it('規則 20：日期形狀對、但日曆上沒有的那一天會被擋', () => {
    const withLog = (c: unknown) => validate(svg, { ...opts, changelog: c }).errors.filter(e => /規則 20/.test(e));
    for (const date of ['2026-99-99', '2026-02-30']) {
      const log = structuredClone(changelog) as { entries: Record<string, unknown>[] };
      log.entries[log.entries.length - 1]!.date = date;
      expect(withLog(log).some(e => /date 必須是 YYYY-MM-DD 絕對日期/.test(e))).toBe(true);
    }
  });

  it('規則 15：升級花費表的等級不連續、或 1 級金額與正本的解鎖金幣對不起來，都會被擋', () => {
    const withTable = (t: unknown) => validate(svg, { ...opts, upgradeCostTable: t as UpgradeCostTable }).errors;

    const gap = { ...upgradeCostTable, levels: upgradeCostTable.levels.filter(r => r.level !== 3) };
    expect(withTable(gap).some(e => /規則 15.*連續/.test(e))).toBe(true);

    // 這一條是兩份資料唯一的交點：表格說 1 級要 9,999 金幣，正本卻寫 2,000
    const drift = {
      ...upgradeCostTable,
      levels: upgradeCostTable.levels.map(r => (r.level === 1 ? { ...r, gold: 9999 } : r)),
    };
    const errs = withTable(drift);
    expect(errs.some(e => /規則 15.*解鎖金幣 2000 與升級花費表 1 級的 9999 不一致/.test(e))).toBe(true);
    expect(errs.filter(e => /規則 15/.test(e)).length).toBe(44);   // 44 個 50 級符文全部報（1.1.6 扭曲鈍化 5210 +1）

    expect(withTable({ ...upgradeCostTable, appliesTo: { type: 'rune', maxLevel: 49 } })
      .some(e => /規則 15.*表格長度/.test(e))).toBe(true);
    // 原型鍵（constructor、toString）在一般物件上查得到值，不能被當成合法的節點型別。
    for (const type of ['constructor', 'toString', 'foo']) {
      expect(withTable({ ...upgradeCostTable, appliesTo: { type, maxLevel: 50 } })
        .some(e => /規則 15: appliesTo\.type .* 不是合法的節點型別/.test(e)), type).toBe(true);
    }
    // 只驗金幣的話這條會漏：上游哪天讓符文解鎖也吃核心，表格 1 級仍寫 core: 0，
    // 面板那句「含解鎖那一次」就少報核心，而規則 15 全綠。
    const coreDrift = {
      ...upgradeCostTable,
      levels: upgradeCostTable.levels.map(r => (r.level === 1 ? { ...r, core: 7 } : r)),
    };
    expect(withTable(coreDrift).some(e => /規則 15.*解鎖核心 0 與升級花費表 1 級的 7 不一致/.test(e))).toBe(true);

    expect(withTable(null).filter(e => /規則 15/.test(e))).toEqual([]);
    expect(validate(svg, opts).errors.filter(e => /規則 15/.test(e))).toEqual([]);
  });

  // 規則 15 拿的是**通用表**的第 1 級去對節點的解鎖成本，而 `special` 的定義就是
  // 「套不進通用表的節點」——對一顆官方單獨列表的骰子符文問這件事，答案本來就會不一致。
  // v1.1.0 的太陽強化正是這種節點（20 級、解鎖 金幣 50,000／太陽核心 100、費用逐級不同），
  // 不讓開的話它一進正本就會讓規則 15 誤報。這裡拿 1201 當替身模擬那個形狀。
  it('規則 15：表格某一列不是物件、或 levels 不是陣列時報出列號，不丟例外', () => {
    // 直接讀 r.level 的話會丟 TypeError，前面累積的錯誤一起不見，CLI 只剩一段 stack trace。
    const run = (t: unknown) => validate(svg, { ...opts, upgradeCostTable: t });
    const nullRow = structuredClone(upgradeCostTable) as unknown as { levels: unknown[] };
    nullRow.levels[3] = null;
    expect(run(nullRow).errors.some(e => /規則 15: data\/upgrade-cost\.json 的第 4 列必須是物件，實際是 null/.test(e))).toBe(true);
    expect(run({ ...upgradeCostTable, levels: {} }).errors.some(e => /規則 15: .*levels 必須是陣列/.test(e))).toBe(true);
    expect(run([]).errors.some(e => /規則 15: .*最外層必須是物件/.test(e))).toBe(true);
    // 沒有這份資料時跟規則 20–29 一樣說一聲，不是零警告。
    expect(run(null).warnings.some(w => /規則 15: 沒有提供 data\/upgrade-cost\.json/.test(w))).toBe(true);
  });

  it('規則 15：出現在 special 裡的節點跳過通用表比對', () => {
    const withCost = patch({ '1201': { ...nodeText['1201'], cost: '金幣 50,000／太陽核心 100' } });
    const rule15of = (o: unknown) =>
      validate(svg, o as typeof opts).errors.filter(e => /規則 15/.test(e) && e.includes('1201'));

    // 反例：沒放進 special 時，規則 15 會拿通用表 1 級的 2,000 去對它的 50,000 而報錯
    expect(rule15of(withCost).length).toBeGreaterThan(0);

    // 放進 special 之後就讓開（`levelTableFor()` 執行期也是 special 優先，兩邊同一個判準）
    const t = tiers();
    t.special['1201'] = {
      maxLevel: 50,
      levels: Array.from({ length: 49 }, (_, i) => ({ level: i + 2, gold: 100000, core: 0, mythic: { solar: 200 } })),
    };
    expect(rule15of({ ...withCost, passiveUpgradeCost: t })).toEqual([]);
  });

  it('規則 17：描述被解析成別的意思時，官方滿級值是唯一會說話的東西', () => {
    // 前提斷言：這四種破壞法全都是合法的 SVG／成本／關鍵字，規則 1–16 一條都不會報。
    // 少了這行，下面的主斷言可能只是在驗「別條規則擋下來了」，規則 17 其實從沒執行過。
    // 1201 與 3201 共用同一段描述，所以「改描述」一律兩顆一起改——照抄舊版對 SVG 做
    // replaceAll 的語意。
    const bothRunes = (desc: string) => patch({
      '1201': { ...nodeText['1201'], description: desc },
      '3201': { ...nodeText['3201'], description: desc },
    });
    const only17 = (o: ReturnType<typeof bothRunes>) => validate(svg, o).errors.filter(e => /規則 17/.test(e));
    // ⚠️ 規則 28（Task 1）也拿同一段描述的「基礎(+每級)」對 offgame-effects.json 的 value／rankAdd，
    // 1201／3201 兩顆都在它的覆蓋範圍內，所以描述壞掉時規則 28 會跟規則 17 一起說話——這是兩條規則
    // 各自讀到同一個真的錯誤，不是誤報。這裡驗的仍是「規則 1–16 一條都不會報」，只是把新加入的
    // 規則 28 也一併排除，不代表它與規則 17 有耦合。
    const others = (o: ReturnType<typeof bothRunes>) => validate(svg, o).errors.filter(e => !/規則 (17|28)/.test(e));

    // (a) 描述漏寫「(+每級增量)」→ growth 變成 null，面板那行「1 級 X → 50 級 Y」整條消失，
    //     而正本看起來完全正常。1201 與 3201 共用同一段描述，所以兩顆都會報。
    const dropped = bothRunes('基本攻擊傷害增加20%');
    expect(others(dropped)).toEqual([]);
    expect(only17(dropped).some(e => /節點 1201（D0000）解析不出成長值/.test(e))).toBe(true);
    expect(only17(dropped)).toHaveLength(2);

    // (b) 每級增量抄錯一個數字 → 站台照樣算得出一個滿級值，只是那個值是錯的
    const wrongStep = bothRunes('基本攻擊傷害增加20%(+5%)');
    expect(others(wrongStep)).toEqual([]);
    expect(only17(wrongStep).some(e => /節點 1201（D0000）推算的 Lv\.50 滿級值 265 與官方資料表的 216 不一致/.test(e))).toBe(true);

    // (c) 這條規則的來由：正本原本寫「減少-0.5秒(+-0.2秒)」，站台算出「50 級 −10.3 秒」，
    //     一路上沒有任何檢查說話。把它改回舊寫法必須重新變紅，否則這條規則沒有守住它。
    const doubleNegative = patch({ '1204': { ...nodeText['1204'], description: '技能冷卻時間減少-0.5秒(+-0.2秒)' } });
    expect(others(doubleNegative)).toEqual([]);
    expect(only17(doubleNegative).some(e => /節點 1204（D0070）推算的 Lv\.50 滿級值 -10\.3 與官方資料表的 10\.3 不一致/.test(e))).toBe(true);

    // (d) 括號打成全形 → parseGrowth 的正則整段配不到，同樣安靜地退化成「沒有成長值」
    const fullWidth = bothRunes('基本攻擊傷害增加20%（+4%）');
    expect(others(fullWidth)).toEqual([]);
    expect(only17(fullWidth).some(e => /節點 1201（D0000）解析不出成長值/.test(e))).toBe(true);

    // 夾具指到不存在的管理 ID 也要擋：官方資料表換版時節點被砍掉，這是唯一會發現的地方
    const ghost = { ...maxLevelOfficial, values: { ...maxLevelOfficial.values, D9999: { level: 50, value: 1, unit: '%' as const } } };
    expect(validate(svg, { ...opts, maxLevelOfficial: ghost }).errors
      .some(e => /規則 17.*不存在的 gameId D9999/.test(e))).toBe(true);

    expect(validate(svg, { ...opts, maxLevelOfficial: null }).errors.filter(e => /規則 17/.test(e))).toEqual([]);
    expect(validate(svg, opts).errors.filter(e => /規則 17/.test(e))).toEqual([]);
  });

  it('規則 17：上游重新冒出 {n} 佔位符時只警告、不擋 PR（跟規則 9 的政策一致）', () => {
    // 規則 9 對佔位符的政策是「不擋 PR」，而 parseGrowth 對佔位符回的正是 growth: null。
    // 規則 17 若照 !growth 這一路報錯，下一次上游同步就會用「描述八成漏了 (+每級增量)」
    // 這句錯誤的診斷把 PR 擋死，同一份輸出裡規則 9 卻說「不擋 PR」——兩條規則自相矛盾。
    // 1203（D0060）在規則 17 的覆蓋範圍內，所以這是真的走到那條路徑。
    const result = validate(svg, patch({
      '1203': { ...nodeText['1203'], description: '#綻放傷害增加50%(+{1}%)' },
    }));
    expect(result.errors).toEqual([]);
    expect(result.warnings.some(w => /規則 9.*1203.*佔位符/.test(w))).toBe(true);
  });

  it('規則 17：夾具漏掉一顆等級上限大於 1 的符文＝單獨關掉它的檢查，要擋', () => {
    // 沒有這條下限，一個 PR 只要同時改壞成長值並把對應的鍵從夾具刪掉，CI 就全綠。
    const { D0060: _dropped, ...rest } = maxLevelOfficial.values;
    const holed = { ...maxLevelOfficial, values: rest };
    const errs = validate(svg, { ...opts, maxLevelOfficial: holed }).errors;
    expect(errs.some(e => /規則 17.*1203（D0060）.*沒有它的官方滿級值/.test(e))).toBe(true);
    // 前提斷言：真實夾具是滿的（44/44），否則上面那條只是在驗一個本來就缺的項目
    expect(validate(svg, opts).errors.filter(e => /規則 17/.test(e))).toEqual([]);
  });

  it('規則 17：官方滿級值某一筆不是 { level, value, unit } 時報出 gameId，不丟例外；沒提供時警告', () => {
    const run = (o: unknown) => validate(svg, { ...opts, maxLevelOfficial: o });
    const official = structuredClone(maxLevelOfficial) as unknown as { values: Record<string, unknown> };
    official.values['D0060'] = null;
    expect(run(official).errors.some(e => /規則 17: maxlevel-official\.json 的 D0060 必須是/.test(e))).toBe(true);
    official.values['D0060'] = { level: '50', value: 1, unit: '%' };
    expect(run(official).errors.some(e => /規則 17: maxlevel-official\.json 的 D0060 必須是/.test(e))).toBe(true);
    expect(run({ ...maxLevelOfficial, values: [] }).errors.some(e => /規則 17: .*values 必須是以 gameId 為鍵的物件/.test(e))).toBe(true);
    expect(run(null).warnings.some(w => /規則 17: 沒有提供 data\/maxlevel-official\.json/.test(w))).toBe(true);
  });

  describe('規則 31：可升級的節點要查得到費用表、解析得出成長值', () => {
    const only31 = (o: Parameters<typeof validate>[1]) => validate(svg, o).errors.filter(e => /規則 31/.test(e));

    it('真實資料零錯誤', () => {
      expect(only31(opts)).toEqual([]);
    });

    it('骰子的等級上限手誤成 5：兩件事都會說', () => {
      // 面板會印「等級上限 5」、/sim 卻因為查不到表只讓它停在 Lv.1；在這條規則之前 CI 全綠。
      const errs = only31(patch({ '1003': { ...nodeText['1003'], maxLevel: 5 } }));
      expect(errs).toHaveLength(1);
      expect(errs[0]).toMatch(/規則 31: 節點 1003（.*，骰子）的等級上限是 5，但查不到逐級升級費用表.*而且描述解析不出每級成長值/);
    });

    it('可升級的玩家被動描述漏了「(+每級增量)」會被擋', () => {
      const [id, rec] = Object.entries(nodeText).find(([, r]) => r['type'] === '玩家被動' && (r['maxLevel'] as number) > 1 && /\(\+/.test(String(r['description'])))!;
      const errs = only31(patch({ [id]: { ...rec, description: String(rec['description']).replace(/\(\+[^)]*\)/, '') } }));
      expect(errs.some(e => new RegExp(`規則 31: 節點 ${id}（.*描述解析不出每級成長值`).test(e))).toBe(true);
    });

    it('預設解鎖卻可升級的玩家被動查不到表會被擋（規則 22 不看沒付過解鎖費的節點）', () => {
      const [id] = Object.entries(nodeText).find(([, r]) => r['type'] === '玩家被動' && (r['maxLevel'] as number) > 1)!;
      const errs = only31({ ...opts, unlockExceptions: { ...unlockExceptions, [id]: { unlockVia: 'default', note: '初始解鎖' } } });
      expect(errs.some(e => new RegExp(`規則 31: 節點 ${id}（.*查不到逐級升級費用表`).test(e))).toBe(true);
    });

    it('type 寫錯（規則 3 的地盤）時不丟例外；成本寫壞（規則 4 的地盤）時成長值照查', () => {
      // 以前 typeOfZh() 的例外直接丟出規則 31，整個驗證器只剩一段 stack trace。
      for (const [id, type] of [['1101', '被動'], ['1201', '符文']] as const) {
        const run = () => validate(svg, patch({ [id]: { ...nodeText[id], type } }));
        expect(run).not.toThrow();
        expect(run().errors.some(e => new RegExp(`規則 3: 節點 ${id} 未知的 type`).test(e))).toBe(true);
      }
      // 成本壞掉以前會讓整顆節點跳過，(b) 要等下一輪 CI 才說。
      const errs = only31(patch({ '1003': { ...nodeText['1003'], maxLevel: 5, cost: '免費' } }));
      expect(errs.some(e => /規則 31: 節點 1003（.*描述解析不出每級成長值/.test(e))).toBe(true);
    });

    it('讓路：升級花費表缺席時不替每顆符文再報一次（規則 15 已經警告），符文的成長值是規則 17 的事', () => {
      expect(only31({ ...opts, upgradeCostTable: null })).toEqual([]);
      const rune = Object.entries(nodeText).find(([, r]) => r['type'] === '骰子符文' && (r['maxLevel'] as number) > 1 && /\(\+/.test(String(r['description'])))!;
      expect(only31(patch({ [rune[0]]: { ...rune[1], description: String(rune[1]['description']).replace(/\(\+[^)]*\)/, '') } }))).toEqual([]);
    });
  });

  it('規則 18：解鎖例外表的 key／unlockVia／note 寫壞都會被擋', () => {
    const withExc = (e: unknown) =>
      validate(svg, { ...opts, unlockExceptions: e as typeof unlockExceptions }).errors.filter(x => /規則 18/.test(x));

    // (a) key 打錯 → 查不到節點，那顆骰子安靜地變回「要花核心買」，整條前置鏈成本跟著變
    expect(withExc({ ...unlockExceptions, '5O08': { unlockVia: 'achievement', note: '競技場 300 分獎勵' } })
      .some(e => /不存在的節點 "5O08"/.test(e))).toBe(true);

    // (b) unlockVia 打錯 → 仍然 !== 'cost'，成本照樣被排除，但面板會印出字面的 undefined
    expect(withExc({ ...unlockExceptions, '5008': { unlockVia: 'quests', note: 'x' } })
      .some(e => /unlockVia "quests" 不合法/.test(e))).toBe(true);

    // (c) 'cost' 是預設值，寫進例外表沒有作用，卻會讓人以為有
    expect(withExc({ ...unlockExceptions, '5008': { unlockVia: 'cost' } })
      .some(e => /unlockVia "cost" 不合法/.test(e))).toBe(true);

    // (d) note 空字串 → 面板 meta 列尾巴變成一段空白
    expect(withExc({ ...unlockExceptions, '5008': { unlockVia: 'achievement', note: '' } })
      .some(e => /note 長度 0 不合法/.test(e))).toBe(true);

    // (e) unlockPaid／bypassPrereq 寫成非布林 → build-data 用的是 truthiness，`"false"`
    //     這種字串會被當成真。兩個旗標一個管錢、一個管前置鏈，寫反了畫面上都不會報錯。
    expect(withExc({ ...unlockExceptions, '5008': { unlockVia: 'achievement', note: 'x', unlockPaid: 'false' } })
      .some(e => /unlockPaid "false" 不合法/.test(e))).toBe(true);
    expect(withExc({ ...unlockExceptions, '5008': { unlockVia: 'achievement', note: 'x', bypassPrereq: 1 } })
      .some(e => /bypassPrereq 1 不合法/.test(e))).toBe(true);
    // 合法的 true 不可以被誤擋
    expect(withExc({ ...unlockExceptions, '5008': { unlockVia: 'achievement', note: 'x', unlockPaid: true, bypassPrereq: true } }))
      .toEqual([]);

    // (f) 欄位名打錯 → (e) 那條完全看不到它（它只認得正確的鍵），而 build-data 讀的是正確的
    //     鍵名，於是旗標安靜地變成 undefined。實測 `bypassPrereqs` 多一個 s：validate 回
    //     「✅ 驗證通過」，`5006.bypassPrereq === undefined`，5007／5002 悄悄回到每一條經過它的
    //     前置鏈上、成本跟著變。這是 (e) 的鏡像——(e) 擋「寫了 false 卻生效」，(f) 擋「寫了
    //     true 卻沒生效」，兩種在畫面上都不報錯。
    expect(withExc({ ...unlockExceptions, '5006': { unlockVia: 'achievement', note: 'x', bypassPrereqs: true } })
      .some(e => /未知欄位 "bypassPrereqs"/.test(e))).toBe(true);

    expect(withExc(null)).toEqual([]);
    expect(validate(svg, opts).errors.filter(e => /規則 18/.test(e))).toEqual([]);
  });

  it('規則 18：note 寫成非字串會被擋（面板的 escapeHtml 會對它丟例外）；沒提供時警告', () => {
    const run = (e: unknown) => validate(svg, { ...opts, unlockExceptions: e as typeof unlockExceptions });
    // `.length` 對陣列照樣有值，只驗長度的話 ["x"] 會過。
    for (const note of [123, ['x'], {}]) {
      expect(run({ ...unlockExceptions, '5006': { unlockVia: 'achievement', note } })
        .errors.some(e => /規則 18: 節點 5006 的 note .* 必須是字串/.test(e))).toBe(true);
    }
    expect(run(null).warnings.some(w => /規則 18: 沒有提供 data\/unlock-exceptions\.json/.test(w))).toBe(true);
  });

  it('規則 26：前置等級條件的形狀、id、祖先關係與 rank 範圍寫壞都會被擋', () => {
    const withRanks = (v: unknown) =>
      validate(svg, { ...opts, prereqRanks: v }).errors.filter(x => /規則 26/.test(x));
    /** 真實資料的深拷貝，給「只改一個地方」的破壞測試用（同 tiers()）。 */
    const ranks = () => structuredClone(prereqRanks) as { ranks: Record<string, Record<string, number>> };

    // (a) 最外層不是物件 → build-data 讀它時只有一個 `as`，陣列會讓 `.ranks` 變 undefined，
    //     所有條件安靜消失。
    expect(withRanks([]).some(e => /最外層必須是物件/.test(e))).toBe(true);

    // (b) ranks 不是物件 → 同上，而且錯得更不明顯（檔案看起來還是那個形狀）。
    expect(withRanks({ note: 'x', source: 'y', ranks: '1501' })
      .some(e => /ranks 必須是以節點 id 為鍵的物件/.test(e))).toBe(true);

    // (c) 最外層欄位名打錯 → 那份條件整個讀不到，而檔案本身合法（同規則 18 的未知欄位那條）。
    expect(withRanks({ ...ranks(), rank: {} })
      .some(e => /未知的最外層欄位 "rank"/.test(e))).toBe(true);

    // (d) 外層 id 打錯 → 那個條件從此掛在一顆不存在的節點上，1501 安靜地變回「只要兩條入邊」。
    expect(withRanks({ ...ranks(), ranks: { '15O1': { '1201': 50 } } })
      .some(e => /ranks 的 15O1 不是（或已不是）節點 id/.test(e))).toBe(true);

    // (e) 內層 id 打錯 → 那個條件永遠不成立，/sim 裡 1501 從此點不開，
    //     畫面上跟「前置還沒解完」長得一模一樣。
    expect(withRanks({ ...ranks(), ranks: { '1501': { '12O1': 50 } } })
      .some(e => /指向不存在的前置節點 "12O1"/.test(e))).toBe(true);

    // (f) 內層 id 不是外層節點的祖先 → 玩家被要求去練一顆跟這條鏈無關的節點，
    //     而「一鍵點亮」會把它拉進計畫裡，成本憑空多一段。
    expect(withRanks({ ...ranks(), ranks: { '1501': { '2001': 5 } } })
      .some(e => /要求的 2001 不是它的祖先/.test(e))).toBe(true);

    // (g) 列自己 → 那是一個永遠自我指涉的條件，祖先檢查看不到它（祖先集合含自己）。
    expect(withRanks({ ...ranks(), ranks: { '1501': { '1501': 2 } } })
      .some(e => /把自己列成前置/.test(e))).toBe(true);

    // (h) rank 是 1 或不是整數 → rank 1 就是「解鎖」，骰子樹的邊已經表達過了。
    expect(withRanks({ ...ranks(), ranks: { '1501': { '1201': 1 } } })
      .some(e => /等級 1 不合法/.test(e))).toBe(true);
    expect(withRanks({ ...ranks(), ranks: { '1501': { '1201': '50' } } })
      .some(e => /等級 "50" 不合法/.test(e))).toBe(true);

    // (i) rank 超過該前置節點的等級上限 → 條件永遠達不到，1501 從此點不開。
    expect(withRanks({ ...ranks(), ranks: { '1501': { '1201': 51 } } })
      .some(e => /達到 Lv\.51，但 1201 的等級上限是 50/.test(e))).toBe(true);

    // 沒有這份資料時只警告（同 unlock-exceptions 那一族「傳 null ＝沒有這份資料」的路）。
    expect(withRanks(null)).toEqual([]);
    expect(validate(svg, { ...opts, prereqRanks: null }).warnings.some(w => /規則 26/.test(w))).toBe(true);
    expect(validate(svg, opts).errors.filter(e => /規則 26/.test(e))).toEqual([]);
  });

  it('規則 28：局外加成語意表的形狀、雙向覆蓋、數字與描述、列名與詞彙寫壞都會被擋', () => {
    const with28 = (v: unknown) =>
      validate(svg, { ...opts, offgameEffects: v }).errors.filter(x => /規則 28/.test(x));
    /** 真實資料的深拷貝，給「只改一個地方」的破壞測試用（同 tiers()）。 */
    const fx = () => structuredClone(offgameEffects) as {
      note: string; source: string; effects: Record<string, Record<string, unknown>>;
    };
    const hit = (v: unknown, re: RegExp) => expect(with28(v).some(e => re.test(e)), String(re)).toBe(true);

    // 形狀
    hit([], /最外層必須是物件/);
    hit({ ...fx(), effect: {} }, /未知的最外層欄位 "effect"/);
    hit({ ...fx(), effects: [] }, /effects 必須是以節點 id 為鍵的物件/);

    // 雙向：漏一顆（遊戲改版新增節點）＝那顆的加成安靜地永遠不算
    { const f = fx(); delete f.effects['1201']; hit(f, /1201（子彈傷害%增加）是骰子符文，但 data\/offgame-effects\.json 沒有它/); }
    // 孤兒 id、收錯節點種類
    { const f = fx(); f.effects['12O1'] = f.effects['1201']!; hit(f, /12O1 不是（或已不是）節點 id/); }
    { const f = fx(); f.effects['1001'] = f.effects['1201']!; hit(f, /1001 是骰子，這份表只收骰子符文與玩家被動/); }

    // 詞彙與 scope
    { const f = fx(); f.effects['1201']!['target'] = 'bulletPercent'; hit(f, /target "bulletPercent" 不在詞彙內/); }
    { const f = fx(); f.effects['1201']!['scope'] = 'dice:1201'; hit(f, /scope "dice:1201" 不合法/); }
    { const f = fx(); f.effects['1102']!['scope'] = 'faction:fire'; hit(f, /scope "faction:fire" 不合法/); }
    { const f = fx(); f.effects['1201']!['scope'] = 'all'; hit(f, /1201 是骰子符文，scope 必須是 dice:<骰子節點 id>/); }
    // 改列的 target 帶 label，而 label 只對得到一顆骰子的列：scope 是 all／faction 時 label 等於沒驗
    {
      const f = fx();
      f.effects['1103'] = { ...f.effects['1103']!, target: 'statAdd', scope: 'faction:nature', label: '不存在的列' };
      hit(f, /1103 是 statAdd，scope 必須是 dice:<骰子節點 id>（label 要對得到那顆骰子的列）/);
    }
    // 規則 1 的地盤：nodes.json 的 1001 多一個未知欄位 → 1001 退出 withText，scope "dice:1001" 的
    // 1201／1301／1401 查不到骰子。那是規則 1 要說的事（它自己會報），規則 28 不跟著噴三條假錯誤。
    {
      const nt = structuredClone(nodeText);
      nt['1001']!['bogus'] = 1;
      expect(validate(svg, { ...opts, nodeText: nt }).errors.filter(x => /規則 28/.test(x))).toEqual([]);
    }

    // 數字
    { const f = fx(); f.effects['1201']!['maxLevel'] = 20; hit(f, /maxLevel 20 與 nodes\.json 的 50 不一致/); }
    { const f = fx(); f.effects['1201']!['value'] = 21; hit(f, /value／rankAdd 是 21／4，描述寫的是 20\(\+4\)/); }
    { const f = fx(); f.effects['1202']!['rankAdd2'] = 0.3; hit(f, /value2／rankAdd2 是 5／0\.3，描述寫的是 5\(\+0\.2\)/); }
    { const f = fx(); delete f.effects['1202']!['rankAdd2']; hit(f, /value2 與 rankAdd2 要嘛都有、要嘛都沒有/); }
    { const f = fx(); f.effects['1201']!['value'] = '20'; hit(f, /1201 的 value 必須是有限數/); }

    // 列名、列專屬欄位
    { const f = fx(); f.effects['1206']!['label'] = '攻速增益'; hit(f, /label「攻速增益」不是骰子 1006 在 dice-stats\.json 的列/); }
    { const f = fx(); delete f.effects['1206']!['label']; hit(f, /1206 是 statAdd，必須有 label/); }
    { const f = fx(); delete f.effects['1208']!['setBase']; hit(f, /1208 是 statSet，必須有 setBase/); }
    { const f = fx(); f.effects['1201']!['label'] = '攻擊力'; hit(f, /1201 的 label 只給 statAdd／statSet／statMul 用/); }
    { const f = fx(); f.effects['2202']!['sign'] = 1; hit(f, /2202 的 sign 只能是 -1/); }

    // reason／template
    { const f = fx(); delete f.effects['1207']!['reason']; hit(f, /1207 是 conditional，必須寫 reason/); }
    { const f = fx(); f.effects['1201']!['reason'] = 'x'; hit(f, /1201 的 reason 只給 none／conditional 用/); }
    { const f = fx(); delete f.effects['1202']!['template']; hit(f, /1202 是等級會成長的 mechanic，必須有 template/); }
    { const f = fx(); f.effects['1202']!['template'] = '{V3} 個'; hit(f, /template 有未知的佔位 \{V3\}/); }
    { const f = fx(); f.effects['2204']!['template'] = '{V2}'; hit(f, /2204 的 template 用了 \{V2\}，但這筆沒有 value2/); }
    { const f = fx(); f.effects['1201']!['template'] = '{V}'; hit(f, /1201 的 template 只給 mechanic 用/); }

    // 未知欄位
    { const f = fx(); f.effects['1201']!['bonus'] = 1; hit(f, /1201 有未知欄位 "bonus"/); }

    // 沒有這份資料時只警告；真實資料零錯誤零警告
    expect(with28(null)).toEqual([]);
    expect(validate(svg, { ...opts, offgameEffects: null }).warnings.some(w => /規則 28/.test(w))).toBe(true);
    expect(validate(svg, opts).errors.filter(e => /規則 28/.test(e))).toEqual([]);
    expect(validate(svg, opts).warnings.filter(w => /規則 28/.test(w))).toEqual([]);
  });

  it('規則 28：符文的 scope 必須是它最近的骰子祖先，指到別顆合法骰子會被擋', () => {
    // 只驗「是骰子」的話兩種錯法都會過；只驗「是祖先」的話第二種（同一條鏈上更上游的骰子）會過。
    const run = (scope: string) => {
      const o = structuredClone(offgameEffects) as { effects: Record<string, Record<string, unknown>> };
      o.effects['1203']!['scope'] = scope;
      return validate(svg, { ...opts, offgameEffects: o }).errors.filter(e => /規則 28/.test(e));
    };
    expect(run('dice:1003')).toEqual([]);   // 真實資料的值
    expect(run('dice:2001').some(e => /1203 的 scope "dice:2001" 不是這顆符文最近的骰子祖先（dice:1003）/.test(e))).toBe(true);
    expect(run('dice:1001').some(e => /1203 的 scope "dice:1001" 不是這顆符文最近的骰子祖先（dice:1003）/.test(e))).toBe(true);
  });

  it('規則 28：玩家被動的 scope 寫成 dice:<id> 會被擋（反方向：單顆骰子的加成只有符文有）', () => {
    const o = structuredClone(offgameEffects) as { effects: Record<string, Record<string, unknown>> };
    const pid = Object.keys(o.effects).find(id => nodeText[id]!['type'] === '玩家被動')!;
    o.effects[pid]!['scope'] = 'dice:3001';
    expect(validate(svg, { ...opts, offgameEffects: o }).errors
      .some(e => new RegExp(`規則 28: .*${pid} 是玩家被動，scope 只能是 all 或 faction`).test(e))).toBe(true);
  });

  it('規則 16：管理 ID 重複／格式錯／漏填，與細分類放錯位置，都會被擋', () => {
    const errs = (over: Record<string, unknown>) => validate(svg, patch(over)).errors;
    // 1101 是玩家被動、gameId S0200 且帶 category「系別屬性」；改它就能同時測到細分類那幾條。
    expect(nodeText['1101']!.category).toBe('系別屬性');

    expect(errs({ '1002': { ...nodeText['1002'], gameId: 'D000' } }).some(e => /規則 16.*重複/.test(e))).toBe(true);
    expect(errs({ '1001': { ...nodeText['1001'], gameId: '火骰子' } }).some(e => /規則 16.*不符合/.test(e))).toBe(true);

    // 漏填在 JSON 裡是「缺少必填欄位」，由規則 1 擋——而不是像以前那樣掉進規則 16 的格式檢查。
    const { gameId: _noGameId, ...withoutGameId } = nodeText['1001']!;
    expect(errs({ '1001': withoutGameId }).some(e => /規則 1.*缺少 gameId/.test(e))).toBe(true);

    const { category: _noCat, ...withoutCat } = nodeText['1101']!;
    expect(errs({ '1101': withoutCat }).some(e => /規則 16.*缺少 category/.test(e))).toBe(true);
    expect(errs({ '1101': { ...nodeText['1101'], category: '隨便寫' } }).some(e => /規則 16.*未知的 category/.test(e))).toBe(true);

    // 細分類只用在玩家被動上：掛到骰子身上要被擋
    expect(errs({ '1001': { ...nodeText['1001'], category: '系別屬性' } }).some(e => /規則 16.*不該有 category/.test(e))).toBe(true);
  });

  it('規則 16：管理 ID 的命名空間綁死節點型別，換成別種型別的合法編號照樣被擋', () => {
    // 這幾個都是「格式看起來很合理、也不撞號」的改法，寬鬆的 /^[DS]\d{3,4}$/ 全部放行——
    // 而 data-game-id 不進 tree.json，這條規則是它唯一的防線。
    const errs = (over: Record<string, unknown>) => validate(svg, patch(over)).errors;
    expect(errs({ '1201': { ...nodeText['1201'], gameId: 'D123' } })
      .some(e => /規則 16.*骰子符文.*D\\d\{4\}/.test(e))).toBe(true);
    expect(errs({ '1101': { ...nodeText['1101'], gameId: 'D0200' } })
      .some(e => /規則 16.*玩家被動.*S\\d\{4\}/.test(e))).toBe(true);
    expect(errs({ '1001': { ...nodeText['1001'], gameId: 'D0009' } })
      .some(e => /規則 16.*骰子.*D\\d\{3\}/.test(e))).toBe(true);
  });

  // 規則 1 在 #21（2026-08-22）之前是「`<title>` 必須與 `data-*` 全等」——`<title>` 存的是
  // name ＋ description 的完整副本，規則 1 的存在理由就是守那份副本。文案搬進 nodes.json
  // 之後副本沒了，規則 1 改成驗「這份唯一的文案結構完不完整」。
  it('規則 1：nodes.json 缺必填欄位、型別錯、選用欄位寫成空字串、多出未知欄位，都會被擋', () => {
    const errs = (over: Record<string, unknown>) => validate(svg, patch(over)).errors;
    const { name: _dropped, ...noName } = nodeText['1001']!;

    expect(errs({ '1001': noName }).some(e => /規則 1.*節點 1001 缺少 name/.test(e))).toBe(true);
    expect(errs({ '1001': { ...nodeText['1001'], name: '' } }).some(e => /規則 1.*name 不是非空字串/.test(e))).toBe(true);
    expect(errs({ '1001': { ...nodeText['1001'], maxLevel: '50' } }).some(e => /規則 1.*maxLevel 不是 ≥1 的整數/.test(e))).toBe(true);
    expect(errs({ '1001': { ...nodeText['1001'], maxLevel: 0 } }).some(e => /規則 1.*maxLevel 不是 ≥1 的整數/.test(e))).toBe(true);
    expect(errs({ '1001': '不是物件' }).some(e => /規則 1.*節點 1001 的內容不是物件/.test(e))).toBe(true);
    expect(errs({ '1001': { ...nodeText['1001'], 顏色: '紅' } }).some(e => /規則 1.*未知欄位.*顏色/.test(e))).toBe(true);

    // 選用欄位寫成 `""` 而不是整個省略：看起來像「有這個欄位、只是還沒填」，但規則 14／16
    // 的語意是「這種節點根本不該有這個欄位」。兩種寫法混用的話，`"awakening": ""` 會安靜地
    // 通過「非骰子不該有覺醒」那條——因為空字串是 falsy。
    expect(errs({ '1201': { ...nodeText['1201'], awakening: '' } })
      .some(e => /規則 1.*awakening 若要有值必須是非空字串/.test(e))).toBe(true);
  });

  // #21 PR2：標籤從正本 SVG 的 `<text>` 搬進 `label` 欄位之後，正本上再也看不到它——
  // review 一份幾何 PR 時，標籤被清空／被貼上整段描述都是看不出來的，只剩規則 1 會說話。
  it('規則 1：label 缺少、為空、超過 20 字都會被擋', () => {
    const errs = (over: Record<string, unknown>) => validate(svg, patch(over)).errors;
    const { label: _dropped, ...noLabel } = nodeText['1001']!;

    expect(errs({ '1001': noLabel }).some(e => /規則 1.*節點 1001 缺少 label/.test(e))).toBe(true);
    expect(errs({ '1001': { ...nodeText['1001'], label: '' } }).some(e => /規則 1.*label 不是非空字串/.test(e))).toBe(true);
    // 上限是 label 自己的（20），不是其他文字欄位共用的 500——把 description 貼進 label
    // 是最可能的手滑，而 21 個字在 500 的上限下完全合法。
    expect(errs({ '1001': { ...nodeText['1001'], label: '火'.repeat(21) } })
      .some(e => /規則 1.*label 長度 21 超過上限 20/.test(e))).toBe(true);
    expect(errs({ '1001': { ...nodeText['1001'], label: '火'.repeat(20) } })
      .some(e => /規則 1.*label/.test(e))).toBe(false);
  });

  // 規則 19 是文案與幾何拆成兩個檔之後，唯一會說「它們已經不同步」的地方。
  it('規則 19：SVG 的 id 集合與 nodes.json 的鍵集合必須雙射，兩邊的殘餘都要逐一列出', () => {
    // ⚠️ 這裡斷言的是「**只有**規則 19 會說話」，不是「規則 19 有說話」。
    // review 回饋（2026-08-22）：幾何規則（5／6／6(d)／10／13／18）原本跟文案規則吃同一份
    // 「兩邊都在才進得來」的過濾集合，於是漏一筆文案（幾何完好無缺）會產生 55 條錯誤——
    // 54 條是規則 5／6／10／18 在說「從根不可達」「邊端點未對齊」，全部指錯檔案，
    // 而唯一說對的規則 19 被埋在裡面。「忘了改另一個檔」正是兩檔正本下最容易犯的錯。
    const { '1001': _dropped, ...withoutOne } = nodeText;
    const missing = validate(svg, { ...opts, nodeText: withoutOne }).errors;
    expect(missing.some(e => /規則 19.*正本 SVG 有幾何.*沒有文案.*1001/.test(e))).toBe(true);
    expect(missing.filter(e => !/^規則 19/.test(e))).toEqual([]);

    expect(validate(svg, patch({ '9999': { ...nodeText['1001'] } })).errors
      .some(e => /規則 19.*找不到對應節點.*9999/.test(e))).toBe(true);

    // 整份檔案型別就錯掉時要有話說，而不是丟一個沒有規則編號的例外
    expect(validate(svg, { ...opts, nodeText: [] }).errors
      .some(e => /規則 1.*最外層必須是以 id 為鍵的物件/.test(e))).toBe(true);

    expect(validate(svg, opts).errors.filter(e => /規則 19/.test(e))).toEqual([]);
  });

  it('規則 7(a)：引用不存在的圖示會被擋', () => {
    const broken = svg.replace(/href="icons\/[0-9a-f]{12}\.png"/, 'href="icons/ffffffffffff.png"');
    expect(validate(broken, opts).errors.some(e => /圖示/.test(e))).toBe(true);
  });

  it('規則 7(b)：圖示內容 sha256 與檔名不符會被擋', () => {
    // 規則 7(b)/(c) 是掃過 iconsDir 內「實際存在的檔案」，跟哪個節點引用它無關，
    // 所以不需要碰 svg 內容，只要暫存目錄裡有一個「檔名跟內容對不上」的檔案即可。
    const tmpIconsDir = tmpDir('rd2-wiki-icons-');
    const realFile = readdirSync(iconsDir).find(f => f.endsWith('.png'))!;
    const realBuf = readFileSync(join(iconsDir, realFile));
    const wrongHash = realFile === '000000000000.png' ? '111111111111' : '000000000000';
    writeFileSync(join(tmpIconsDir, `${wrongHash}.png`), realBuf);
    const result = validate(svg, { ...opts, iconsDir: tmpIconsDir });
    expect(result.errors.some(e => /規則 7\(b\)/.test(e) && /sha256/.test(e))).toBe(true);
  });

  it('規則 7(c)：非 PNG 檔會被擋', () => {
    const tmpIconsDir = tmpDir('rd2-wiki-icons-');
    writeFileSync(join(tmpIconsDir, '222222222222.png'), Buffer.from('this is not a png file at all'));
    const result = validate(svg, { ...opts, iconsDir: tmpIconsDir });
    expect(result.errors.some(e => /規則 7\(c\)/.test(e) && /不是有效的 PNG/.test(e))).toBe(true);
  });

  it('規則 7(c)：PNG 尺寸過小（最長邊 < 96px）會被擋', () => {
    const tmpIconsDir = tmpDir('rd2-wiki-icons-');
    // 手刻一張 10x10 的最小合法 PNG（僅需通過 readPngSize 的簽章 + IHDR 解析，不需要完整像素資料）。
    const tinyPng = makeMinimalPng(10, 10);
    const tinyHash = createHash('sha256').update(tinyPng).digest('hex').slice(0, 12);
    writeFileSync(join(tmpIconsDir, `${tinyHash}.png`), tinyPng);
    const result = validate(svg, { ...opts, iconsDir: tmpIconsDir });
    expect(result.errors.some(e => /規則 7\(c\)/.test(e) && /小於最低要求 96px/.test(e))).toBe(true);
  });

  it('規則 7(d)：未被任何節點引用的圖示只會警告、不會擋 PR', () => {
    const tmpIconsDir = tmpDir('rd2-wiki-icons-');
    for (const f of readdirSync(iconsDir)) {
      writeFileSync(join(tmpIconsDir, f), readFileSync(join(iconsDir, f)));
    }
    const orphanBuf = makeMinimalPng(100, 100);
    const orphanHash = createHash('sha256').update(orphanBuf).digest('hex').slice(0, 12);
    writeFileSync(join(tmpIconsDir, `${orphanHash}.png`), orphanBuf);
    const result = validate(svg, { ...opts, iconsDir: tmpIconsDir });
    expect(result.errors).toEqual([]);
    expect(result.warnings.some(w => /規則 7\(d\)/.test(w) && w.includes(orphanHash))).toBe(true);
  });

  // 規則 21：/board 骰盤編輯器的純骰子圖。跟 data/icons/ 是平行的一條資產路徑，正本管線
  // （規則 7）完全看不到它——底下每一條各是一種「壞掉但看不出來」的寫法，改壞前 CI 全綠。
  describe('規則 21：/board 純骰子圖的對應表', () => {
    /** 把正本那整套純骰子圖複製到一個暫存目錄，讓每條測試各自破壞自己那份。 */
    const copyBoardIcons = () => {
      const dir = tmpDir('rd2-board-icons-');
      for (const f of readdirSync(boardIconsDir)) writeFileSync(join(dir, f), readFileSync(join(boardIconsDir, f)));
      return dir;
    };

    it('沒有提供 data/board-icons.json 時只警告、不擋 PR', () => {
      const result = validate(svg, { ...opts, boardIcons: null });
      expect(result.errors).toEqual([]);
      expect(result.warnings.some(w => /規則 21.*沒有提供 data\/board-icons\.json/.test(w))).toBe(true);
    });

    it('最外層不是物件時會被擋（否則底下每條檢查都拿到空集合、安靜地全過）', () => {
      const result = validate(svg, { ...opts, boardIcons: [] });
      expect(result.errors.some(e => /規則 21.*最外層必須是以節點 id 為鍵的物件/.test(e))).toBe(true);
    });

    it('骰子節點在對應表裡漏了一筆會被擋', () => {
      const { '5006': _dropped, ...missing } = boardIcons;
      const result = validate(svg, { ...opts, boardIcons: missing });
      expect(result.errors.some(e => /規則 21.*骰子 5006.*沒有對應的圖/.test(e))).toBe(true);
    });

    it('對應表指向的圖檔不存在會被擋，且訊息指的是實際讀取的目錄', () => {
      const emptyDir = tmpDir('rd2-board-icons-');
      // 空目錄，對應表卻宣稱每一筆都有圖——每個檔案都「不存在」。
      const result = validate(svg, { ...opts, boardIconsDir: emptyDir });
      const hash = boardIcons['5006']!;
      // ⚠️ 這裡刻意斷言 emptyDir 而不是 `data/board-icons/`：訊息寫死正本路徑的話，等於指著
      // 一個檔案好端端在那裡的路徑說它不存在（2026-08-23 review F8）。
      expect(result.errors).toContain(`規則 21(f): data/board-icons.json 的 5006 指向的圖 ${join(emptyDir, `${hash}.png`)} 不存在`);
      expect(result.errors.every(e => !/規則 21.*不存在.*data\/board-icons\//.test(e))).toBe(true);
    });

    it('圖檔內容 sha256 與檔名不符會被擋（跟規則 7(b) 同一個判準）', () => {
      const copyDir = copyBoardIcons();
      // 隨便挑一筆，把它指向的檔案內容整個換掉（但檔名不變）——內容 sha256 前 12 碼從此對不上檔名。
      const hash = boardIcons['5006']!;
      writeFileSync(join(copyDir, `${hash}.png`), makeMinimalPng(120, 140));
      const result = validate(svg, { ...opts, boardIconsDir: copyDir });
      expect(result.errors.some(e => new RegExp(`規則 21\\(b\\).*${join(copyDir, `${hash}.png`)}.*sha256`).test(e))).toBe(true);
    });

    it('放進來的不是有效 PNG 會被擋（否則要等 npm run build 由 sharp 噴出不含節點 id 的錯）', () => {
      const copyDir = copyBoardIcons();
      const buf = Buffer.from('totally not a png');
      const hash = createHash('sha256').update(buf).digest('hex').slice(0, 12);
      // 用內容自己的雜湊命名，(b) 無話可說——沒有 (c) 的話這裡是零錯誤。
      writeFileSync(join(copyDir, `${hash}.png`), buf);
      const result = validate(svg, { ...opts, boardIcons: { ...boardIcons, '5006': hash }, boardIconsDir: copyDir });
      expect(result.errors.some(e => /規則 21\(c\).*不是有效的 PNG/.test(e))).toBe(true);
    });

    it('解析度過低的 PNG 會被擋（/board 上就是一格糊掉的骰子）', () => {
      const copyDir = copyBoardIcons();
      const buf = makeMinimalPng(8, 8);
      const hash = createHash('sha256').update(buf).digest('hex').slice(0, 12);
      writeFileSync(join(copyDir, `${hash}.png`), buf);
      const result = validate(svg, { ...opts, boardIcons: { ...boardIcons, '5006': hash }, boardIconsDir: copyDir });
      expect(result.errors.some(e => /規則 21\(c\).*最長邊 8px，小於最低要求 96px/.test(e))).toBe(true);
    });

    it('沒有被任何節點引用的孤兒檔只會警告、不會擋 PR（跟規則 7(d) 同一個嚴重度）', () => {
      const copyDir = copyBoardIcons();
      const orphanBuf = makeMinimalPng(150, 175);
      const orphanHash = createHash('sha256').update(orphanBuf).digest('hex').slice(0, 12);
      writeFileSync(join(copyDir, `${orphanHash}.png`), orphanBuf);
      const result = validate(svg, { ...opts, boardIconsDir: copyDir });
      // 孤兒檔只是「repo 裡多一個沒人引用的 PNG」，擋下來會連「換圖忘了刪舊檔」這種無害的
      // PR 一起擋掉——兩條規則對同一類問題不該有兩種嚴重度。
      expect(result.errors).toEqual([]);
      expect(result.warnings.some(w => /規則 21\(d\)/.test(w) && w.includes(orphanHash))).toBe(true);
    });

    it('非小寫 .png 的檔案至少會被警告，不會安靜地隱形', () => {
      const copyDir = copyBoardIcons();
      // `.PNG` 是最惡劣的一種：把一個雜湊對不上的檔案改成大寫副檔名，就繞過了 (b) 的比對，
      // 而站台端只認小寫 `.png`，那個檔案是死的。
      writeFileSync(join(copyDir, 'FFFFFFFFFFFF.PNG'), makeMinimalPng(150, 175));
      writeFileSync(join(copyDir, '.DS_Store'), Buffer.from('junk'));
      const result = validate(svg, { ...opts, boardIconsDir: copyDir });
      expect(result.errors).toEqual([]);
      expect(result.warnings.some(w => /規則 21.*不是小寫 \.png 檔/.test(w) && w.includes('FFFFFFFFFFFF.PNG'))).toBe(true);
      expect(result.warnings.some(w => /規則 21.*不是小寫 \.png 檔/.test(w) && w.includes('.DS_Store'))).toBe(true);
    });

    it('對應表的值不是 12 碼小寫 hex 會被擋（路徑穿越／寫成物件）', () => {
      // `../../data/nodes` 在補這條之前會讓閘門真的去讀 data/board-icons/../../data/nodes.png。
      const traversal = validate(svg, { ...opts, boardIcons: { ...boardIcons, '5006': '../../data/nodes' } });
      expect(traversal.errors.some(e => /規則 21\(e\).*5006.*不是 12 碼小寫 hex/.test(e))).toBe(true);
      // 寫成物件時，值會被 join() 成 `[object Object].png`。
      const notString = validate(svg, { ...opts, boardIcons: { ...boardIcons, '5006': { hash: 'x' } } });
      expect(notString.errors.some(e => /規則 21\(e\).*5006.*不是 12 碼小寫 hex/.test(e))).toBe(true);
      expect(notString.errors.every(e => !e.includes('[object Object]'))).toBe(true);
    });

    it('兩筆指向同一張圖會被擋（複製上一筆、忘了換成新加的圖）', () => {
      const result = validate(svg, { ...opts, boardIcons: { ...boardIcons, '5006': boardIcons['5005']! } });
      // 這種寫法在補這條之前是**零錯誤**：每顆骰子都有對應、檔案存在、目錄裡也沒有多出來的
      // 孤兒檔（新圖從頭到尾沒被加進去過），而 /board 上是兩顆長得一模一樣的骰子。
      expect(result.errors.some(e => /規則 21\(g\).*5005、5006.*同一張純骰子圖/.test(e))).toBe(true);
    });

    it('圖示目錄整個不見時報一條錯誤，不是拋例外把其餘規則一起帶走', () => {
      const gone = join(tmpDir('rd2-board-icons-'), 'does-not-exist');
      // 舊版是 readdirSync 直接拋 ENOENT：CLI 印的是 stack trace 而不是「❌ N 個問題」，
      // 而且 (f) 剛產出的 41 條「指向的圖不存在」全部隨例外消失。
      const result = validate(svg, { ...opts, boardIconsDir: gone });
      expect(result.errors.some(e => /規則 21.*讀不到圖示目錄/.test(e) && e.includes(gone))).toBe(true);
      expect(result.errors.filter(e => /規則 21\(f\)/.test(e)).length).toBe(Object.keys(boardIcons).length);
    });

    it('規則 7 的圖示目錄不見時同樣是錯誤而不是例外（共用同一支掃描）', () => {
      const gone = join(tmpDir('rd2-wiki-icons-'), 'does-not-exist');
      const result = validate(svg, { ...opts, iconsDir: gone });
      expect(result.errors.some(e => /規則 7.*讀不到圖示目錄/.test(e) && e.includes(gone))).toBe(true);
    });

    // 反方向的孤兒：(a) 從骰子問「有沒有一筆」、(d) 從目錄問「有沒有被引用」，兩條都看不到
    // 「對應表裡留著一筆早就不該在的 entry」。只要它指向一張仍被別人引用的既有圖，(b) 與 (d)
    // 也都不會說話——2026-08-23 review F21-1 實測這兩種寫法在補 (h) 之前都是零錯誤。
    it('對應表裡指向不存在的節點、或指向非骰子節點的孤兒 entry 會被擋', () => {
      // 借用 5006 的雜湊：檔案存在、檔名與內容相符、也沒有變成孤兒檔，(b)(d) 全部無話可說。
      // （(g) 會另外報一條「兩筆指向同一張圖」，這裡只斷言 (h) 有說話。）
      const shared = boardIcons['5006']!;

      // 節點根本不存在（最可能的情境：某顆骰子從正本移除，忘了刪對應表這一筆）。
      const ghost = validate(svg, { ...opts, boardIcons: { ...boardIcons, '9999': shared } });
      expect(ghost.errors.some(e => /規則 21\(h\).*9999.*孤兒/.test(e))).toBe(true);

      // 節點存在但不是骰子（1101 是符文）——/board 只擺骰子，這一筆同樣不該在。
      const rune = validate(svg, { ...opts, boardIcons: { ...boardIcons, '1101': shared } });
      expect(rune.errors.some(e => /規則 21\(h\).*1101.*孤兒/.test(e))).toBe(true);
    });

    it('現有資料本身沒有任何規則 21 的問題（錯誤與警告都是零）', () => {
      const result = validate(svg, opts);
      expect(result.errors.filter(e => /規則 21/.test(e))).toEqual([]);
      expect(result.warnings.filter(w => /規則 21/.test(w))).toEqual([]);
    });
  });

  // 規則 30：/dice 圖鑑的 3D 立體骰子圖。它跟規則 21 共用 checkDiceIconMap()，所以這裡
  // **不重抄規則 21 那十幾條**（抄了就是兩份會各自漂移的複本，正是 checkHashNamedIconDir()
  // 的註解在講的事）。這一組只驗兩件規則 21 的測試證明不了的事：
  // (1) 第二條路徑真的接上了——少接就每一條子規則都是 no-op，而畫面上看不出來；
  // (2) 它讀的是自己那份對應表與目錄，不是 board-icons 的。
  describe('規則 30：/dice 3D 骰子圖的對應表', () => {
    it('沒有提供 data/dice3-icons.json 時只警告、不擋 PR', () => {
      const result = validate(svg, { ...opts, dice3Icons: null });
      expect(result.errors).toEqual([]);
      expect(result.warnings.some(w => /規則 30.*沒有提供 data\/dice3-icons\.json/.test(w))).toBe(true);
    });

    it('骰子節點在對應表裡漏了一筆會被擋', () => {
      const { '5006': _dropped, ...missing } = dice3Icons;
      const result = validate(svg, { ...opts, dice3Icons: missing });
      expect(result.errors.some(e => /規則 30.*骰子 5006.*沒有對應的圖/.test(e))).toBe(true);
    });

    it('對應表指向的圖檔不存在會被擋，且訊息指的是實際讀取的目錄', () => {
      const emptyDir = tmpDir('rd2-dice3-icons-');
      const result = validate(svg, { ...opts, dice3IconsDir: emptyDir });
      const hash = dice3Icons['5006']!;
      expect(result.errors).toContain(`規則 30(f): data/dice3-icons.json 的 5006 指向的圖 ${join(emptyDir, `${hash}.png`)} 不存在`);
    });

    it('兩筆指向同一張圖會被擋（複製上一筆、忘了換成新加的圖）', () => {
      const result = validate(svg, { ...opts, dice3Icons: { ...dice3Icons, '5006': dice3Icons['5005']! } });
      expect(result.errors.some(e => /規則 30\(g\).*5005、5006.*同一張3D 骰子圖/.test(e))).toBe(true);
    });

    it('對應表裡指向非骰子節點的孤兒 entry 會被擋', () => {
      const rune = validate(svg, { ...opts, dice3Icons: { ...dice3Icons, '1101': dice3Icons['5006']! } });
      expect(rune.errors.some(e => /規則 30\(h\).*1101.*孤兒/.test(e))).toBe(true);
    });

    // ⚠️ 這條是「兩條路徑沒有互相串線」的守門：`/dice` 一旦被接回 board-icons 的圖，畫面上
    // 只是「圖鑑的骰子變回扁平卡片」——沒有任何既有規則會說話，兩份檔案各自都完全合法。
    it('兩份對應表指向的是不同的圖（/dice 用 3D、/board 用扁平卡片）', () => {
      expect(Object.keys(dice3Icons).sort()).toEqual(Object.keys(boardIcons).sort());
      const shared = Object.keys(dice3Icons).filter(id => dice3Icons[id] === boardIcons[id]);
      expect(shared).toEqual([]);
    });

    it('現有資料本身沒有任何規則 30 的問題（錯誤與警告都是零）', () => {
      const result = validate(svg, opts);
      expect(result.errors.filter(e => /規則 30/.test(e))).toEqual([]);
      expect(result.warnings.filter(w => /規則 30/.test(w))).toEqual([]);
    });
  });
});

/** 產生一張只有簽章 + IHDR chunk 的最小合法 PNG，足以通過 `readPngSize` 的結構性檢查。 */
function makeMinimalPng(width: number, height: number): Buffer {
  const signature = Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  const ihdrData = Buffer.alloc(13);
  ihdrData.writeUInt32BE(width, 0);
  ihdrData.writeUInt32BE(height, 4);
  ihdrData.writeUInt8(8, 8); // bit depth
  ihdrData.writeUInt8(6, 9); // color type: RGBA
  ihdrData.writeUInt8(0, 10); // compression
  ihdrData.writeUInt8(0, 11); // filter
  ihdrData.writeUInt8(0, 12); // interlace
  const length = Buffer.alloc(4);
  length.writeUInt32BE(13, 0);
  const type = Buffer.from('IHDR', 'ascii');
  const crc = Buffer.alloc(4); // readPngSize 不驗證 CRC，填 0 即可
  return Buffer.concat([signature, length, type, ihdrData, crc]);
}

/**
 * 2026-08-19 review 報告 P2 補上的守門規則。
 *
 * 這一組的共通點是：**壞掉的資料在畫面上看不出來**。邊藏在 `<defs>` 裡、節點疊在一起、
 * wip 節點偷偷接線——打開 SVG 看到的畫面跟改動前一模一樣，而站台算出來的前置鏈與成本變了。
 * 每一條都配一個「照舊會過、現在會擋」的反例。
 */
describe('validate：邊與座標的守門（P2）', () => {
  it('規則 6(d)：wip 節點不准接線——而且在它之前，這件事沒有任何規則擋得住', () => {
    // 這是報告裡「幽靈根」那條攻擊的核心：data-wip="1" 讓節點豁免「非預期的根」與
    // 「從根不可達」兩項檢查，而那是圖結構唯一的守門員。豁免＋能接線＝可以把任意節點
    // 切下來再接到別的分支，成本跟著變，validate 全綠、節點數與邊數都不變。
    const broken = svg.replace('data-id="1002"', 'data-id="1002" data-wip="1"');
    expect(broken).not.toBe(svg);

    const { errors } = validate(broken, opts);
    expect(errors.some(e => /規則 6\(d\).*1002/.test(e))).toBe(true);
    // 這一行才是重點：整份規則裡只有 6(d) 攔得到它。拿掉 6(d) 這個測試就會變成「零錯誤」。
    expect(errors.every(e => /規則 6\(d\)/.test(e))).toBe(true);
  });

  it('規則 6(c)：真正沒接線的 wip 節點仍然只警告、不擋 PR', () => {
    // 6(d) 不能連「wip 的本意」一起擋掉：新增一顆完全沒接線的 wip 節點（＝先佔位、之後再接線
    // 這個功能本身），應該只有警告。這條是 6(d) 的正對照——沒有它，把 6(d) 寫成
    // 「只要有 wip 就報錯」也會全綠，而那等於把這個功能整個廢掉。
    const template = svg.split('\n').find(l => l.startsWith('<g class="node"'))!;
    const copiedId = /data-id="(\d+)"/.exec(template)![1]!;
    const placeholder = template
      .replace(/data-id="\d+"/, 'data-id="1099" data-wip="1"')
      .replace(/transform="translate\([-\d.]+,[-\d.]+\)"/, 'transform="translate(50.00,50.00)"');
    const withPlaceholder = svg.replace('</svg>', `${placeholder}\n</svg>`);
    expect(withPlaceholder).not.toBe(svg);

    // 幾何照抄範本，文案補一筆到 nodes.json——管理 ID 要換一個，規則 16 要求全檔唯一。
    // 範本（1001）是骰子，複製出來的 1099 一樣是骰子，規則 21(a) 會要求它也有純骰子圖。
    // ⚠️ **不能借用範本自己的那張圖**：規則 21(g) 擋「兩筆指向同一張圖」（那是「複製上一筆、
    // 忘了換成新加的圖」唯一會說話的地方）。這裡不是在測規則 21，所以把整套圖複製到暫存
    // 目錄、另外放一張只給 1099 用的，讓這條測試回到只驗 6(c) 這一件事。
    const boardDir = tmpDir('rd2-board-icons-');
    for (const f of readdirSync(boardIconsDir)) writeFileSync(join(boardDir, f), readFileSync(join(boardIconsDir, f)));
    const extraBuf = makeMinimalPng(150, 175);
    const extraHash = createHash('sha256').update(extraBuf).digest('hex').slice(0, 12);
    writeFileSync(join(boardDir, `${extraHash}.png`), extraBuf);
    // 規則 30(a) 是規則 21(a) 的同一支實作（checkDiceIconMap），對 wip 骰子同樣不放水，
    // 所以 /dice 的 3D 骰子圖也要照同一個方式另外補一張。
    const dice3Dir = tmpDir('rd2-dice3-icons-');
    for (const f of readdirSync(dice3IconsDir)) writeFileSync(join(dice3Dir, f), readFileSync(join(dice3IconsDir, f)));
    const extra3Buf = makeMinimalPng(385, 400);
    const extra3Hash = createHash('sha256').update(extra3Buf).digest('hex').slice(0, 12);
    writeFileSync(join(dice3Dir, `${extra3Hash}.png`), extra3Buf);
    const { errors, warnings } = validate(withPlaceholder, {
      ...patch({ '1099': { ...nodeText[copiedId], gameId: 'D999' } }),
      boardIcons: { ...boardIcons, '1099': extraHash },
      boardIconsDir: boardDir,
      dice3Icons: { ...dice3Icons, '1099': extra3Hash },
      dice3IconsDir: dice3Dir,
      // 規則 23(a) 對 wip 節點不放水，判準跟規則 21(a) 一致：`data-wip` 豁免的是「接不接得到
      // 根」（規則 6），不是「這顆骰子有沒有官方數值」。所以這裡也要補一筆，才回得到只驗 6(c)。
      diceStats: { ...(diceStats as Record<string, unknown>), D999: { name: nodeText[copiedId]!['name'], stats: [{ label: '攻擊力', key: 'attack', base: '1' }] } },
    });
    expect(errors).toEqual([]);
    expect(warnings.some(w => /規則 6\(c\).*1099/.test(w))).toBe(true);
  });

  it('規則 0：邊藏在 <defs> 裡會被擋（瀏覽器不畫，資料端照算）', () => {
    const line = svg.split('\n').find(l => l.startsWith('<path class="edge"'))!;
    const broken = svg.replace(line, `<defs>${line}</defs>`);
    expect(broken).not.toBe(svg);
    expect(validate(broken, opts).errors.some(e => /直屬子元素/.test(e))).toBe(true);
  });

  it('規則 0：邊帶 display="none" 會被擋', () => {
    const broken = svg.replace('<path class="edge"', '<path class="edge" display="none"');
    expect(broken).not.toBe(svg);
    expect(validate(broken, opts).errors.some(e => /display/.test(e))).toBe(true);
  });

  it('規則 0：邊的 opacity="0" 會被擋', () => {
    const broken = svg.replace('<path class="edge"', '<path class="edge" opacity="0"');
    expect(validate(broken, opts).errors.some(e => /opacity/.test(e))).toBe(true);
  });

  it('規則 0：marker-end 指向不存在的箭頭會被擋（畫面上沒有方向，資料端仍是有向邊）', () => {
    const broken = svg.replace('marker-end="url(#arrow)"', 'marker-end="url(#nope)"');
    expect(broken).not.toBe(svg);
    expect(validate(broken, opts).errors.some(e => /marker-end/.test(e))).toBe(true);
  });

  it('規則 0：邊不可帶 marker-start（畫面上像雙向，資料端只有單向）', () => {
    const broken = svg.replace('<path class="edge"', '<path class="edge" marker-start="url(#arrow)"');
    expect(validate(broken, opts).errors.some(e => /marker-start/.test(e))).toBe(true);
  });

  it('規則 0：座標寫成 1.2.3 會被擋，不再靜靜變成 NaN', () => {
    const t = /transform="translate\([-\d.]+,[-\d.]+\)"/.exec(svg)![0];
    const broken = svg.replace(t, 'transform="translate(1.2.3,700.00)"');
    expect(broken).not.toBe(svg);
    expect(validate(broken, opts).errors.some(e => /translate|normalize/.test(e))).toBe(true);
  });

  it('規則 0：viewBox 少一個數字會被擋，不再產出 NaN 畫布', () => {
    const broken = svg.replace('viewBox="0 0 2000 1700"', 'viewBox="0 0 2000"');
    expect(broken).not.toBe(svg);
    expect(validate(broken, opts).errors.some(e => /viewBox/.test(e))).toBe(true);
  });

  it('規則 13：viewBox 被改成別的尺寸會被擋', () => {
    const broken = svg.replace('viewBox="0 0 2000 1700"', 'viewBox="0 0 2000 1800"');
    expect(broken).not.toBe(svg);
    expect(validate(broken, opts).errors.some(e => /規則 13.*viewBox/.test(e))).toBe(true);
  });

  it('規則 13：節點被挪到畫布之外會被擋', () => {
    const t = /transform="translate\([-\d.]+,[-\d.]+\)"/.exec(svg)![0];
    const broken = svg.replace(t, 'transform="translate(5000.00,5000.00)"');
    expect(validate(broken, opts).errors.some(e => /規則 13.*畫布之外/.test(e))).toBe(true);
  });

  it('規則 13 ＋ 規則 5：兩顆節點疊在一起會被擋（邊會分不清接到誰）', () => {
    // 疊在一起時，邊接到哪一顆只取決於兩顆節點在檔案裡的先後順序——把其中一顆往上挪一行
    // 就能換掉整條前置鏈，而 diff 只有兩行位置對調。
    const transforms = [...svg.matchAll(/transform="translate\(([-\d.]+),([-\d.]+)\)"/g)];
    const [first, second] = [transforms[0]![0], transforms[1]![0]];
    const broken = svg.replace(second, first);
    expect(broken).not.toBe(svg);
    const { errors } = validate(broken, opts);
    expect(errors.some(e => /規則 13.*相距/.test(e))).toBe(true);
    expect(errors.some(e => /規則 5.*同時對上/.test(e))).toBe(true);
  });

  it('規則 1：超長的 name 會被擋', () => {
    expect(validate(svg, patch({ '1001': { ...nodeText['1001'], name: '火'.repeat(600) } }))
      .errors.some(e => /規則 1.*長度.*超過上限/.test(e))).toBe(true);
  });

  // 搬家前等級上限有兩個寫法：123 個骰子符文寫在 `data-cost` 第二行「最高 N 級」、40 個
  // 玩家被動寫在 `<title>` 最後一行「最高等級：N」。兩邊從不重疊，所以舊版那條「兩者不一致
  // 就報錯」的交叉檢查一次都沒觸發過。現在只有 `maxLevel` 一個位置，這條擋的是「等級行
  // 重新混進 cost」——沒有它，第二個位置會慢慢長回來，而 tree.json 一個位元組都不會變。
  it('規則 4：等級行混回 cost 會被擋（等級上限只能寫在 maxLevel 欄位）', () => {
    expect(validate(svg, patch({ '1201': { ...nodeText['1201'], cost: '金幣 2,000\n最高 50 級' } }))
      .errors.some(e => /規則 4.*不可換行.*maxLevel/.test(e))).toBe(true);
  });

  // 規則 22：玩家被動／支援的升級費用表（data/passive-upgrade-cost.json）。
  //
  // 這份資料不進 tree.json——tier 是 `(maxLevel, 解鎖金幣)` 的純函數，那兩個欄位產物裡本來就有。
  // 代價是「表與節點對不上」完全沒有產物層面的痕跡：一顆節點對不到 tier，/sim 只會安靜地
  // 不讓它升級（跟「這顆本來就不能升級」在畫面上一模一樣），一個多餘的 tier 則永遠不會被察覺。
  describe('規則 22：玩家被動升級費用表', () => {
    it('沒有提供時只警告不擋 PR', () => {
      const result = validate(svg, { ...opts, passiveUpgradeCost: null });
      expect(result.errors.every(e => !/規則 22/.test(e))).toBe(true);
      expect(result.warnings.some(w => /規則 22.*沒有提供 data\/passive-upgrade-cost\.json/.test(w))).toBe(true);
    });

    it('真實資料通過', () => {
      expect(validate(svg, opts).errors.filter(e => /規則 22/.test(e))).toEqual([]);
    });

    it('最外層不是物件會被擋', () => {
      expect(validate(svg, withTiers([])).errors.some(e => /規則 22.*最外層/.test(e))).toBe(true);
      expect(validate(svg, withTiers('x')).errors.some(e => /規則 22.*最外層/.test(e))).toBe(true);
    });

    it('tier 的 maxLevel 或 unlockGold 不是正整數會被擋', () => {
      const t = tiers();
      t.tiers['A']!.maxLevel = 0;
      expect(validate(svg, withTiers(t)).errors.some(e => /規則 22.*A.*maxLevel/.test(e))).toBe(true);
      const t2 = tiers();
      (t2.tiers['B'] as { unlockGold: unknown }).unlockGold = '8000';
      expect(validate(svg, withTiers(t2)).errors.some(e => /規則 22.*B.*unlockGold/.test(e))).toBe(true);
    });

    // 少一段 band 的後果是那幾級在累加時被安靜跳過——畫面上「這一級免費」跟「這一級的資料
    // 不見了」長得一模一樣。
    it('band 沒有連續涵蓋 2..maxLevel 會被擋', () => {
      const t = tiers();
      t.tiers['C']!.bands.splice(1, 1);
      expect(validate(svg, withTiers(t)).errors.some(e => /規則 22.*C.*(連續|涵蓋)/.test(e))).toBe(true);
    });

    // tierKeyOf() 是拿 (maxLevel, unlockGold) 去線性搜尋的，兩個 tier 撞號時哪一個贏
    // 完全取決於 JSON 的鍵順序——那是「改一行縮排就換一張費用表」等級的脆弱。
    it('兩個 tier 的 (maxLevel, unlockGold) 撞號會被擋', () => {
      const t = tiers();
      t.tiers['D']!.maxLevel = t.tiers['C']!.maxLevel;
      t.tiers['D']!.unlockGold = t.tiers['C']!.unlockGold;
      expect(validate(svg, withTiers(t)).errors.some(e => /規則 22.*撞號|規則 22.*同一組/.test(e))).toBe(true);
    });

    it('有節點對不到任何 tier 會被擋，並列出節點 id', () => {
      const t = tiers();
      delete t.tiers['A'];
      const errors = validate(svg, withTiers(t)).errors;
      expect(errors.some(e => /規則 22.*對不到/.test(e) && e.includes('1105'))).toBe(true);
    });

    it('有 tier 對不到任何節點會被擋', () => {
      const t = tiers();
      t.tiers['Z'] = { maxLevel: 7, unlockGold: 777, bands: [{ from: 2, to: 7, gold: 1, core: 0 }] };
      expect(validate(svg, withTiers(t)).errors.some(e => /規則 22.*Z.*沒有任何節點/.test(e))).toBe(true);
    });

    it('special 的鍵不是節點 id 會被擋', () => {
      const t = tiers();
      t.special['9999'] = t.special['4303']!;
      delete t.special['4303'];
      expect(validate(svg, withTiers(t)).errors.some(e => /規則 22.*9999/.test(e))).toBe(true);
    });

    it('special 的 maxLevel 與節點對不上會被擋', () => {
      const t = tiers();
      t.special['4303']!.maxLevel = 5;
      expect(validate(svg, withTiers(t)).errors.some(e => /規則 22.*4303.*maxLevel/.test(e))).toBe(true);
    });

    it('special 的 levels 不是 2..maxLevel 連續會被擋', () => {
      const t = tiers();
      t.special['4303']!.levels = [{ level: 2, gold: 1, core: 0 }];
      expect(validate(svg, withTiers(t)).errors.some(e => /規則 22.*4303.*(連續|涵蓋)/.test(e))).toBe(true);
    });

    // ⚠️ `special` 的定義就是「套不進任何 tier 的節點」，所以節點端必須把它們排除掉——
    // 不排除的話，一顆放進 special 的玩家被動不是被判「對不到任何升級類型」（沒有 tier
    // 撞上時），就是被判「一顆節點兩張表」（有 tier 撞上時），兩條路都紅，而那份資料是合法的。
    // 目前唯一的 special 是 4303（骰子符文，被型別過濾掉），所以這件事現在不會爆——
    // 等哪天有一顆被動需要單獨列表才會擋住人。
    it('玩家被動放進 special 之後不再要求它對得到 tier', () => {
      const t = tiers();
      const passive = Object.entries(nodeText).find(([, v]) => (v as { type: string }).type === '玩家被動'
        && (v as { maxLevel: number }).maxLevel > 1)!;
      const max = (passive[1] as { maxLevel: number }).maxLevel;
      // 給一張合法的逐級表（Lv.2..max），並把它從 tier 表裡拿掉，模擬「這顆套不進任何 tier」
      t.special[passive[0]] = {
        maxLevel: max,
        levels: Array.from({ length: max - 1 }, (_, i) => ({ level: i + 2, gold: 100, core: 0 })),
      };
      const errors = validate(svg, withTiers(t)).errors.filter(e => /規則 22/.test(e));
      expect(errors.filter(e => e.includes(passive[0]))).toEqual([]);
    });

    // mythic 是選填的：只有超越骰子符文的 special 表用得到，缺席＝這一級不花超越核心。
    // 但寫了就要能算——`"2000"` 在加總之後是 NaN，而 NaN 會沿著加總一路傳到「總資源」那一行，
    // 畫面上只看得到一個 NaN，看不出是哪一列寫壞的；沒登記的種類則在顯示端印不出名字。
    it('special 的 levels 可以帶 mythic，但寫壞了要擋', () => {
      const good = tiers();
      good.special['4303']!.levels[0]!.mythic = { solar: 2000 };
      expect(validate(svg, withTiers(good)).errors.filter(e => /規則 22/.test(e))).toEqual([]);

      for (const bad of [{ solar: -1 }, { solar: 0 }, { solar: 1.5 }, { solar: '2000' }, { solar: null }, {}, null, 5, { moon: 5 }]) {
        const t = tiers();
        (t.special['4303']!.levels[0] as Record<string, unknown>)['mythic'] = bad;
        expect(validate(svg, withTiers(t)).errors.some(e => /規則 22.*4303.*mythic/.test(e)), JSON.stringify(bad)).toBe(true);
      }
    });

    // 1.1.0 的寫法 `"solar": 200` 留在表裡不會有任何錯誤——那一列的太陽核心只是安靜地從練等
    // 費用裡消失。未知欄位一律擋，舊寫法另外指路。
    it('special 的 levels 有未知欄位（含舊寫法 solar）要擋', () => {
      const t = tiers();
      (t.special['4303']!.levels[0] as Record<string, unknown>)['solar'] = 2000;
      const errs = validate(svg, withTiers(t)).errors.filter(e => /規則 22.*4303/.test(e));
      expect(errs.some(e => /未知欄位 solar.*mythic/.test(e))).toBe(true);
    });

    // 兩張表同時對得到不是錯（`levelTableFor()` 明確讓 special 優先），但很可能其中一張
    // 是舊的——留一條警告，不擋 PR。
    it('special 的節點同時也對得到 tier 時只警告不擋', () => {
      const t = tiers();
      const passive = Object.entries(nodeText).find(([, v]) => (v as { type: string }).type === '玩家被動'
        && (v as { maxLevel: number }).maxLevel > 1)!;
      const max = (passive[1] as { maxLevel: number }).maxLevel;
      t.special[passive[0]] = {
        maxLevel: max,
        levels: Array.from({ length: max - 1 }, (_, i) => ({ level: i + 2, gold: 100, core: 0 })),
      };
      const result = validate(svg, withTiers(t));
      expect(result.errors.filter(e => /規則 22/.test(e) && e.includes(passive[0]))).toEqual([]);
      expect(result.warnings.some(w => /規則 22/.test(w) && w.includes(passive[0]) && /同時/.test(w))).toBe(true);
    });
  });
});

// 規則 23：骰子基本能力值與強化數據（data/dice-stats.json）。
//
// 這份資料跟規則 22 那份一樣不進 tree.json（/dice 是靜態頁，建置期直接讀 data/），所以
// 「表與節點對不上」在產物層面同樣零痕跡：漏一顆骰子的話那張卡片就是少一塊數值區，
// 跟「這顆骰子官方沒給數值」長得一模一樣；多一筆孤兒則永遠不會有人看到。
describe('規則 23：骰子基本能力值', () => {
  /** 真實資料的深拷貝，給「只改一個地方」的破壞測試用。 */
  const stats = () => structuredClone(diceStats) as Record<string, {
    name: string; note?: string;
    stats: { label: string; base: string; dice7?: string; lv15?: string; lv15dice7?: string }[];
  }>;
  const withStats = (over: unknown) => ({ ...opts, diceStats: over });

  it('沒有提供時只警告不擋 PR', () => {
    const result = validate(svg, { ...opts, diceStats: null });
    expect(result.errors.every(e => !/規則 23/.test(e))).toBe(true);
    expect(result.warnings.some(w => /規則 23.*沒有提供 data\/dice-stats\.json/.test(w))).toBe(true);
  });

  it('真實資料通過', () => {
    expect(validate(svg, opts).errors.filter(e => /規則 23/.test(e))).toEqual([]);
  });

  describe('(k) key', () => {
    type S = { label: string; key?: string };
    const err23k = (t: unknown) => validate(svg, withStats(t)).errors.filter(e => /規則 23\(k\)/.test(e));
    it('缺 key、不是 ASCII 識別字都會被擋', () => {
      const t = stats();
      delete (t['D000']!.stats[0] as S).key;
      (t['D000']!.stats[1] as S).key = '攻擊速度';
      const errors = err23k(t);
      expect(errors.filter(e => e.includes('D000')).length).toBe(2);
    });
    it('同一顆骰子兩項同 key 會被擋', () => {
      const t = stats();
      (t['D000']!.stats[1] as S).key = (t['D000']!.stats[0] as S).key;
      expect(err23k(t).some(e => e.includes('D000') && e.includes('兩項數值的 key'))).toBe(true);
    });
    it('同一個 key 在兩顆骰子對到不同名稱會被擋（譯文一鍵一譯）', () => {
      const t = stats();
      t['D000']!.stats[0]!.label = '攻擊力改';
      expect(err23k(t).some(e => e.includes('"attack"') && e.includes('攻擊力改'))).toBe(true);
    });
  });

  it('最外層不是物件會被擋', () => {
    expect(validate(svg, withStats([])).errors.some(e => /規則 23.*最外層/.test(e))).toBe(true);
    expect(validate(svg, withStats('x')).errors.some(e => /規則 23.*最外層/.test(e))).toBe(true);
  });

  // (a) 正方向：新增一顆骰子卻忘了補數值，那張卡片會安靜地少一塊。
  it('骰子節點在表裡沒有對應會被擋，訊息指得出是哪一顆', () => {
    const t = stats();
    delete t['D000'];
    const errors = validate(svg, withStats(t)).errors.filter(e => /規則 23/.test(e));
    expect(errors.some(e => /規則 23\(a\)/.test(e) && e.includes('D000') && e.includes('1001'))).toBe(true);
  });

  // (b) 反方向：骰子從正本移除、dice-stats.json 忘了刪那筆。規則 19 抓得到 SVG↔nodes 的
  // 殘餘，這份表以 gameId 為鍵，得自己抓自己的。
  it('表裡對不到骰子節點的 entry 是孤兒，會被擋', () => {
    const t = stats();
    t['D999'] = { name: '幽靈骰子', stats: [{ label: '攻擊力', base: '1' }] };
    expect(validate(svg, withStats(t)).errors.some(e => /規則 23\(b\)/.test(e) && e.includes('D999'))).toBe(true);
  });

  // (c) gameId 對得上但名字不一樣＝有人改了節點名卻沒同步這份表，或這一列根本抄錯行。
  it('name 與節點名稱不符會被擋', () => {
    const t = stats();
    t['D000']!.name = '水骰子';
    expect(validate(svg, withStats(t)).errors.some(e => /規則 23\(c\)/.test(e) && e.includes('D000'))).toBe(true);
  });

  it('stats 不是非空陣列會被擋', () => {
    const t = stats();
    t['D001']!.stats = [];
    expect(validate(svg, withStats(t)).errors.some(e => /規則 23\(d\).*stats/.test(e))).toBe(true);
  });

  // note 是選用欄位。空字串是 falsy，會安靜地通過「有沒有備註」那種判斷——同 nodes.json
  // 選用欄位的規矩：不用時整個省略，不可寫 ""。
  it('note 寫成空字串會被擋', () => {
    const t = stats();
    t['D000']!.note = '';
    expect(validate(svg, withStats(t)).errors.some(e => /規則 23\(d\).*note/.test(e))).toBe(true);
  });

  it('stat 的 label 或 base 不是非空字串會被擋', () => {
    const t = stats();
    t['D000']!.stats[0]!.base = '';
    expect(validate(svg, withStats(t)).errors.some(e => /規則 23\(e\)/.test(e) && e.includes('D000'))).toBe(true);
  });

  // (f) 同一顆骰子兩個同名項目：畫面上是兩顆一模一樣的 pill，而 statValue() 查到哪一個
  // 取決於陣列順序。
  it('同一顆骰子的 label 撞號會被擋', () => {
    const t = stats();
    t['D000']!.stats[1]!.label = t['D000']!.stats[0]!.label;
    expect(validate(svg, withStats(t)).errors.some(e => /規則 23\(f\)/.test(e) && e.includes('D000'))).toBe(true);
  });

  // (g) 這條是這份資料最容易壞、又最沒有症狀的一種：statValue() 對缺少的檔位刻意退回基礎值
  // （固定項目必須這樣才不會在畫面上留下空白的 pill），所以「四檔漏了一檔」在畫面上看起來
  // 就只是「這一檔剛好沒變」。渲染端必須寬容，閘門就不能寬容。
  it('四檔值只有部分存在會被擋', () => {
    const t = stats();
    delete t['D000']!.stats[0]!.lv15;
    expect(validate(svg, withStats(t)).errors.some(e => /規則 23\(g\)/.test(e) && e.includes('D000'))).toBe(true);
  });

  // (e) diceGrowth／spGrowth 以前完全沒驗。growthNote() 用的是 `??`，所以空字串**不會**被
  // 換成「—」——貢獻者寫 `"diceGrowth": ""` 的結果是 pill 的 title 變成「骰點：／強化：無變化」，
  // 而 CI 全綠。同 (d) 對 note 的判準：選用欄位不用時整個省略，不可寫 ""。
  it('diceGrowth／spGrowth 寫成空字串或非字串會被擋', () => {
    const t = stats();
    (t['D000']!.stats[0] as Record<string, unknown>)['diceGrowth'] = '';
    expect(validate(svg, withStats(t)).errors.some(e => /規則 23\(e\).*diceGrowth/.test(e))).toBe(true);
    const t2 = stats();
    (t2['D000']!.stats[0] as Record<string, unknown>)['spGrowth'] = 3;
    expect(validate(svg, withStats(t2)).errors.some(e => /規則 23\(e\).*spGrowth/.test(e))).toBe(true);
  });

  // (j) /dice 直接印 spGrowth、/board 用四檔反推的每級強化——文字沒跟著四檔改，兩頁就各說各話。
  it('spGrowth 的每級數值跟四檔對不上會被擋', () => {
    const t = stats();
    (t['D000']!.stats[0] as Record<string, unknown>)['spGrowth'] = '每強化1級：+999';
    expect(validate(svg, withStats(t)).errors.some(e => /規則 23\(j\)/.test(e) && e.includes('D000'))).toBe(true);
    // 四檔明明會隨強化變，卻寫「無變化」
    const t2 = stats();
    (t2['D000']!.stats[0] as Record<string, unknown>)['spGrowth'] = '無變化';
    expect(validate(svg, withStats(t2)).errors.some(e => /規則 23\(j\)/.test(e) && e.includes('D000'))).toBe(true);
    // 固定項目（沒有四檔）寫「每強化1級」：pill 不會變，那一行卻說會長
    const t3 = stats();
    const fixed = t3['D000']!.stats.find(s => s.dice7 === undefined)!;
    (fixed as Record<string, unknown>)['spGrowth'] = '每強化1級：+1';
    expect(validate(svg, withStats(t3)).errors.some(e => /規則 23\(j\)/.test(e) && e.includes('D000'))).toBe(true);
    // 攻擊間隔的單位是 s，數值 -0.025 要對得上 (0.1 − 0.45) ÷ 14
    const t4 = stats();
    (t4['D001']!.stats.find(s => s.label === '攻擊速度') as Record<string, unknown>)['spGrowth'] = '每強化1級：-0.03s';
    expect(validate(svg, withStats(t4)).errors.some(e => /規則 23\(j\)/.test(e) && e.includes('D001'))).toBe(true);
  });

  // (h) 未知欄位。這條看起來只是潔癖，其實是 (g) 的補完：(g) 抓的是「三個檔位鍵只對了一部分」，
  // 而**三個全部打錯**時 have.length 是 0，(g) 完全沉默，那一項會被 isFixed() 判成固定值
  // ——正是 (g) 的註解說閘門不可以寬容的那種「畫面上看不出來」。
  it('stat 或 entry 出現未知欄位會被擋', () => {
    const t = stats();
    (t['D000']!.stats[0] as Record<string, unknown>)['lv30'] = '9999';
    expect(validate(svg, withStats(t)).errors.some(e => /規則 23\(h\).*lv30/.test(e))).toBe(true);

    // 三個檔位鍵全部打錯：(g) 一句話都不會說，只有 (h) 抓得到。
    const t2 = stats();
    const st = t2['D000']!.stats[0] as Record<string, unknown>;
    for (const [bad, good] of [['dice_7', 'dice7'], ['lv_15', 'lv15'], ['lv15_dice7', 'lv15dice7']]) {
      st[bad!] = st[good!];
      delete st[good!];
    }
    const errors = validate(svg, withStats(t2)).errors.filter(e => /規則 23/.test(e));
    expect(errors.some(e => /規則 23\(g\)/.test(e)), '(g) 對「三個全打錯」是沉默的').toBe(false);
    expect(errors.some(e => /規則 23\(h\)/.test(e))).toBe(true);

    const t3 = stats();
    (t3['D000'] as Record<string, unknown>)['target'] = '前方';
    expect(validate(svg, withStats(t3)).errors.some(e => /規則 23\(h\).*target/.test(e))).toBe(true);
  });

  // (i) /board 的數值卡片用四檔反推成長參數、算中間值（src/lib/dice-calc.ts）。四檔各自是合法的
  // 非空字串、(e)(g)(h) 全部沉默，但兩軸不可加時，卡片會在中間點安靜地算錯——所以擋在這裡。
  it('四檔兩軸不可加會被擋，訊息指得出是哪一顆的哪一項', () => {
    const t = stats();
    t['D000']!.stats[0]!.lv15dice7 = '9999';
    const errors = validate(svg, withStats(t)).errors.filter(e => /規則 23/.test(e));
    expect(errors.some(e => /規則 23\(i\)/.test(e) && e.includes('D000') && e.includes('攻擊力'))).toBe(true);
  });

  it('攻擊間隔不符「÷ 骰點」會被擋', () => {
    const t = stats();
    t['D000']!.stats.find(s => s.label === '攻擊速度')!.dice7 = '0.5 秒/次';
    expect(validate(svg, withStats(t)).errors.some(e => /規則 23\(i\)/.test(e) && e.includes('攻擊速度'))).toBe(true);
  });

  // 讓路：形狀已經壞了的那一項由 (g) 說話，(i) 不可以再疊一條把原因埋掉。
  it('四檔缺一檔時只有 (g) 說話，(i) 不重複報', () => {
    const t = stats();
    delete t['D000']!.stats[0]!.lv15;
    const errors = validate(svg, withStats(t)).errors.filter(e => /規則 23/.test(e));
    expect(errors.some(e => /規則 23\(g\)/.test(e))).toBe(true);
    expect(errors.some(e => /規則 23\(i\)/.test(e))).toBe(false);
  });

  // 讓路測試，同規則 21(h) 的教訓：nodes.json 漏一筆文案時，說話的必須只有規則 19，
  // 規則 23 不可以跟著噴一條「這顆骰子沒有數值」的假錯誤把真正的原因埋掉。
  it('nodes.json 漏一筆文案時不多噴假錯誤', () => {
    const dropped = patch({});
    const nodeTextMinusOne = { ...(dropped.nodeText as Record<string, unknown>) };
    delete nodeTextMinusOne['1001'];
    const errors = validate(svg, { ...opts, nodeText: nodeTextMinusOne }).errors;
    expect(errors.some(e => /規則 19/.test(e) && e.includes('1001'))).toBe(true);
    expect(errors.filter(e => /規則 23/.test(e))).toEqual([]);
  });
});

// 規則 24／25：戰術與 Boss。跟 data/icons/ 與 data/board-icons/ 是第三、第四條平行的資產
// 路徑——這兩批東西根本不是骰子樹的節點，正本管線與規則 19 對它們完全視而不見。
// 底下每一條各是一種「壞掉但看不出來」的寫法，改壞前 CI 全綠。

describe('規則 24：戰術', () => {
  /** 正本的深拷貝，給「只改一個地方」的破壞測試用。 */
  const rows = () => structuredClone(tactics) as Record<string, unknown>[];
  /** 把正本那整套戰術圖複製到暫存目錄，讓每條測試各自破壞自己那份。 */
  const copyIcons = () => {
    const dir = tmpDir('rd2-tactic-icons-');
    for (const f of readdirSync(tacticIconsDir)) writeFileSync(join(dir, f), readFileSync(join(tacticIconsDir, f)));
    return dir;
  };
  const withTactics = (over: unknown) => ({ ...opts, tactics: over });

  it('沒有提供 data/tactics.json 時只警告、不擋 PR', () => {
    const result = validate(svg, withTactics(null));
    expect(result.errors).toEqual([]);
    expect(result.warnings.some(w => /規則 24: 沒有提供 data\/tactics\.json/.test(w))).toBe(true);
  });

  it('最外層不是陣列會被擋（否則底下每條檢查都拿到空集合、安靜地全過）', () => {
    const result = validate(svg, withTactics({ '1': { name: 'x' } }));
    expect(result.errors.some(e => /規則 24\(a\).*最外層必須是陣列/.test(e))).toBe(true);
  });

  it('空陣列會被擋', () => {
    const result = validate(svg, withTactics([]));
    expect(result.errors.some(e => /規則 24\(a\).*空陣列/.test(e))).toBe(true);
  });

  it('必填欄位缺一個會被擋，而且訊息指得出是第幾筆', () => {
    const data = rows();
    delete data[0]!.name;
    const result = validate(svg, withTactics(data));
    expect(result.errors.some(e => /規則 24\(e\).*第 1 筆.*name 必須是非空字串/.test(e))).toBe(true);
  });

  it('欄位名打錯（coop → co-op）會被未知欄位擋下', () => {
    // ⚠️ 這條是 (j) 的補完不是潔癖：`coop` 是選填的，打錯名字時必填檢查完全沉默，
    // 畫面上「這條戰術合作模式沒有另一種效果」跟真的沒有一模一樣。
    const data = rows();
    const i = data.findIndex(t => t.coop !== undefined);
    data[i]!['co-op'] = data[i]!.coop;
    delete data[i]!.coop;
    const result = validate(svg, withTactics(data));
    expect(result.errors.some(e => /規則 24\(e\).*未知欄位 "co-op"/.test(e))).toBe(true);
  });

  it('icon 不是 12 碼小寫 hex 會被擋（擋路徑穿越與 [object Object].webp）', () => {
    const data = rows();
    data[0]!.icon = '../../data/nodes';
    const result = validate(svg, withTactics(data));
    expect(result.errors.some(e => /規則 24\(e\).*不是 12 碼小寫 hex/.test(e))).toBe(true);
  });

  it('id 重複會被擋（後面每條檢查都正常，畫面上是同一個編號出現兩次）', () => {
    const data = rows();
    data[1]!.id = data[0]!.id;
    const result = validate(svg, withTactics(data));
    expect(result.errors.some(e => /規則 24\(h\).*id .* 重複/.test(e))).toBe(true);
  });

  it('id 帶前導零會被擋（畫面上會排在錯的位置）', () => {
    const data = rows();
    data[0]!.id = '06';
    const result = validate(svg, withTactics(data));
    expect(result.errors.some(e => /規則 24\(h\).*id "06" 不符/.test(e))).toBe(true);
  });

  it('指向的圖不存在會被擋，且訊息指的是實際讀取的目錄', () => {
    const emptyDir = tmpDir('rd2-tactic-icons-');
    const first = (tactics as { id: string; icon: string }[])[0]!;
    const result = validate(svg, { ...opts, tacticIconsDir: emptyDir });
    // ⚠️ 刻意斷言 emptyDir 而不是 `data/tactic-icons/`：訊息寫死正本路徑的話，等於指著一個
    // 檔案好端端在那裡的路徑說它不存在（規則 21(f) 為同一件事踩過，連測試都一起說了謊）。
    expect(result.errors).toContain(`規則 24(f): data/tactics.json 的 ${first.id} 指向的圖 ${join(emptyDir, `${first.icon}.png`)} 不存在`);
    expect(result.errors.every(e => !/規則 24.*不存在.*data\/tactic-icons\//.test(e))).toBe(true);
  });

  it('兩筆指向同一張圖會被擋（複製上一筆忘了換圖時，(d)(f) 全部沉默）', () => {
    const data = rows();
    data[1]!.icon = data[0]!.icon;
    const result = validate(svg, withTactics(data));
    expect(result.errors.some(e => /規則 24\(g\).*指向同一張圖/.test(e))).toBe(true);
  });

  it('圖檔內容 sha256 與檔名不符會被擋（跟規則 7(b)／21(b) 同一個判準）', () => {
    const copyDir = copyIcons();
    const first = (tactics as { icon: string }[])[0]!;
    writeFileSync(join(copyDir, `${first.icon}.png`), makeMinimalPng(120, 140));
    const result = validate(svg, { ...opts, tacticIconsDir: copyDir });
    expect(result.errors.some(e => e.includes('規則 24(b)') && e.includes(join(copyDir, `${first.icon}.png`)) && e.includes('sha256'))).toBe(true);
  });

  it('放進來的不是有效 PNG 會被擋（否則要等 npm run build 由 sharp 噴出不含編號的錯）', () => {
    const copyDir = copyIcons();
    const buf = Buffer.from('totally not a png');
    const hash = createHash('sha256').update(buf).digest('hex').slice(0, 12);
    // 用內容自己的雜湊命名，(b) 無話可說——沒有 (c) 的話這裡是零錯誤。
    writeFileSync(join(copyDir, `${hash}.png`), buf);
    const data = rows();
    data[0]!.icon = hash;
    const result = validate(svg, { ...opts, tactics: data, tacticIconsDir: copyDir });
    expect(result.errors.some(e => /規則 24\(c\).*不是有效的 PNG/.test(e))).toBe(true);
  });

  it('解析度過低的 PNG 會被擋（清單上就是一張糊掉的圖）', () => {
    const copyDir = copyIcons();
    const buf = makeMinimalPng(8, 8);
    const hash = createHash('sha256').update(buf).digest('hex').slice(0, 12);
    writeFileSync(join(copyDir, `${hash}.png`), buf);
    const data = rows();
    data[0]!.icon = hash;
    const result = validate(svg, { ...opts, tactics: data, tacticIconsDir: copyDir });
    expect(result.errors.some(e => /規則 24\(c\).*小於最低要求 96px/.test(e))).toBe(true);
  });

  it('沒人引用的孤兒圖只警告、不擋 PR（換圖忘了刪舊檔不該擋下整個 PR）', () => {
    const copyDir = copyIcons();
    const buf = makeMinimalPng(120, 140);
    const hash = createHash('sha256').update(buf).digest('hex').slice(0, 12);
    writeFileSync(join(copyDir, `${hash}.png`), buf);
    const result = validate(svg, { ...opts, tacticIconsDir: copyDir });
    expect(result.errors.filter(e => /規則 24/.test(e))).toEqual([]);
    expect(result.warnings.some(w => /規則 24\(d\).*未被任何節點引用/.test(w))).toBe(true);
  });

  it('stage 不是四個階段之一會被擋', () => {
    const data = rows();
    data[0]!.stage = '初期';
    const result = validate(svg, withTactics(data));
    expect(result.errors.some(e => /規則 24\(e\).*stage "初期" 不是四個階段之一/.test(e))).toBe(true);
  });

  // 上游 1.1.2 有兩列的 TacticPhase 是 'Final  '（帶尾隨空白）。照抄進來（沒 trim、或沒翻成「終盤」）
  // 都要擋——不擋的話篩選鈕上沒有這個值，那兩條戰術只在「全部」底下才看得到。
  it('stage 帶尾隨空白或照抄英文 Final 會被擋', () => {
    for (const bad of ['終盤  ', 'Final', 'Final  ']) {
      const data = rows();
      data[0]!.stage = bad;
      expect(validate(svg, withTactics(data)).errors.some(e => /規則 24\(e\).*不是四個階段之一/.test(e)), bad).toBe(true);
    }
  });

  it('三模式皆未啟用時指明整筆移除', () => {
    const data = rows();
    data[0]!.availability = { versus: false, coopNormal: false, coopHard: false };
    expect(validate(svg, withTactics(data)).errors.some(e => /規則 24\(j\).*刻意不落地.*整筆移除/.test(e))).toBe(true);
  });

  it.each([null, {}, { versus: true, coopNormal: true, coopHard: 'false' }, { versus: true, coopNormal: true, coopHard: true, coop: true }])('availability 必須完整且只有三模式布林值：%j', availability => {
    const data = rows();
    data[0]!.availability = availability;
    expect(validate(svg, withTactics(data)).errors.some(e => e.includes('規則 24(j)') && e.includes('availability'))).toBe(true);
  });

  it('子項不允許獨立 stage，且 ID 必須屬於父戰術', () => {
    const data = rows();
    const option = (data.find(t => t.id === '69')!.options as Record<string, unknown>[])[0]!;
    option.stage = '前期';
    option.id = '68-1';
    const errors = validate(svg, withTactics(data)).errors;
    expect(errors.some(e => /規則 24\(i\).*未知欄位 "stage"/.test(e))).toBe(true);
    expect(errors.some(e => /規則 24\(i\).*不屬於母條目 69/.test(e))).toBe(true);
  });

  it('扁平子項與缺少 text 被擋', () => {
    const data = rows();
    const option = (data.find(t => t.id === '69')!.options as Record<string, unknown>[])[0]!;
    delete option.text;
    data.push({ ...option });
    const errors = validate(svg, withTactics(data)).errors;
    expect(errors.some(e => /規則 24\(i\).*text 必須是非空字串/.test(e))).toBe(true);
    expect(errors.some(e => /規則 24\(i\).*必須放在母條目的 options/.test(e))).toBe(true);
  });

  it('子項圖示也經過檔名／引用與關鍵字驗證', () => {
    const data = rows();
    const option = (data.find(t => t.id === '69')!.options as Record<string, unknown>[])[0]!;
    option.icon = 'abcdefabcdef';
    option.text = '#不存在的關鍵字';
    const errors = validate(svg, withTactics(data)).errors;
    expect(errors.some(e => /規則 24\(f\).*69-1.*不存在/.test(e))).toBe(true);
    expect(errors.some(e => /規則 24\(k\).*69-1.*# 標記比不到白名單/.test(e))).toBe(true);
  });

  it('合作文本可存在於合作不可用戰術，不推導 availability', () => {
    const data = rows();
    data.find(t => t.id === '17')!.coop = '合作文本';
    expect(validate(svg, withTactics(data)).errors.filter(e => e.includes('規則 24'))).toEqual([]);
  });

  it('合作可用卻沒有 coop，或對戰可用卻沒有 versus 均被擋', () => {
    const data = rows();
    delete data[0]!.coop;
    delete data.find(t => t.id === '6')!.versus;
    const errors = validate(svg, withTactics(data)).errors;
    expect(errors.some(e => /規則 24\(j\).*合作可用卻沒有 coop/.test(e))).toBe(true);
    expect(errors.some(e => /規則 24\(j\).*對戰可用卻沒有 versus/.test(e))).toBe(true);
  });

  it('9 / 40 必須共用 SpawnAltar，第三筆不得誤用該圖', () => {
    expect(validate(svg, withTactics(rows())).errors.filter(e => e.includes('規則 24(g)'))).toEqual([]);
    const data = rows();
    data.find(t => t.id === '9')!.icon = data[0]!.icon;
    expect(validate(svg, withTactics(data)).errors.some(e => e.includes('必須共用官方 SpawnAltar'))).toBe(true);
    const third = rows();
    third[0]!.icon = third.find(t => t.id === '40')!.icon;
    expect(validate(svg, withTactics(third)).errors.some(e => /規則 24\(g\).*指向同一張圖/.test(e))).toBe(true);
  });

  // ⚠️ 這一組守的是 2026-08-26 code review 抓到的真漏洞：`coop` 原本只擋空字串，
  // 寫成 null／數字／陣列全部零錯誤通過——而頁面端 `t.coop ? '1' : undefined` 對 null 是
  // falsy，那條戰術在合作模式下**整條消失**，正是 (j) 號稱要擋的失敗。
  it.each([['空字串', ''], ['null', null], ['數字', 123], ['陣列', ['x']]])(
    'coop 寫成 %s 會被擋（選填欄位只要出現就必須是非空字串）',
    (_label, bad) => {
      const data = rows();
      const i = data.findIndex(t => t.coop !== undefined);
      data[i]!.coop = bad;
      const result = validate(svg, withTactics(data));
      expect(result.errors.some(e => /規則 24\(e\).*coop 若存在就必須是非空字串/.test(e))).toBe(true);
    },
  );

  it('dataIssue 寫成沒見過的值會被擋', () => {
    const data = rows();
    data[0]!.dataIssue = 'placeholder';
    const result = validate(svg, withTactics(data));
    expect(result.errors.some(e => /規則 24\(e\).*dataIssue "placeholder" 不是已知的標記/.test(e))).toBe(true);
  });

  it('效果文字裡的 # 標記比不到白名單會被擋（否則畫面上是一個裸的 #）', () => {
    const data = rows();
    data[0]!.versus = '遊戲開始時，召喚#不存在的關鍵字';
    const result = validate(svg, withTactics(data));
    expect(result.errors.some(e => /規則 24\(k\).*# 標記比不到白名單/.test(e))).toBe(true);
  });

  it('gameId 撞號會被擋（節點那邊由規則 16 守，這三份檔案在 2026-09-06 之前沒人守）', () => {
    const data = rows();
    data[1]!.gameId = data[0]!.gameId;
    const result = validate(svg, withTactics(data));
    expect(result.errors.some(e => /規則 24\(h\).*gameId 都是.*join key/.test(e))).toBe(true);
  });
});

describe('規則 25：Boss', () => {
  const rows = () => structuredClone(boss) as Record<string, unknown>[];
  const withBoss = (over: unknown) => ({ ...opts, boss: over });

  it('沒有提供 data/boss.json 時只警告、不擋 PR', () => {
    const result = validate(svg, withBoss(null));
    expect(result.errors).toEqual([]);
    expect(result.warnings.some(w => /規則 25: 沒有提供 data\/boss\.json/.test(w))).toBe(true);
  });

  it('最外層不是陣列會被擋', () => {
    const result = validate(svg, withBoss({}));
    expect(result.errors.some(e => /規則 25\(a\).*最外層必須是陣列/.test(e))).toBe(true);
  });

  it('蛇王效果裡的 #一般怪物 若比不到白名單會被擋', () => {
    // ⚠️ 這條守的是一件曾經誤判過的事：`召喚#一般怪物` 的 `#` 是這個 repo 的關鍵字標記，
    // **不是上游漏填的佔位符**。比不到白名單時 renderStaticText 會原樣吐出一個裸的 `#`，
    // 而那在畫面上跟「上游漏填」長得一模一樣——只有這條規則分得出來。
    const data = rows();
    data[0]!.effect = '使用技能時，召喚#這個詞不在白名單';
    const result = validate(svg, withBoss(data));
    expect(result.errors.some(e => /規則 25\(k\).*# 標記比不到白名單/.test(e))).toBe(true);
  });

  it('兩個 Boss 指向同一張圖會被擋', () => {
    const data = rows();
    data[1]!.icon = data[0]!.icon;
    const result = validate(svg, withBoss(data));
    expect(result.errors.some(e => /規則 25\(g\).*指向同一張圖/.test(e))).toBe(true);
  });

  it('圖檔檢查與規則 7／21／24 是同一支函式（放非 PNG 進去一樣被擋）', () => {
    const dir = tmpDir('rd2-boss-icons-');
    for (const f of readdirSync(bossIconsDir)) writeFileSync(join(dir, f), readFileSync(join(bossIconsDir, f)));
    const buf = Buffer.from('not a png');
    const hash = createHash('sha256').update(buf).digest('hex').slice(0, 12);
    writeFileSync(join(dir, `${hash}.png`), buf);
    const data = rows();
    data[0]!.icon = hash;
    const result = validate(svg, { ...opts, boss: data, bossIconsDir: dir });
    expect(result.errors.some(e => /規則 25\(c\).*不是有效的 PNG/.test(e))).toBe(true);
  });

  it('必填欄位缺一個會被擋', () => {
    const data = rows();
    delete data[0]!.effect;
    const result = validate(svg, withBoss(data));
    expect(result.errors.some(e => /規則 25\(e\).*effect 必須是非空字串/.test(e))).toBe(true);
  });

  it('difficulty 寫成合法值以外的字串會被擋', () => {
    // ⚠️ 這是規則 25 「自己寫的」兩條語意檢查之一（其餘全部走 checkIconedRecordList）。
    // 它擋的失敗是通用檢查完全看不見的那一種：`普通` 是非空字串、也不是未知欄位，
    // 每一條通用檢查都會放行，而 /boss 分成「一般」「困難」「地獄」三組渲染——這一隻三組都不屬於，
    // 畫面上就是**整筆安靜消失**，跟「這隻本來就沒收進來」一模一樣。
    const data = rows();
    data[0]!.difficulty = '普通';
    const result = validate(svg, withBoss(data));
    expect(result.errors.some(e => /規則 25\(e\).*的 1 的 difficulty "普通" 不是「一般」、「困難」或「地獄」/.test(e))).toBe(true);
  });

  it('difficulty「地獄」合法（+13 地獄首領，1.2.4）', () => {
    const data = rows();
    data[0]!.difficulty = '地獄';
    const result = validate(svg, withBoss(data));
    expect(result.errors.some(e => /規則 25\(e\)/.test(e))).toBe(false);
  });

  it('kind 寫成兩個合法值以外的字串會被擋（同 difficulty：打錯字的那一筆四組都不屬於）', () => {
    const data = rows();
    data[0]!.kind = 'Boss';
    const result = validate(svg, withBoss(data));
    expect(result.errors.some(e => /規則 25\(e\).*的 1 的 kind "Boss" 不是「一般怪物」或「首領」/.test(e))).toBe(true);
  });

  it('kind 與 difficulty 各自合法、組合卻不在 /boss 四組裡（一般怪物＋困難）會被擋', () => {
    // 兩欄分開驗會六種組合全放行，而頁面只有四組：這一筆兩條枚舉都過、畫面上卻整筆消失。
    const data = rows();
    data[0]!.kind = '一般怪物';
    data[0]!.difficulty = '困難';
    const result = validate(svg, withBoss(data));
    expect(result.errors.some(e => /規則 25\(e\).*的 1 的 kind「一般怪物」只能搭配 difficulty「一般」/.test(e))).toBe(true);
  });

  it('一般怪物＋地獄仍被擋（1.2.4 沒有「一般怪物・地獄」這一組）', () => {
    const data = rows();
    data[0]!.kind = '一般怪物';
    data[0]!.difficulty = '地獄';
    const result = validate(svg, withBoss(data));
    expect(result.errors.some(e => /規則 25\(e\).*的 1 的 kind「一般怪物」只能搭配 difficulty「一般」/.test(e))).toBe(true);
  });

  it('gameId 撞號會被擋', () => {
    const data = rows();
    data[1]!.gameId = data[0]!.gameId;
    const result = validate(svg, withBoss(data));
    expect(result.errors.some(e => /規則 25\(h\).*gameId 都是.*join key/.test(e))).toBe(true);
  });
});

describe('規則 27：裂縫商店', () => {
  const rows = () => structuredClone(riftShop) as Record<string, unknown>[];
  const withShop = (over: unknown) => ({ ...opts, riftShop: over });
  /** 同名三檔的第一組（強化彈 72／73／74）在真實資料裡的索引。 */
  const family = (data: Record<string, unknown>[], gameIdStem?: string) => {
    const stem = gameIdStem ?? riftIconGroup(data.find(r => data.filter(x => riftIconGroup(x) === riftIconGroup(r)).length > 1)!);
    return data.filter(r => riftIconGroup(r) === stem);
  };

  it('沒有提供 data/rift-shop.json 時只警告、不擋 PR', () => {
    const result = validate(svg, withShop(null));
    expect(result.errors).toEqual([]);
    expect(result.warnings.some(w => /規則 27: 沒有提供 data\/rift-shop\.json/.test(w))).toBe(true);
  });

  it('最外層不是陣列會被擋', () => {
    const result = validate(svg, withShop({}));
    expect(result.errors.some(e => /規則 27\(a\).*最外層必須是陣列/.test(e))).toBe(true);
  });

  it('真實資料裡同一組的三個檔位共用一張圖是合法的（39 張圖對 61 筆，含名字不同的掌握弱點I／II／III）', () => {
    // 這條是 sharedIconKey 存在的理由：客戶端只給 *Low 畫圖，同一個效果的三個檔位
    // 在遊戲裡本來就是同一張圖。零錯誤才代表放行條件真的生效了。
    const data = rows();
    expect(new Set(data.map(r => r.icon)).size).toBeLessThan(data.length);
    expect(new Set(family(data, 'ReduceBossHp').map(r => r.name)).size).toBe(3);
    expect(validate(svg, withShop(data)).errors.filter(e => /規則 27/.test(e))).toEqual([]);
  });

  it('不同組的兩筆指向同一張圖仍然被擋', () => {
    // ⚠️ sharedIconKey 放寬的是「同組共用」，不是整條 (g) 關掉。這條反例守住那條界線：
    // 「複製上一筆、忘了換成新加進來的那張」在這份檔案裡照樣要紅，否則畫面上會是兩條
    // 名字不同、圖一模一樣的卡片，而 (d)(f) 全程沉默（檔案在、也沒有孤兒檔）。
    const data = rows();
    const [a, b] = [data.find(r => r.name === '絕滅')!, data.find(r => r.name === '挖掘王')!];
    b.icon = a.icon;
    const result = validate(svg, withShop(data));
    expect(result.errors.some(e => /規則 27\(g\).*指向同一張圖.*它們的檔位組.*不同/.test(e))).toBe(true);
  });

  it('同組的兩筆指向不同的圖會被擋（sharedIconKey 的反方向）', () => {
    // ⚠️ 這是 2026-09-06 code review 抓到的漏洞：sharedIconKey 原本只做了「放行同名共用」
    // 這一半，反方向沒人守，實測**零錯誤零警告**。失敗長相是手改 JSON 只換了其中一筆的 icon
    // （`add-icon --rift-shop` 現在會把同名的兄弟一起換），同名的兄弟仍指著舊雜湊，而
    // (d)(f)(g) 三條全部沉默（舊圖還被兄弟引用著、兩張圖都在、新雜湊只有一筆），畫面上是
    // 同一個效果的三個檔位出現兩種圖。
    const dir = tmpDir('rd2-rift-sibling-');
    for (const f of readdirSync(riftShopIconsDir)) writeFileSync(join(dir, f), readFileSync(join(riftShopIconsDir, f)));
    // 拿另一條資產路徑的真 PNG 當「新加進來的那張」：內容不同 → 雜湊不同，而且是有效 PNG。
    const fresh = readFileSync(join('data/tactic-icons', readdirSync('data/tactic-icons')[0]!));
    const hash = createHash('sha256').update(fresh).digest('hex').slice(0, 12);
    writeFileSync(join(dir, `${hash}.png`), fresh);
    const data = rows();
    const trio = family(data);
    expect(trio.length).toBeGreaterThan(1);
    trio[1]!.icon = hash;
    const result = validate(svg, { ...opts, riftShop: data, riftShopIconsDir: dir });
    expect(result.errors.some(e => /規則 27\(g\).*檔位組.*同為.*指向不同的圖/.test(e))).toBe(true);
  });

  it('名字不同的同組（掌握弱點I／II／III）只換一筆的圖也會被擋', () => {
    // 用名字分組時這組三個名字各自成組，反方向檢查等於不存在（2026-10-17 code review）。
    const dir = tmpDir('rd2-rift-stem-');
    for (const f of readdirSync(riftShopIconsDir)) writeFileSync(join(dir, f), readFileSync(join(riftShopIconsDir, f)));
    const fresh = readFileSync(join('data/tactic-icons', readdirSync('data/tactic-icons')[0]!));
    const hash = createHash('sha256').update(fresh).digest('hex').slice(0, 12);
    writeFileSync(join(dir, `${hash}.png`), fresh);
    const data = rows();
    family(data, 'ReduceBossHp')[1]!.icon = hash;
    const result = validate(svg, { ...opts, riftShop: data, riftShopIconsDir: dir });
    expect(result.errors.some(e => /規則 27\(g\).*同為「ReduceBossHp」.*指向不同的圖/.test(e))).toBe(true);
  });

  it('gameId 撞號會被擋（畫面上完全正常，只有對帳時才會發現）', () => {
    const data = rows();
    data[1]!.gameId = data[0]!.gameId;
    const result = validate(svg, withShop(data));
    expect(result.errors.some(e => /規則 27\(h\).*gameId 都是.*join key/.test(e))).toBe(true);
  });

  it('grade 寫成三個合法值以外的字串會被擋', () => {
    // 同規則 25 的 difficulty：`普通` 是非空字串、也不是未知欄位，每一條通用檢查都會放行，
    // 而 /rift-shop 分成三組渲染——這一筆三組都不屬於，畫面上是整筆安靜消失。
    const data = rows();
    data[0]!.grade = '普通';
    const result = validate(svg, withShop(data));
    expect(result.errors.some(e => /規則 27\(e\).*grade "普通" 不是「一般」「稀有」「傳說」之一/.test(e))).toBe(true);
  });

  it('cost 寫成字串會被擋（requiredText 只認非空字串，驗不到數字欄位）', () => {
    const data = rows();
    data[0]!.cost = '30';
    const result = validate(svg, withShop(data));
    expect(result.errors.some(e => /規則 27\(e\).*cost "30" 必須是正整數/.test(e))).toBe(true);
  });

  it('cost 是負數會被擋，0 有 mutation 時合法', () => {
    const neg = rows();
    neg[0]!.cost = -1;
    expect(validate(svg, withShop(neg)).errors.some(e => /規則 27\(e\).*cost -1 必須是正整數或 0（非負整數）/.test(e))).toBe(true);

    const legal = rows();
    const zero = legal.find(r => r.cost === 0 && typeof r.mutation === 'number' && r.mutation !== 0)!;
    expect(zero).toBeDefined();
    expect(validate(svg, withShop(legal)).errors.filter(e => /規則 27/.test(e))).toEqual([]);
  });

  it('cost 為 0 卻沒有 mutation 會被擋，補上非 0 整數 mutation 合法', () => {
    const data = rows();
    const zero = data.find(r => r.cost === 0)!;
    delete zero.mutation;
    const result = validate(svg, withShop(data));
    expect(result.errors.some(e => /規則 27\(e\).*cost 為 0，必須有非 0 整數 mutation/.test(e))).toBe(true);

    const legal = rows();
    const fixed = legal.find(r => r.cost === 0)!;
    fixed.mutation = 6;
    expect(validate(svg, withShop(legal)).errors.filter(e => /規則 27/.test(e))).toEqual([]);
  });

  it('modes 缺漏、空陣列、含不合法值或重複都會被擋，合法模式組合放行', () => {
    const missing = rows();
    delete missing[0]!.modes;
    expect(validate(svg, withShop(missing)).errors.some(e => /規則 27\(e\).*modes undefined 必須是非空陣列/.test(e))).toBe(true);

    const empty = rows();
    empty[0]!.modes = [];
    expect(validate(svg, withShop(empty)).errors.some(e => /規則 27\(e\).*modes \[\] 必須是非空陣列/.test(e))).toBe(true);

    const bad = rows();
    bad[0]!.modes = ['versus'];
    expect(validate(svg, withShop(bad)).errors.some(e => /規則 27\(e\).*modes 含不合法值 "versus".*coopHard／coopHell／arena/.test(e))).toBe(true);

    const dup = rows();
    dup[0]!.modes = ['coopHard', 'coopHard'];
    expect(validate(svg, withShop(dup)).errors.some(e => /規則 27\(e\).*modes 重複出現 "coopHard"/.test(e))).toBe(true);

    const legal = rows();
    legal[0]!.modes = ['coopHard'];
    legal[1]!.modes = ['coopHell', 'coopHard'];
    legal[2]!.modes = ['arena'];
    legal[3]!.modes = ['coopHard', 'coopHell', 'arena'];
    expect(validate(svg, withShop(legal)).errors.filter(e => /規則 27/.test(e))).toEqual([]);
  });

  it('mutation 是 0 或非整數會被擋，非 0 整數（含負數）合法', () => {
    const zero = rows();
    const field = zero.find(r => r.cost === 0)!;
    field.mutation = 0;
    expect(validate(svg, withShop(zero)).errors.some(e => /規則 27\(e\).*mutation 0 必須是非 0 整數/.test(e))).toBe(true);

    const str = rows();
    const field2 = str.find(r => r.cost === 0)!;
    field2.mutation = '6';
    expect(validate(svg, withShop(str)).errors.some(e => /規則 27\(e\).*mutation "6" 必須是非 0 整數/.test(e))).toBe(true);

    const legal = rows();
    const field3 = legal.find(r => r.cost === 0)!;
    field3.mutation = -10;
    expect(validate(svg, withShop(legal)).errors.filter(e => /規則 27/.test(e))).toEqual([]);
  });

  it('modes／mutation 不是未知欄位，其他未知欄位仍會被擋', () => {
    expect(validate(svg, withShop(rows())).errors.filter(e => /規則 27/.test(e))).toEqual([]);

    const bad = rows();
    bad[0]!.iconSprite = 'X';
    expect(validate(svg, withShop(bad)).errors.some(e => /規則 27\(e\).*未知欄位 "iconSprite"/.test(e))).toBe(true);
  });

  it('weight 是 0 或負數會被擋', () => {
    const data = rows();
    data[0]!.weight = 0;
    const result = validate(svg, withShop(data));
    expect(result.errors.some(e => /規則 27\(e\).*weight 0 必須是正整數/.test(e))).toBe(true);
  });

  it('同一個階級出現兩種權重會被擋（階級與稀有度的對應關係崩了）', () => {
    const data = rows();
    const same = data.filter(r => r.grade === data[0]!.grade);
    expect(same.length).toBeGreaterThan(1);
    same[1]!.weight = (same[0]!.weight as number) + 1;
    const result = validate(svg, withShop(data));
    expect(result.errors.some(e => /規則 27\(i\).*階級與出現權重的對應關係崩了/.test(e))).toBe(true);
  });

  it('同名的兩筆同階級會被擋（同名＝同一個效果的不同檔位）', () => {
    // ⚠️ 這條 (g) 抓不到——同名共用圖是合法的，所以複製一筆只改編號會全程沉默，
    // 畫面上是同一組裡出現兩張同名同圖的卡片。
    const data = rows();
    const trio = family(data);
    trio[1]!.grade = trio[0]!.grade;
    const result = validate(svg, withShop(data));
    expect(result.errors.some(e => /規則 27\(j\).*同名.*又同是.*階級/.test(e))).toBe(true);
  });

  it('必填欄位缺一個會被擋', () => {
    const data = rows();
    delete data[0]!.effect;
    const result = validate(svg, withShop(data));
    expect(result.errors.some(e => /規則 27\(e\).*effect 必須是非空字串/.test(e))).toBe(true);
  });

  it('圖檔檢查與規則 7／21／24／25 是同一支函式（放非 PNG 進去一樣被擋）', () => {
    const dir = tmpDir('rd2-rift-icons-');
    for (const f of readdirSync(riftShopIconsDir)) writeFileSync(join(dir, f), readFileSync(join(riftShopIconsDir, f)));
    const buf = Buffer.from('not a png');
    const hash = createHash('sha256').update(buf).digest('hex').slice(0, 12);
    writeFileSync(join(dir, `${hash}.png`), buf);
    const data = rows();
    // 整組同名的都要換，否則會先撞上 (g) 的「同名不同圖」以外的檢查而模糊焦點。
    for (const r of family(data)) r.icon = hash;
    const result = validate(svg, { ...opts, riftShop: data, riftShopIconsDir: dir });
    expect(result.errors.some(e => /規則 27\(c\).*不是有效的 PNG/.test(e))).toBe(true);
  });
});

describe('規則 29：期間限定活動', () => {
  /** 真實資料的深拷貝，給「只改一個地方」的破壞測試用（同規則 24／25／27）。 */
  const rows = () => structuredClone(events) as Record<string, unknown>[];
  const withEvents = (over: unknown) => ({ ...opts, events: over });
  const only29 = (over: unknown) => validate(svg, withEvents(over)).errors.filter(e => /規則 29/.test(e));
  /** 第一筆的第一段。 */
  const firstSection = (data: Record<string, unknown>[]) =>
    (data[0]!['sections'] as Record<string, unknown>[])[0]!;

  it('真實資料零錯誤', () => {
    expect(only29(rows())).toEqual([]);
  });

  it('沒有提供 data/events.json 時只警告、不擋 PR', () => {
    const result = validate(svg, withEvents(null));
    expect(result.errors).toEqual([]);
    expect(result.warnings.some(w => /規則 29: 沒有提供 data\/events\.json/.test(w))).toBe(true);
  });

  it('最外層不是陣列會被擋', () => {
    expect(only29({}).some(e => /規則 29\(a\).*最外層必須是陣列/.test(e))).toBe(true);
  });

  it('必填欄位缺一個會被擋', () => {
    const data = rows();
    delete data[0]!['summary'];
    expect(only29(data).some(e => /規則 29\(b\).*summary 必須是非空字串/.test(e))).toBe(true);
  });

  it('未知欄位會被指名（包含 2026-09-21 拿掉的 notes——它是維護者資訊，不該被加回畫面上）', () => {
    const data = rows();
    data[0]!['banner'] = 'x.png';
    expect(only29(data).some(e => /規則 29\(b\).*未知欄位 "banner"/.test(e))).toBe(true);
    const withNotes = rows();
    withNotes[0]!['notes'] = ['資料出處……'];
    expect(only29(withNotes).some(e => /規則 29\(b\).*未知欄位 "notes"/.test(e))).toBe(true);
  });

  it('id 不是錨點格式會被擋', () => {
    // id 是頁面錨點（`#chuseok-2026`）。中文或空白進到 id，畫面上只會是一個連不上的連結。
    const data = rows();
    data[0]!['id'] = '中秋 2026';
    expect(only29(data).some(e => /規則 29\(c\).*不合法.*頁面錨點/.test(e))).toBe(true);
  });

  it('兩筆活動 id 撞號會被擋', () => {
    const data = rows();
    data.push(structuredClone(data[0]!));
    expect(only29(data).some(e => /規則 29\(c\).*id 都是.*錨點會撞號/.test(e))).toBe(true);
  });

  it('version 不是 x.y.z 會被擋', () => {
    const data = rows();
    data[0]!['version'] = 'v1.1.2';
    expect(only29(data).some(e => /規則 29\(d\).*不是 x\.y\.z/.test(e))).toBe(true);
  });

  it('period 寫成字串會被擋（客戶端根本沒有日期欄位，猜一個跟查證過的長得一樣）', () => {
    const data = rows();
    data[0]!['period'] = '2026-09-15 ~ 2026-10-01';
    expect(only29(data).some(e => /規則 29\(e\).*必須是 null 或 \{ begin, finish, tz \}/.test(e))).toBe(true);
  });

  it('period 是合法的起訖時放行（下一場活動真的有檔期時不必改規則）', () => {
    const data = rows();
    data[0]!['period'] = { begin: '2026-09-15', finish: '2026-10-01', tz: 'UTC+9' };
    expect(only29(data)).toEqual([]);
  });

  it('period 沒寫時區或寫錯形狀會被擋（畫面把時區跟時間印在一起，少了它讀者用自己的時區讀）', () => {
    const withPeriod = (period: unknown) => { const data = rows(); data[0]!['period'] = period; return only29(data); };
    // 不存在的時區也擋：UTC-13／-14 沒有、UTC-0 是 UTC+0 的錯寫、分鐘只有 :30／:45。
    for (const tz of [undefined, '', '+9', 'UTC+15', 'UTC-13', 'UTC-0', 'UTC+9:15', 'KST', 9]) {
      const errs = withPeriod({ begin: '2026-09-15', finish: '2026-10-01', ...(tz === undefined ? {} : { tz }) });
      expect(errs.some(e => /規則 29\(e\).*period\.tz .* 必須是 UTC\+9／UTC\+5:30 這種寫法/.test(e)), `tz=${JSON.stringify(tz)}`).toBe(true);
    }
    for (const tz of ['UTC-3', 'UTC+0', 'UTC+14', 'UTC-12', 'UTC+5:30', 'UTC+9:30', 'UTC+5:45']) {
      expect(withPeriod({ begin: '2026-09-15', finish: '2026-10-01', tz }), tz).toEqual([]);
    }
    expect(withPeriod({ begin: '2026-09-15', finish: '2026-10-01', tz: 'UTC+9', note: 'x' }).some(e => /period 有未知欄位 "note"/.test(e))).toBe(true);
  });

  it('period 寫成「未知」、不存在的日期、或開始晚於結束都會被擋', () => {
    const withPeriod = (period: unknown) => { const data = rows(); data[0]!['period'] = period; return only29(data); };
    expect(withPeriod({ begin: '未知', finish: '?' }).some(e => /規則 29\(e\).*period\.begin "未知" 必須是 YYYY-MM-DD/.test(e))).toBe(true);
    expect(withPeriod({ begin: '2026-02-30', finish: '2026-03-01' }).some(e => /period\.begin "2026-02-30"/.test(e))).toBe(true);
    expect(withPeriod({ begin: '2026-09-21', finish: '2026-09-30 24:00' }).some(e => /period\.finish "2026-09-30 24:00"/.test(e))).toBe(true);
    expect(withPeriod({ begin: '2026-09-30', finish: '2020-01-01' }).some(e => /規則 29\(e\).*開始 "2026-09-30" 晚於結束 "2020-01-01"/.test(e))).toBe(true);
    // 只寫日期的一端算整天：當天開始、當天結束都不算顛倒。
    expect(withPeriod({ begin: '2026-09-30 10:00', finish: '2026-09-30', tz: 'UTC+9' })).toEqual([]);
    expect(withPeriod({ begin: '2026-09-30', finish: '2026-09-30 10:00', tz: 'UTC+9' })).toEqual([]);
  });

  it('某一列少一格會被擋', () => {
    // ⚠️ 這是這條規則最重要的一項：版面照畫，畫面上是一張欄位錯開、看起來很正常的表。
    const data = rows();
    const rowsOf = firstSection(data)['rows'] as unknown[][];
    rowsOf[0] = rowsOf[0]!.slice(0, -1);
    expect(only29(data).some(e => /規則 29\(h\).*格數對不上/.test(e))).toBe(true);
  });

  it('某一列多一格也會被擋', () => {
    const data = rows();
    const rowsOf = firstSection(data)['rows'] as unknown[][];
    rowsOf[0] = [...rowsOf[0]!, '多的'];
    expect(only29(data).some(e => /規則 29\(h\).*格數對不上/.test(e))).toBe(true);
  });

  it('格子的 icon 沒登記過圖會被擋', () => {
    const data = rows();
    const rowsOf = firstSection(data)['rows'] as unknown[][];
    // 換掉既有的第 1 格、不新增：多出的欄會先撞 29(h) 格數檢查，這一列的 (i) 就不跑了。
    rowsOf[1]![0] = { icon: 'mooncake', text: '月餅 1' };
    expect(only29(data).some(e => /規則 29\(i\).*icon "mooncake" 沒有登記過圖/.test(e))).toBe(true);
  });

  it('貨幣的 kind 沒登記過圖會被擋', () => {
    const data = rows();
    (data[0]!['currencies'] as Record<string, unknown>[])[0]!['kind'] = 'mooncake';
    expect(only29(data).some(e => /規則 29\(f\).*kind "mooncake" 沒有登記過圖/.test(e))).toBe(true);
  });

  it('section 的 note 是選填，但寫成空字串會被擋', () => {
    // 同規則 24 的 optionalText：空字串在版面的 `{note && …}` 是 falsy，那一段安靜消失，
    // 而資料檔看起來「有寫」。
    const data = rows();
    firstSection(data)['note'] = '';
    expect(only29(data).some(e => /規則 29\(g\).*note 是選填，但只要出現就必須是非空字串/.test(e))).toBe(true);
  });

  it('空字串的格子會被擋（沒有值要寫「—」）', () => {
    const data = rows();
    (firstSection(data)['rows'] as unknown[][])[0]![0] = '';
    expect(only29(data).some(e => /規則 29\(i\).*是空字串/.test(e))).toBe(true);
  });

  it('截圖指向不存在的檔會被擋', () => {
    // ⚠️ 這是這一頁唯一一條「檔案在不在」的檢查：檔名打錯的 HTML 完全合法，
    // 畫面上是一張破圖，而 alt 還照樣念得出來。
    const data = rows();
    (data[0]!['screenshots'] as Record<string, unknown>[])[0]!['file'] = 'no-such-shot.webp';
    expect(only29(data).some(e => /規則 29\(j\).*那個檔不存在/.test(e))).toBe(true);
  });

  it('截圖的 caption 空字串會被擋（它同時是 alt）', () => {
    const data = rows();
    (data[0]!['screenshots'] as Record<string, unknown>[])[0]!['caption'] = '';
    expect(only29(data).some(e => /規則 29\(j\).*caption 必須是非空字串/.test(e))).toBe(true);
  });

  it('截圖尺寸不是正整數會被擋（它是 <img width/height> 的來源）', () => {
    const data = rows();
    (data[0]!['screenshots'] as Record<string, unknown>[])[0]!['width'] = 0;
    expect(only29(data).some(e => /規則 29\(j\).*width 0 必須是正整數/.test(e))).toBe(true);
  });

  it('截圖檔名帶路徑會被擋（它直接接在網址後面）', () => {
    const data = rows();
    (data[0]!['screenshots'] as Record<string, unknown>[])[0]!['file'] = '../../etc/passwd';
    expect(only29(data).some(e => /規則 29\(j\).*file .* 不合法/.test(e))).toBe(true);
  });

  it('截圖目錄整個讀不到時是錯，不是安靜跳過這條檢查', () => {
    // ⚠️ /code-review 2026-09-21 抓到的真漏洞：原本讀不到目錄就把清單設成 null、整條 29(j)
    // 變成 no-op——目錄被改名或漏提交時每一張截圖都是破圖，而 validate 全綠。
    const result = validate(svg, { ...opts, eventShotsDir: 'public/events-DOES-NOT-EXIST' });
    expect(result.errors.some(e => /規則 29\(j\).*讀不到 public\/events-DOES-NOT-EXIST/.test(e))).toBe(true);
  });

  it('沒有活動宣告 screenshots 時，目錄不存在不算錯', () => {
    // 那時目錄本來就不該有東西——擋下來會變成「想加第一張截圖前得先建一個空目錄」。
    const data = rows();
    for (const ev of data) delete ev['screenshots'];
    const result = validate(svg, { ...opts, events: data, eventShotsDir: 'public/events-DOES-NOT-EXIST' });
    expect(result.errors.filter(e => /規則 29/.test(e))).toEqual([]);
  });

  it('沒有人引用的截圖只警告、不擋 PR', () => {
    const dir = tmpDir('rd2-event-shots-');
    for (const f of readdirSync(eventShotsDir)) writeFileSync(join(dir, f), readFileSync(join(eventShotsDir, f)));
    writeFileSync(join(dir, 'orphan.webp'), Buffer.from('x'));
    const result = validate(svg, { ...opts, eventShotsDir: dir });
    expect(result.errors.filter(e => /規則 29/.test(e))).toEqual([]);
    expect(result.warnings.some(w => /規則 29\(j\).*orphan\.webp 沒有任何活動引用到/.test(w))).toBe(true);
  });

  it('截圖帶 EXIF／XMP chunk 會被擋（手機截圖的系統建置號與拍攝時間不該上公開站），ICC 不算', () => {
    /** 在 WebP 尾端接一個 chunk，並更新 RIFF 長度。奇數長度要補一個 0（RIFF 的對齊規則）。 */
    const withChunk = (buf: Buffer, tag: string, payload: Buffer) => {
      const head = Buffer.alloc(8); head.write(tag, 0, 'latin1'); head.writeUInt32LE(payload.length, 4);
      const out = Buffer.concat([buf, head, payload, payload.length % 2 ? Buffer.alloc(1) : Buffer.alloc(0)]);
      out.writeUInt32LE(out.length - 8, 4);
      return out;
    };
    const shot = (rows()[0]!['screenshots'] as { file: string }[])[0]!.file;
    const clean = readFileSync(join(eventShotsDir, shot));
    expect(webpMetadataChunks(clean), '提交的截圖本身就要是乾淨的').toEqual([]);
    expect(webpMetadataChunks(Buffer.from('not a webp at all')), '不是 WebP 回空').toEqual([]);

    for (const [tag, name] of [['EXIF', 'EXIF'], ['XMP ', 'XMP']] as const) {
      const dir = tmpDir('rd2-event-shots-');
      for (const f of readdirSync(eventShotsDir)) writeFileSync(join(dir, f), readFileSync(join(eventShotsDir, f)));
      // 中繼資料 chunk 前面先放一個奇數長度的 chunk：走 chunk 時沒處理補位就會錯位而漏抓。
      writeFileSync(join(dir, shot), withChunk(withChunk(clean, 'ZZZZ', Buffer.from('abc')), tag, Buffer.from('Android 2026:09:21')));
      const result = validate(svg, { ...opts, eventShotsDir: dir });
      expect(result.errors.some(e => new RegExp(`規則 29\\(j\\).*${shot.replace('.', '\\.')} 帶著 ${name} 中繼資料`).test(e)), name).toBe(true);
    }
  });

  it('截圖只收 .webp（中繼資料檢查只認得 WebP，JPEG／PNG 的 EXIF 會從這裡漏過去）', () => {
    const data = rows();
    (data[0]!['screenshots'] as { file: string }[])[0]!.file = 'phone-shot.jpg';
    expect(only29(data).some(e => /規則 29\(j\).*"phone-shot\.jpg" 不合法.*副檔名 \.webp/.test(e))).toBe(true);
  });

  it('截圖讀不到（例如同名的是目錄）報成 29(j) 的錯，不是讓 validate 整個崩掉', () => {
    const dir = tmpDir('rd2-event-shots-');
    for (const f of readdirSync(eventShotsDir)) writeFileSync(join(dir, f), readFileSync(join(eventShotsDir, f)));
    const shot = (rows()[0]!['screenshots'] as { file: string }[])[0]!.file;
    rmSync(join(dir, shot));
    mkdirSync(join(dir, shot));
    const result = validate(svg, { ...opts, eventShotsDir: dir });
    expect(result.errors.some(e => new RegExp(`規則 29\\(j\\).*${shot.replace('.', '\\.')} 讀不到`).test(e))).toBe(true);
  });

  it('sections 是空陣列會被擋', () => {
    const data = rows();
    data[0]!['sections'] = [];
    expect(only29(data).some(e => /規則 29\(g\).*sections 必須是非空陣列/.test(e))).toBe(true);
  });
});

describe('規則 32：神器', () => {
  const rows = () => structuredClone(relics) as Record<string, unknown>[];
  const levels = () => structuredClone(relicLevels) as Record<string, unknown>;
  const errorsOf = (over: Partial<typeof opts>) => validate(svg, { ...opts, ...over }).errors.filter(e => e.startsWith('規則 32'));

  it('正本通過', () => {
    expect(errorsOf({})).toEqual([]);
  });

  it('沒有資料檔時只警告', () => {
    const result = validate(svg, { ...opts, relics: null });
    expect(result.warnings.some(w => /規則 32: 沒有提供 data\/relics\.json/.test(w))).toBe(true);
    expect(result.errors.filter(e => e.startsWith('規則 32'))).toEqual([]);
  });

  it('圖示走共用檢查：兩筆指向同一張圖會擋', () => {
    const data = rows();
    data[1]!.icon = data[0]!.icon;
    expect(errorsOf({ relics: data }).some(e => /規則 32\(g\).*指向同一張圖/.test(e))).toBe(true);
  });

  it('(e) values 不是數字陣列的陣列', () => {
    const data = rows();
    data[0]!.values = [1, 2, 3];
    expect(errorsOf({ relics: data }).some(e => /規則 32\(e\).*1 的 values/.test(e))).toBe(true);
  });

  it('(m) 逐級值的級數與花費表對不上', () => {
    const data = rows();
    (data[0]!.values as number[][])[0]!.pop();
    expect(errorsOf({ relics: data }).some(e => /規則 32\(m\).*19 級.*20 級/.test(e))).toBe(true);
  });

  it('(n) 佔位與 values 的組數對不上（多一個佔位、少一個佔位都擋）', () => {
    const extra = rows();
    extra[0]!.effect = `${extra[0]!.effect as string}{1}`;
    expect(errorsOf({ relics: extra }).some(e => /規則 32\(n\)/.test(e))).toBe(true);

    const missing = rows();
    const two = missing.find(r => (r.values as number[][]).length === 2)!;
    two.effect = (two.effect as string).replace('{1}', '');
    expect(errorsOf({ relics: missing }).some(e => /規則 32\(n\)/.test(e))).toBe(true);
  });

  it('(o) 多組數值要有同樣多個欄名，單組不准寫', () => {
    const two = () => {
      const data = rows();
      return { data, rec: data.find(r => (r.values as number[][]).length === 2)! };
    };
    const missing = two();
    delete missing.rec.valueLabels;
    expect(errorsOf({ relics: missing.data }).some(e => /規則 32\(o\)/.test(e))).toBe(true);

    const short = two();
    short.rec.valueLabels = ['機率'];
    expect(errorsOf({ relics: short.data }).some(e => /規則 32\(o\)/.test(e))).toBe(true);

    const dup = two();
    dup.rec.valueLabels = ['機率', '機率'];
    expect(errorsOf({ relics: dup.data }).some(e => /規則 32\(o\)/.test(e))).toBe(true);

    const single = rows();
    single[0]!.valueLabels = ['數值'];
    expect(errorsOf({ relics: single }).some(e => /規則 32\(o\)/.test(e))).toBe(true);
  });

  it('(l) relic-levels.json 的形狀', () => {
    expect(errorsOf({ relicLevels: null }).some(e => /規則 32\(l\).*必須是物件/.test(e))).toBe(true);

    const short = levels();
    (short.gold as number[]).pop();
    expect(errorsOf({ relicLevels: short }).some(e => /規則 32\(l\).*長度不一致/.test(e))).toBe(true);

    const bad = levels();
    bad.unlockKills = 0;
    bad.critDamage = [];
    const errors = errorsOf({ relicLevels: bad });
    expect(errors.some(e => /unlockKills.*正整數/.test(e))).toBe(true);
    expect(errors.some(e => /critDamage 必須是非空的數字陣列/.test(e))).toBe(true);

    const first = levels();
    (first.pieces as number[])[0] = 1;
    expect(errorsOf({ relicLevels: first }).some(e => /pieces 必須至少兩級、第 1 級是 0/.test(e))).toBe(true);

    const frac = levels();
    (frac.gold as number[])[3] = 0.5;
    expect(errorsOf({ relicLevels: frac }).some(e => /gold 必須至少兩級/.test(e))).toBe(true);

    const typo = levels();
    typo.critSteps = 5;
    expect(errorsOf({ relicLevels: typo }).some(e => /未知欄位 "critSteps"/.test(e))).toBe(true);
  });

  it('(p) 收藏等級表蓋到的總等級要等於 神器數 × 等級上限（兩個方向都擋）', () => {
    const fewer = rows();
    fewer.pop();
    expect(errorsOf({ relics: fewer }).some(e => /規則 32\(p\).*蓋到總等級 600.*＝ 580/.test(e))).toBe(true);

    const shortTable = levels();
    (shortTable.critDamage as number[]).pop();
    expect(errorsOf({ relicLevels: shortTable }).some(e => /規則 32\(p\).*蓋到總等級 595/.test(e))).toBe(true);
  });
});

describe('規則 33：裂縫結晶的來源', () => {
  type Crystal = { pot: { tiers: Record<string, unknown>[]; repeatPoints: unknown; repeatReward: unknown }; pass: Record<string, unknown>[] } & Record<string, unknown>;
  const data = () => structuredClone(relicCrystal) as Crystal;
  const errorsOf = (over: Partial<typeof opts>) => validate(svg, { ...opts, ...over }).errors.filter(e => e.startsWith('規則 33'));

  it('正本通過', () => {
    expect(errorsOf({})).toEqual([]);
  });

  it('沒有資料檔時只警告', () => {
    const result = validate(svg, { ...opts, relicCrystal: null });
    expect(result.warnings.some(w => /規則 33: 沒有提供 data\/relic-crystal\.json/.test(w))).toBe(true);
    expect(result.errors.filter(e => e.startsWith('規則 33'))).toEqual([]);
  });

  it('(a) 外層形狀與未知欄位', () => {
    expect(errorsOf({ relicCrystal: [] }).some(e => /規則 33\(a\).*必須是/.test(e))).toBe(true);
    const typo = data();
    typo.passes = [];
    expect(errorsOf({ relicCrystal: typo }).some(e => /規則 33\(a\).*未知欄位 "passes"/.test(e))).toBe(true);
  });

  it('(b) 甕的一檔：種類沒登記、數量不是正整數都擋', () => {
    const kind = data();
    kind.pot.tiers[0]!.goods = 'gem';
    expect(errorsOf({ relicCrystal: kind }).some(e => /規則 33\(b\).*第 1 檔/.test(e))).toBe(true);
    const zero = data();
    zero.pot.tiers[1]!.amount = 0;
    expect(errorsOf({ relicCrystal: zero }).some(e => /規則 33\(b\).*第 2 檔/.test(e))).toBe(true);
  });

  it('(c) 門檻是累計：沒有嚴格遞增就擋', () => {
    const d = data();
    d.pot.tiers[2]!.points = d.pot.tiers[1]!.points;
    expect(errorsOf({ relicCrystal: d }).some(e => /規則 33\(c\).*第 3 檔.*累計門檻/.test(e))).toBe(true);
  });

  it('(d) 重複獎勵', () => {
    const d = data();
    d.pot.repeatPoints = 0;
    d.pot.repeatReward = { goods: 'crystal' };
    const errors = errorsOf({ relicCrystal: d });
    expect(errors.some(e => /規則 33\(d\).*repeatPoints/.test(e))).toBe(true);
    expect(errors.some(e => /規則 33\(d\).*repeatReward/.test(e))).toBe(true);
  });

  it('獎勵的 goods 必須是字串、不准有未知欄位（陣列會被轉型成鍵而矇混過去）', () => {
    const arr = data();
    arr.pot.tiers[0]!.goods = ['crystal'];
    expect(errorsOf({ relicCrystal: arr }).some(e => /規則 33\(b\).*第 1 檔/.test(e))).toBe(true);
    const typo = data();
    typo.pass[0]!.paid = { goods: 'crystal', amount: 3, amout: 5 };
    expect(errorsOf({ relicCrystal: typo }).some(e => /規則 33\(f\).*第 1 筆的 paid/.test(e))).toBe(true);
  });

  it('(e)(f) 通行證：任務句留著佔位、id 撞號、獎勵形狀不對', () => {
    const d = data();
    d.pass[1]!.mission = '抽取神器{0}次';
    d.pass[2]!.id = d.pass[0]!.id;
    d.pass[3]!.paid = { goods: 'crystal', amount: 1.5 };
    const errors = errorsOf({ relicCrystal: d });
    expect(errors.some(e => /規則 33\(e\).*第 2 筆的 mission/.test(e))).toBe(true);
    expect(errors.some(e => /規則 33\(e\).*第 3 筆.*撞號/.test(e))).toBe(true);
    expect(errors.some(e => /規則 33\(f\).*第 4 筆的 paid/.test(e))).toBe(true);
  });
});

describe('規則 34：賽季', () => {
  type Seasons = { unlockKills: unknown; eras: { id: string; name: string; period: Record<string, unknown> }[] } & Record<string, unknown>;
  const data = () => structuredClone(seasons) as Seasons;
  const errorsOf = (over: Partial<typeof opts>) => validate(svg, { ...opts, ...over }).errors.filter(e => e.startsWith('規則 34'));

  it('正本通過', () => {
    expect(errorsOf({})).toEqual([]);
  });

  it('沒有資料檔時只警告', () => {
    const result = validate(svg, { ...opts, seasons: null });
    expect(result.warnings.some(w => /規則 34: 沒有提供 data\/seasons\.json/.test(w))).toBe(true);
    expect(result.errors.filter(e => e.startsWith('規則 34'))).toEqual([]);
  });

  it('(a) 外層形狀', () => {
    expect(errorsOf({ seasons: { unlockKills: 650, eras: [] } }).some(e => /規則 34\(a\)/.test(e))).toBe(true);
    const d = data();
    d.unlockKills = '650';
    d.note = 'x';
    const errors = errorsOf({ seasons: d });
    expect(errors.some(e => /unlockKills.*正整數/.test(e))).toBe(true);
    expect(errors.some(e => /未知欄位 "note"/.test(e))).toBe(true);
  });

  it('(b) 名稱空白與 id 撞號', () => {
    const d = data();
    d.eras[0]!.name = ' ';
    d.eras[1]!.id = d.eras[0]!.id;
    const errors = errorsOf({ seasons: d });
    expect(errors.some(e => /規則 34\(b\).*第 1 季的 name/.test(e))).toBe(true);
    expect(errors.some(e => /規則 34\(b\).*第 2 季.*撞號/.test(e))).toBe(true);
  });

  it('(c) 檔期走共用檢查：少時區、假日期、只寫日期都擋', () => {
    const tz = data();
    delete tz.eras[0]!.period.tz;
    expect(errorsOf({ seasons: tz }).some(e => /規則 34\(c\).*period\.tz/.test(e))).toBe(true);
    const fake = data();
    fake.eras[0]!.period.finish = '2027-02-30 00:00';
    expect(errorsOf({ seasons: fake }).some(e => /規則 34\(c\).*period\.finish/.test(e))).toBe(true);
    const dateOnly = data();
    dateOnly.eras[0]!.period.begin = '2026-10-12';
    expect(errorsOf({ seasons: dateOnly }).some(e => /規則 34\(c\).*寫到時刻/.test(e))).toBe(true);
  });

  it('(b) id 是列的錨點：只收正整數字串', () => {
    const d = data();
    d.eras[1]!.id = '2 pre';
    expect(errorsOf({ seasons: d }).some(e => /規則 34\(b\).*第 2 季的 id/.test(e))).toBe(true);
  });

  it('(c) 賽季的 period 不能是 null，訊息不能說可以', () => {
    const d = data() as unknown as { eras: { period: unknown }[] };
    d.eras[0]!.period = null;
    const errors = errorsOf({ seasons: d });
    expect(errors.some(e => /規則 34\(c\).*第 1 季的 period 必須是 \{ begin, finish, tz \}/.test(e))).toBe(true);
    expect(errors.some(e => /null/.test(e))).toBe(false);
  });

  it('(e) 各季同一個時區（頁面只印一次時區、先後也是拿牆上時間比）', () => {
    const d = data();
    d.eras[1]!.period.tz = 'UTC+8';
    expect(errorsOf({ seasons: d }).some(e => /規則 34\(e\).*第 2 季.*UTC\+8.*UTC\+9/.test(e))).toBe(true);
  });

  it('(d) 賽季要由舊到新、不重疊', () => {
    const d = data();
    d.eras.reverse();
    expect(errorsOf({ seasons: d }).some(e => /規則 34\(d\).*第 2 季.*早於上一季/.test(e))).toBe(true);
  });

  it('規則 29(e) 仍由同一支檢查守（抽出共用實作後活動那邊沒有鬆掉）', () => {
    const list = structuredClone(events) as { period: Record<string, unknown> | null }[];
    const withPeriod = list.find(e => e.period !== null)!;
    withPeriod.period!.tz = 'KST';
    expect(validate(svg, { ...opts, events: list }).errors.some(e => /規則 29\(e\).*period\.tz/.test(e))).toBe(true);
  });
});

describe('規則 35：譯文', () => {
  const en = readLocales('data/locales')['en']!;
  const nodes = en.nodes as Record<string, Record<string, string>>;
  const kws = en.keywords as Record<string, Record<string, string>>;
  const statFile = en['dice-stats'] as { stats: Record<string, string>; notes: Record<string, string> };
  const statNames = statFile.stats;
  const withEn = (over: Partial<Record<LocaleFile, unknown>>, lang = 'en') =>
    validate(svg, { ...opts, locales: { [lang]: { ...structuredClone(en), ...over } } });
  const rune = Object.keys(nodeText).find(id => nodeText[id]!['type'] === '骰子符文')!;
  const zhTerm = Object.keys(JSON.parse(readFileSync('data/keywords.json', 'utf8')) as object)[0]!;

  describe('(f) tactics／boss／rift-shop.json', () => {
    const err35 = (name: 'tactics' | 'boss' | 'rift-shop', file: unknown) => withEn({ [name]: file }).errors.filter(e => /規則 35/.test(e));
    const real = (name: 'tactics' | 'boss' | 'rift-shop') => structuredClone(en[name]) as Record<string, Record<string, string>>;
    it('真實譯文通過（裂縫商店同名的三個階級不擋）；缺譯不報', () => {
      expect(withEn({}).errors.filter(e => /規則 35/.test(e))).toEqual([]);
      const rift = real('rift-shop');
      expect(new Set(Object.values(rift).map(r => r['name'])).size).toBeLessThan(Object.keys(rift).length);
      const { 1: _t, ...rest } = real('tactics');
      expect(err35('tactics', rest)).toEqual([]);
    });
    it('形狀不對、id 不存在會被擋', () => {
      expect(err35('boss', [])).toEqual([expect.stringMatching(/規則 35\(a\).*boss\.json/)]);
      expect(err35('boss', { ...real('boss'), 999: { name: 'X' } })).toEqual([expect.stringMatching(/規則 35\(f\).*boss\.json 的 999 不是/)]);
      expect(err35('rift-shop', { ...real('rift-shop'), 72: 'X' })).toEqual([expect.stringMatching(/規則 35\(f\).*72 必須是物件/)]);
    });
    it('欄位只准繁中那一筆有的文字欄：戰術只有合作文本時不准寫 versus，子選項是 name／text', () => {
      const t = real('tactics');
      const coopOnly = (JSON.parse(readFileSync('data/tactics.json', 'utf8')) as { id: string; versus?: string }[]).find(x => x.versus === undefined)!.id;
      expect(err35('tactics', { ...t, [coopOnly]: { ...t[coopOnly], versus: 'X' } })).toEqual([expect.stringMatching(new RegExp(`35\\(f\\).*${coopOnly} 有繁中那一筆沒有的欄位 "versus"`))]);
      expect(err35('tactics', { ...t, '69-1': { ...t['69-1'], effect: 'X' } })).toEqual([expect.stringMatching(/69-1 有繁中那一筆沒有的欄位 "effect"/)]);
      expect(err35('tactics', { ...t, 69: { ...t['69'], text: 'X' } })).toEqual([expect.stringMatching(/69 有繁中那一筆沒有的欄位 "text"/)]);
    });
    it('樣板殘留與查不到的 #{CODE} 會被擋', () => {
      const b = real('boss');
      expect(err35('boss', { ...b, 1: { name: 'Snake', effect: 'Summons {0}' } })).toEqual([expect.stringMatching(/35\(f\).*boss\.json 的 1 的 effect 留有樣板/)]);
      expect(err35('boss', { ...b, 1: { name: 'Snake', effect: 'Summons #{NOPE}' } })).toEqual([expect.stringMatching(/#\{NOPE\} 不是/)]);
      expect(err35('boss', { ...b, 1: { name: '' } })).toEqual([expect.stringMatching(/35\(f\).*的 name 必須是非空字串/)]);
    });
  });

  describe('(g) relics／relic-crystal／seasons.json', () => {
    type Name = 'relics' | 'relic-crystal' | 'seasons';
    const err35 = (name: Name, file: unknown) => withEn({ [name]: file }).errors.filter(e => /規則 35/.test(e));
    const real = (name: Name) => structuredClone(en[name]) as Record<string, Record<string, string | string[]>>;
    const twoValues = (relics as { id: string; valueLabels?: string[] }[]).find(r => r.valueLabels)!.id;
    it('真實譯文通過；缺譯不報', () => {
      for (const name of ['relics', 'relic-crystal', 'seasons'] as const) expect(Object.keys(real(name)).length, name).toBeGreaterThan(0);
      const { 1: _r, ...rest } = real('relics');
      expect(err35('relics', rest)).toEqual([]);
    });
    it('id 不存在會被擋：通行證是 pass[].id、賽季是 eras[].id', () => {
      expect(err35('relic-crystal', { ...real('relic-crystal'), 99: { mission: 'X' } })).toEqual([expect.stringMatching(/規則 35\(g\).*relic-crystal\.json 的 99 不是/)]);
      expect(err35('seasons', { ...real('seasons'), 99: { name: 'Season 99' } })).toEqual([expect.stringMatching(/規則 35\(g\).*seasons\.json 的 99 不是/)]);
    });
    it('效果的佔位集合要跟繁中一樣（{k} 是頁面代入的級數範圍，少一個就印不出數值）', () => {
      const r = real('relics');
      expect(err35('relics', { ...r, 1: { ...r['1'], effect: 'Starting SP +10%' } })).toEqual([expect.stringMatching(/35\(g\).*relics\.json 的 1 的 effect 佔位 （無） 跟繁中的 \{0\} 不一樣/)]);
      expect(err35('relics', { ...r, 1: { ...r['1'], effect: 'Starting SP +{0}% {1}' } })).toEqual([expect.stringMatching(/佔位 \{0\},\{1\} 跟繁中的 \{0\} /)]);
    });
    it('valueLabels 要跟繁中一樣長；單組數值的神器不准寫', () => {
      const r = real('relics');
      expect(err35('relics', { ...r, [twoValues]: { ...r[twoValues], valueLabels: ['Chance'] } })).toEqual([expect.stringMatching(/35\(g\).*valueLabels 要是跟繁中一樣長（2）/)]);
      expect(err35('relics', { ...r, 1: { ...r['1'], valueLabels: ['A'] } })).toEqual([expect.stringMatching(/35\(g\).*relics\.json 的 1 有繁中那一筆沒有的欄位 "valueLabels"/)]);
      expect(err35('relics', { ...r, [twoValues]: { ...r[twoValues], valueLabels: ['Chance', ''] } })).toEqual([expect.stringMatching(/valueLabels\[1\] 必須是非空字串/)]);
      expect(err35('relics', { ...r, [twoValues]: { ...r[twoValues], valueLabels: ['Chance', 'Chance'] } })).toEqual([expect.stringMatching(/35\(g\).*valueLabels 有重複的名稱/)]);
    });
    it('效果句 {k} 後面的單位要跟逐級表一致（表格的單位從繁中讀）', () => {
      const r = real('relics');
      const sec = (relics as { id: string; effect: string }[]).find(x => /\{0\}秒/.test(x.effect))!.id;
      expect(err35('relics', { ...r, [sec]: { ...r[sec], effect: 'Supporter Cooldown -{0}%' } })).toEqual([expect.stringMatching(new RegExp(`35\\(g\\).*relics\\.json 的 ${sec} 的 effect 裡 \\{0\\} 後面要接單位「s」`))]);
    });
  });

  describe('(h) rewards.json', () => {
    const err35 = (file: unknown) => withEn({ rewards: file }).errors.filter(e => /規則 35/.test(e));
    const real = () => structuredClone(en.rewards) as Record<string, Record<string, string>>;
    it('真實譯文通過；缺譯不報；沒有 rewards.json 時不看', () => {
      expect(err35(real())).toEqual([]);
      const { 'raid-normal': _m, ...rest } = real();
      expect(err35(rest)).toEqual([]);
      const noData = validate(svg, { ...opts, rewards: null, locales: { en: { ...structuredClone(en), rewards: { nope: { name: 'x' } } } } });
      expect(noData.errors.filter(e => /規則 35/.test(e))).toEqual([]);
    });
    it('id 不存在、欄位繁中沒有、形狀不對會被擋', () => {
      expect(err35([]).some(e => /35\(a\).*rewards\.json 必須是/.test(e))).toBe(true);
      expect(err35({ ...real(), 'no-such-id': { name: 'X' } }).some(e => /35\(h\).*no-such-id 不是/.test(e))).toBe(true);
      // 任務只有 name；門檻名稱只在模式上。
      expect(err35({ ...real(), 'journey-7day-task-5': { requirementLabel: 'X' } }).some(e => /35\(h\).*沒有的欄位 "requirementLabel"/.test(e))).toBe(true);
      expect(err35({ ...real(), 'raid-normal': 'Raid' }).some(e => /35\(h\).*raid-normal 必須是物件/.test(e))).toBe(true);
    });
    it('貨幣名稱：種類要是資料裡發的；圖的 alt 樣板要帶 {n}；不留樣板佔位', () => {
      const f = real();
      expect(err35({ ...f, currencies: { ...f['currencies'], solar: 'Solar Core' } }).some(e => /35\(h\).*solar 不是 data\/rewards\.json 發的貨幣/.test(e))).toBe(true);
      expect(err35({ ...f, 'arena-streak': { ...f['arena-streak'], tierAlt: 'piggy bank' } }).some(e => /35\(h\).*tierAlt 要是帶 \{n\}/.test(e))).toBe(true);
      expect(err35({ ...f, 'journey-7day-task-5': { name: 'Log in {0}' } }).some(e => /35\(h\).*name 是純文字/.test(e))).toBe(true);
      expect(err35({ ...f, 'journey-7day-task-5': { name: 'Log <b>in</b>' } }).some(e => /35\(h\).*留有樣板佔位或標籤/.test(e))).toBe(true);
      expect(err35({ ...f, currencies: { ...f['currencies'], gold: '' } }).some(e => /35\(h\).*gold 必須是非空字串/.test(e))).toBe(true);
      // 純文字：#{CODE} 與字母佔位不會被代入；繼承來的屬性名（toString）不算繁中有的欄位。
      expect(err35({ ...f, 'arena-streak': { ...f['arena-streak'], note: 'Uses #{FROZEN} dice' } }).some(e => /35\(h\).*note 是純文字/.test(e))).toBe(true);
      expect(err35({ ...f, 'journey-7day-task-5': { name: 'Win {n} games' } }).some(e => /35\(h\).*name 是純文字/.test(e))).toBe(true);
      expect(err35({ ...f, currencies: { ...f['currencies'], gold: '{n} Gold' } }).some(e => /35\(h\).*gold 是純文字/.test(e))).toBe(true);
      expect(err35({ ...f, 'raid-normal': { toString: 'Raid' } }).some(e => /35\(h\).*沒有的欄位 "toString"/.test(e))).toBe(true);
    });
  });

  describe('(i) offgame-effects.json', () => {
    const err35 = (file: unknown) => withEn({ 'offgame-effects': file }).errors.filter(e => /規則 35/.test(e));
    const real = () => structuredClone(en['offgame-effects']) as Record<string, Record<string, string>>;
    it('真實譯文通過；缺譯不報', () => {
      expect(err35(real())).toEqual([]);
      const { 1202: _t, ...rest } = real();
      expect(err35(rest)).toEqual([]);
    });
    it('繁中 offgame-effects.json 缺席或形狀不對時不看（讓規則 28 報，不報一串假錯）', () => {
      for (const og of [null, { effects: [] }]) {
        const r = validate(svg, { ...opts, offgameEffects: og, locales: { en: structuredClone(en) } });
        expect(r.errors.filter(e => /規則 35/.test(e)), JSON.stringify(og)).toEqual([]);
      }
    });
    it('template 裡的裸 # 會被擋（明細原樣印，# 會出現在畫面上）', () => {
      expect(err35({ ...real(), 1202: { template: '{V2}% chance to create {V} additional #Thorns' } }).some(e => /35\(i\).*template 是純文字/.test(e))).toBe(true);
    });
    it('鍵要是有 template 的節點、只准 template 欄位、{V}／{V2} 跟繁中一樣、純文字', () => {
      const f = real();
      expect(err35([]).some(e => /35\(a\).*offgame-effects\.json 必須是/.test(e))).toBe(true);
      // 1101 有局外效果但沒有 template（明細用節點描述）。
      expect(err35({ ...f, 1101: { template: 'X {V}' } }).some(e => /35\(i\).*1101 不是.*有 template 的節點/.test(e))).toBe(true);
      expect(err35({ ...f, 2204: { template: 'Min DMG {V}', name: 'X' } }).some(e => /35\(i\).*只能有 template/.test(e))).toBe(true);
      expect(err35({ ...f, 1202: { template: '{V}% chance' } }).some(e => /35\(i\).*佔位 V 跟繁中的 V,V2 不一樣/.test(e))).toBe(true);
      expect(err35({ ...f, 2204: { template: 'Min DMG {V} #{ELEMENT}' } }).some(e => /35\(i\).*template 是純文字/.test(e))).toBe(true);
      expect(err35({ ...f, 2204: { template: 'Min DMG {n}' } }).some(e => /35\(i\).*佔位/.test(e))).toBe(true);
      expect(err35({ ...f, 2204: { template: '' } }).some(e => /35\(i\).*非空字串/.test(e))).toBe(true);
    });
  });

  describe('(e) dice-stats.json', () => {
    const err35 = (stats: unknown, notes: unknown = statFile.notes) => withEn({ 'dice-stats': { stats, notes } }).errors.filter(e => /規則 35/.test(e));
    it('真實譯文通過；缺譯不報', () => {
      expect(err35(statNames)).toEqual([]);
      const { attack: _a, ...rest } = statNames;
      expect(err35(rest)).toEqual([]);
      const { D005: _n, ...restNotes } = statFile.notes;
      expect(err35(statNames, restNotes)).toEqual([]);
    });
    it('形狀不對、備註指到沒有 note 的骰子會被擋', () => {
      expect(withEn({ 'dice-stats': statNames }).errors.some(e => /規則 35\(a\).*dice-stats\.json/.test(e))).toBe(true);
      expect(err35(statNames, { ...statFile.notes, D000: 'x' }).some(e => e.includes('notes.D000'))).toBe(true);
    });
    it('數值名稱與備註不准寫 #{CODE}（卡片印純文字，不會展開成關鍵字）', () => {
      const code = Object.values(JSON.parse(readFileSync('data/keywords.json', 'utf8')) as Record<string, { code?: string }>).find(r => r.code)!.code!;
      expect(err35(statNames, { ...statFile.notes, D005: `No #{${code}}` }).some(e => /notes\.D005.*#\{/.test(e))).toBe(true);
      expect(err35({ ...statNames, attack: `ATK #{${code}}` }).some(e => /attack.*#\{/.test(e))).toBe(true);
    });
    it('鍵不是 dice-stats.json 用到的、譯名空白或帶 <br> 會被擋', () => {
      expect(err35({ ...statNames, nope_key: 'X' }).some(e => e.includes('nope_key'))).toBe(true);
      expect(err35({ ...statNames, attack: ' ' }).some(e => e.includes('attack') && e.includes('非空字串'))).toBe(true);
      expect(err35({ ...statNames, attack: 'Attack<br>Power' }).some(e => e.includes('樣板佔位或標籤'))).toBe(true);
    });
    it('同一顆骰子兩項譯成同一個名字會被擋', () => {
      expect(err35({ ...statNames, attackspeed: statNames['attack'] }).some(e => e.includes('D000') && e.includes('都譯成'))).toBe(true);
    });
  });

  it('缺譯不報錯也不警告（站台退回繁中；清單由 build-data 印）', () => {
    const { ['1001']: _drop, ...rest } = nodes;
    const { ACTIVATION: _k, ...restKw } = kws;
    const r = withEn({ nodes: rest, keywords: restKw });
    expect(r.errors).toEqual([]);
    expect(r.warnings).toEqual([]);
  });

  it.each([
    ['孤兒節點 id', { nodes: { ...nodes, '9999': { name: 'x' } } }, /35\(b\).*9999 不是 data\/nodes\.json/],
    ['未知欄位', { nodes: { ...nodes, '1001': { ...nodes['1001'], title: 'x' } } }, /35\(b\).*未知欄位 "title"/],
    ['空字串', { nodes: { ...nodes, '1001': { ...nodes['1001'], name: ' ' } } }, /35\(c\).*name 必須是非空字串/],
    ['殘留 {0}', { nodes: { ...nodes, '1001': { ...nodes['1001'], description: 'Deals {0}% DMG' } } }, /35\(c\).*留有樣板佔位/],
    ['殘留 <tag>', { nodes: { ...nodes, '1001': { ...nodes['1001'], description: 'Applies <tag>BURN</tag>' } } }, /35\(c\).*留有樣板佔位/],
    ['關鍵字 code 不存在', { nodes: { ...nodes, '1001': { ...nodes['1001'], description: 'Applies #{NOPE}' } } }, /35\(c\).*#\{NOPE\} 不是/],
    ['非骰子有覺醒', { nodes: { ...nodes, [rune]: { ...nodes[rune], awakening: 'x' } } }, /35\(b\).*不是骰子，不該有 awakening/],
    ['unlockNote 沒有對應的 note', { nodes: { ...nodes, [rune]: { ...nodes[rune], unlockNote: 'x' } } }, /35\(b\).*unlockNote 在 data\/unlock-exceptions\.json 沒有對應/],
    ['label 太寬（英文，寬度按 1 算）', { nodes: { ...nodes, '1001': { ...nodes['1001'], label: 'x'.repeat(41) } } }, /35\(c\).*label 太寬（寬度 41/],
    ['label 太寬（全形，寬度按 2 算）', { nodes: { ...nodes, '1001': { ...nodes['1001'], label: '字'.repeat(21) } } }, /35\(c\).*label 太寬（寬度 42/],
    ['沒寫 label 時名稱就是畫布標籤', { nodes: { ...nodes, [rune]: { name: 'x'.repeat(41) } } }, /35\(c\).*名稱（沒寫 label）太寬/],
    ['兩個關鍵字譯名相同', { keywords: { ...kws, ACTIVATION: { ...kws['ACTIVATION'], name: (kws['BURN'] as { name: string }).name } } }, /35\(d\).*跟 (BURN|ACTIVATION) 重複/],
    ['關鍵字譯名跟繁中詞同名', { keywords: { ...kws, BURN: { ...kws['BURN'], name: zhTerm } } }, /35\(d\).*跟 data\/keywords\.json 的繁中詞同名/],
    ['形狀不對', { nodes: [] }, /35\(a\).*nodes\.json 必須是/],
    ['關鍵字孤兒 code', { keywords: { ...kws, NOPE: { name: 'x' } } }, /35\(d\).*NOPE 不是/],
    ['關鍵字未知欄位', { keywords: { ...kws, BURN: { ...kws['BURN'], color: '#fff' } } }, /35\(d\).*未知欄位 "color"/],
    ['關鍵字解釋引用不存在的 code', { keywords: { ...kws, BURN: { ...kws['BURN'], desc: 'See #{NOPE}' } } }, /35\(d\).*#\{NOPE\} 不是/],
  ])('%s → 錯誤', (_name, over, re) => {
    const r = withEn(over);
    expect(r.errors.some(e => re.test(e)), r.errors.join('\n')).toBe(true);
  });

  it('資料夾名不是語言代碼 → 錯誤', () => {
    expect(withEn({}, 'english').errors.some(e => /35\(a\).*不是語言代碼/.test(e))).toBe(true);
  });
});
