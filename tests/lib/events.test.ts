import { describe, expect, it } from 'vitest';
import { EVENT_ICON_KINDS, eventCellHtml, eventIcon } from '../../src/lib/events.js';
import { MYTHIC_CORES } from '../../src/lib/currency.js';
import events from '../../data/events.json';

describe('活動資料的貨幣圖', () => {
  it('中秋商店的種子與造型硬幣重用共用 registry，文字與交易條件不變', () => {
    const event = events.find(e => e.id === 'chuseok-2026')!;
    for (const [kind, text, price, limit] of [
      ['treeSeed', '骰子樹種子 1', '100', '2 次'],
      ['skinCoin', '造型硬幣 5', '10', '無限制'],
    ]) {
      const row = event.sections.flatMap(s => s.rows).find(r =>
        typeof r[0] === 'object' && r[0].text === text)!;
      expect(row).toEqual([{ icon: kind, text }, { icon: 'chuseokcoin', text: price }, limit]);
      expect(eventCellHtml(row[0]!)).toBe(`${eventIcon(kind!)}${text}`);
    }
  });
  it('裂縫大掃除的兌換所以屠戮印記計價，兩輪競賽分別給圖示與邊框', () => {
    const event = events.find(e => e.id === 'rift-sweep-2026')!;
    const rows = event.sections.flatMap(s => s.rows);
    expect(rows).toContainEqual([{ icon: 'extreme', text: '極限核心 100' }, { icon: 'riftsweepcoin', text: '300' }, '2 次']);
    expect(rows).toContainEqual(['第1名', '圖示「裂縫大掃除第1輪第1名」', '邊框「裂縫大掃除第2輪第1名」']);
    // 大掃除硬幣（ticket）是領來玩的、屠戮印記（coin）是玩出來去兌換的：兩者對調 validate 照樣綠。
    const section = (title: string) => event.sections.find(s => s.title === title)!.rows;
    expect(section('免費領取').map(r => r[1])).toEqual([
      { icon: 'riftsweepticket', text: '大掃除硬幣 1' },
      { icon: 'riftsweepticket', text: '大掃除硬幣 2' },
    ]);
    // 表的 Amount 是累計值（1/2/3/5/5），站上的「該檔獎勵」是逐檔差，對照遊戲內獎勵畫面。
    expect(section('大掃除')).toEqual([
      ['700m', { icon: 'riftsweepcoin', text: '屠戮印記 1' }, { icon: 'riftsweepcoin', text: '1' }],
      ['1,500m', { icon: 'riftsweepcoin', text: '屠戮印記 1' }, { icon: 'riftsweepcoin', text: '2' }],
      ['2,500m', { icon: 'riftsweepcoin', text: '屠戮印記 1' }, { icon: 'riftsweepcoin', text: '3' }],
      ['3,500m', { icon: 'riftsweepcoin', text: '屠戮印記 2' }, { icon: 'riftsweepcoin', text: '5' }],
      ['5,000m', '圖示「今日掃除王」', { icon: 'riftsweepcoin', text: '5' }],
    ]);
    expect(section('機率資訊')).toEqual([['x1', '49%'], ['x1.2', '30%'], ['x1.5', '20%'], ['x5', '1%']]);
  });

  it('神祕挖掘的通行證兩軌照實機截圖：裂縫結晶、無限冶煉核心、金幣不對調；所需經驗是逐級值', () => {
    const event = events.find(e => e.id === 'mystery-dig-2026')!;
    const section = (title: string) => event.sections.find(s => s.title === title)!.rows;
    const gold = (n: string) => ({ icon: 'gold', text: `金幣 ${n}` });
    const tm = (n: string) => ({ icon: 'transmute', text: `無限冶煉核心 ${n}` });
    const rc = (n: string) => ({ icon: 'relicCrystal', text: `裂縫結晶 ${n}` });
    // 截圖 Lv.1 進度 100/110：Exp 是「升到這一級要的經驗」，不是累計。
    expect(section('活動通行證')).toEqual([
      ['Lv.1', '100', gold('5,000'), gold('10,000')],
      ['Lv.2', '110', gold('5,000'), tm('50')],
      ['Lv.3', '120', rc('1'), rc('2')],
      ['Lv.4', '120', tm('10'), tm('50')],
      ['Lv.5', '130', rc('1'), rc('3')],
      ['Lv.6', '140', gold('10,000'), '表情符號'],
      ['Lv.7', '150', tm('20'), tm('100')],
      ['Lv.8', '150', gold('10,000'), '圖示「神祕十字鎬」'],
      ['Lv.9', '150', tm('20'), rc('5')],
      ['Lv.10', '150', rc('3'), rc('10')],
    ]);
    expect(section('寶物')).toEqual([['2×2', '1 個', '80'], ['2×1', '1 個', '15'], ['1×2', '1 個', '15']]);
    const pickaxe = { icon: 'mysterypickaxe', text: '神祕十字鎬 2' };
    expect(section('活動任務')).toHaveLength(9);
    for (const r of section('活動任務')) expect(r[1]).toEqual(pickaxe);
    expect(section('免費領取')).toEqual([['觀看廣告', { icon: 'mysterypickaxe', text: '神祕十字鎬 1' }, '1 次']]);
  });

  it('探索賓果的兌換所以古代印記計價，最終獎勵是超越核心三選一的純文字格', () => {
    const event = events.find(e => e.id === 'exploration-bingo-2026')!;
    const rows = event.sections.flatMap(s => s.rows);
    const core = rows.find(r => typeof r[0] === 'object' && r[0].text === '極限核心 500')!;
    expect(core).toEqual([{ icon: 'extreme', text: '極限核心 500' }, { icon: 'explorationcoin', text: '500' }, '1 次']);
    expect(rows).toContainEqual(['15 次', '太陽核心／齒輪二階核心／極限核心 三選一 300']);
  });

  it('幸運盒馬戲團的通行證整表、盤面分組與倍率同倍；任務九條全是幸運票券 2', () => {
    const event = events.find(e => e.id === 'lucky-box-2026')!;
    const section = (title: string) => event.sections.find(s => s.title === title)!.rows;
    const gold = (n: string) => ({ icon: 'gold', text: `金幣 ${n}` });
    const tm = (n: string) => ({ icon: 'transmute', text: `無限冶煉核心 ${n}` });
    const rc = (n: string) => ({ icon: 'relicCrystal', text: `裂縫結晶 ${n}` });
    const ticket = (n: string) => ({ icon: 'luckyticket', text: `幸運票券 ${n}` });

    // 表的 Begin 是 00:00 只印日期；Finish 是不含的那一刻，印前一分鐘。
    expect(event.period).toEqual({ begin: '2026-12-04', finish: '2026-12-10 23:59', tz: 'UTC+9' });
    // 表的 Color 有 Blue，遊戲畫面是紫色：note 寫紫，不寫藍。
    expect(event.sections.find(s => s.title === '盤面')!.note).toBe('盤面共 24 格，紅、黃、綠、紫四色各 6 格。');
    // 盤面 24 格：數字 1/2/5/10 各 4 格、X2 4 格、紅利 4 格（表的 Color 有 Blue，站上寫紫）。
    expect(section('盤面')).toEqual([
      ['1', '4', '獲得 1 經驗'],
      ['2', '4', '獲得 2 經驗'],
      ['5', '4', '獲得 5 經驗'],
      ['10', '4', '獲得 10 經驗'],
      ['X2', '4', '下一次獲得的經驗變為 2 倍'],
      ['紅利', '4', '所有格子的經驗變為 5'],
    ]);
    // SpinMultiples 1|3|5：消耗的票券與獲得的經驗同倍。
    expect(section('轉動倍率')).toEqual([['X1', '1 張', '1 倍'], ['X3', '3 張', '3 倍'], ['X5', '5 張', '5 倍']]);
    // Lv.8 的高級獎勵是 PROFILE_ICON 113（profile_icon_CHEONG_EVENT_name，有 zh-tw 名稱）；
    // Lv.6 的高級獎勵是 EMOJI 17（emoji_CHEONG_EVENT_name，沒有 zh-tw 名稱）→ 只剩類型詞。
    expect(section('活動通行證')).toEqual([
      ['Lv.1', '250', gold('5,000'), gold('10,000')],
      ['Lv.2', '330', gold('5,000'), tm('50')],
      ['Lv.3', '380', rc('1'), rc('2')],
      ['Lv.4', '420', tm('10'), tm('50')],
      ['Lv.5', '460', rc('1'), rc('3')],
      ['Lv.6', '490', gold('10,000'), '表情符號'],
      ['Lv.7', '520', tm('20'), tm('100')],
      ['Lv.8', '550', gold('10,000'), '圖示「幸運盒馬戲團」'],
      ['Lv.9', '570', tm('20'), rc('5')],
      ['Lv.10', '600', rc('3'), rc('10')],
      // 表的 Level 0＝遊戲內最底下的「10+」重複獎勵，只有高級軌。
      ['10+', '480', '—', gold('5,000')],
    ]);
    expect(section('活動任務').map(r => r[0])).toEqual([
      '登入1次', '遊玩合作戰1次', '遊玩合作戰3次', '狩獵SP魔像30次', '使用1000金幣',
      '製作神器1次', '升級覺醒之甕3次', '骰盤完賽2次', '紅利骰盤1次',
    ]);
    for (const r of section('活動任務')) expect(r[1]).toEqual(ticket('2'));
    expect(section('免費領取')).toEqual([['觀看廣告', ticket('1'), '1 次']]);
  });

  it('幸運盒馬戲團用的是「幸運票券」，不是名字很像的「幸運骰子票券」', () => {
    // 兩種東西在遊戲裡不相干：luckyDiceTicket 是 rewards 頁那份，活動裡的是 GOODS 1023。
    const event = events.find(e => e.id === 'lucky-box-2026')!;
    const icons = [...event.currencies.map(c => c.kind)];
    for (const cell of event.sections.flatMap(s => s.rows).flat()) {
      if (typeof cell !== 'string') icons.push(cell.icon);
    }
    // 集合相等已排除 luckyDiceTicket；位置另由上一條的整表 toEqual 守。
    expect(new Set(icons)).toEqual(new Set(['luckyticket', 'gold', 'transmute', 'relicCrystal']));
  });

  it('里克的研究所的通行證整表、九條任務全是里克的電池 3；檔期照表', () => {
    const event = events.find(e => e.id === 'rick-lab-2026')!;
    const section = (title: string) => event.sections.find(s => s.title === title)!.rows;
    const gold = (n: string) => ({ icon: 'gold', text: `金幣 ${n}` });
    const tm = (n: string) => ({ icon: 'transmute', text: `無限冶煉核心 ${n}` });
    const rc = (n: string) => ({ icon: 'relicCrystal', text: `裂縫結晶 ${n}` });
    const battery = (n: string) => ({ icon: 'rickbattery', text: `里克的電池 ${n}` });

    // 表 Begin 2026-12-11 00:00+09:00 只印日期；Finish 12-18 00:00 是不含的那一刻，印前一分鐘。
    expect(event.period).toEqual({ begin: '2026-12-11', finish: '2026-12-17 23:59', tz: 'UTC+9' });
    // Lv.8 的高級獎勵是 PROFILE_ICON 114（profile_icon_RICK_EVENT_name）；
    // Lv.6 是 EMOJI 18（emoji_RICK_EVENT_name 沒有 zh-tw）→ 只剩類型詞。Lv.0 時遊戲顯示 0/200＝逐級。
    expect(section('活動通行證')).toEqual([
      ['Lv.1', '200', gold('5,000'), gold('10,000')],
      ['Lv.2', '400', gold('5,000'), tm('50')],
      ['Lv.3', '700', rc('1'), rc('2')],
      ['Lv.4', '900', tm('10'), tm('50')],
      ['Lv.5', '1,000', rc('1'), rc('3')],
      ['Lv.6', '1,100', gold('10,000'), '表情符號'],
      ['Lv.7', '1,200', tm('20'), tm('100')],
      ['Lv.8', '1,300', gold('10,000'), '圖示「里克的研究所」'],
      ['Lv.9', '1,500', tm('20'), rc('5')],
      ['Lv.10', '1,700', rc('3'), rc('10')],
      ['10+', '1,000', '—', gold('5,000')],
    ]);
    expect(section('活動任務').map(r => r[0])).toEqual([
      '登入1次', '遊玩合作戰1次', '遊玩合作戰3次', '狩獵SP魔像30次', '使用1000金幣',
      '製作神器1次', '升級覺醒之甕3次', '遊玩活動5次', '連接5個以上超越齒輪硬幣1次',
    ]);
    for (const r of section('活動任務')) expect(r[1]).toEqual(battery('3'));
    expect(section('免費領取')).toEqual([['觀看廣告', battery('1'), '1 次']]);
    expect(event.currencies.map(c => c.kind)).toEqual(['rickbattery']);
  });

  it('里克的研究所的硬幣機率照權重、連接計分兩軌不對調', () => {
    const event = events.find(e => e.id === 'rick-lab-2026')!;
    const section = (title: string) => event.sections.find(s => s.title === title)!;
    // CoinTable 權重 2100／950／800／150／100（合計 4100）。
    expect(section('硬幣').rows.map(r => r.slice(0, 2))).toEqual([
      ['空白硬幣', '51.2%'], ['齒輪硬幣', '23.2%'], ['超越齒輪硬幣', '19.5%'], ['小丑硬幣', '3.7%'], ['成長硬幣', '2.4%'],
    ]);
    expect(section('硬幣').note).toBe('每次遊玩掉落 41 枚硬幣。');
    // 成長硬幣的算法沒確認（結算圖 13×3＝39 但兩顆都沒連到）：只寫倍率並明說未確認。
    expect(section('硬幣').rows[4]![2]).toBe('倍率有 ×2／×3／×5，會讓 XP 加倍；實際怎麼套用還沒確認。');
    // LinkScoreArr 索引＋1＝連接數；單顆 0 不列。齒輪 13 格、超越齒輪 11 格，超過的印「—」。
    expect(section('連接計分').rows).toEqual([
      ['2 個', '1', '5'], ['3 個', '2', '10'], ['4 個', '3', '15'], ['5 個', '5', '20'],
      ['6 個', '10', '30'], ['7 個', '15', '40'], ['8 個', '20', '50'], ['9 個', '30', '100'],
      ['10 個', '40', '300'], ['11 個', '50', '500'], ['12 個', '75', '—'], ['13 個', '100', '—'],
    ]);
    expect(event.sections.map(s => s.title)).toEqual(['硬幣', '連接計分', '活動通行證', '活動任務', '免費領取']);
    // 結算圖 13（5＋5＋3）× 3 ＝ 39：計分 note 要交代倍率，不然跟截圖的 39 對不起來。
    expect(section('連接計分').note).toContain('乘上成長硬幣帶來的倍率');
    // 摘要照 ⓘ 畫面 guide_01～04 的順序（{0}/{1} 換成 3 小時、3 張；晃動 2 次）。
    expect(event.summary).toBe(
      '獲得票券來幫助里克進行研究！票券每3小時補充，最多可持有3張。連接的齒輪越多，獲得的XP就越多。盡可能多多連接吧！'
      + '進行晃動來連接更多齒輪吧！每次掉落時，將增加2次晃動次數。每次完成里克的研究時，可獲得獎勵。',
    );
  });

  it('魯道夫快遞的通行證整表、飛行倍數機率、九條任務全是雪橇搭乘券 2；檔期從 1.2.4 上線算', () => {
    const event = events.find(e => e.id === 'rudolph-express-2026')!;
    const section = (title: string) => event.sections.find(s => s.title === title)!.rows;
    const gold = (n: string) => ({ icon: 'gold', text: `金幣 ${n}` });
    const tm = (n: string) => ({ icon: 'panic', text: `大恐慌核心 ${n}` });
    const rc = (n: string) => ({ icon: 'relicCrystal', text: `裂縫結晶 ${n}` });
    const ticket = (n: string) => ({ icon: 'flightticket', text: `雪橇搭乘券 ${n}` });

    // 表 Begin 2026-12-18 00:00+09:00 早於 1.2.4 上線（1.2.3 客戶端沒有這場的表）→ 開始照公告的更新時間 10:30 UTC+8；
    // Finish 12-26 00:00 是不含的那一刻，印前一分鐘。
    expect(event.period).toEqual({ begin: '2026-12-18 11:30', finish: '2026-12-25 23:59', tz: 'UTC+9' });
    // Lv.2 的免費獎勵是 PROFILE_BANNER 114（profile_banner_CHRISTMAS_EVENT_name，有 zh-tw 名稱 → 直接印名稱）；
    // Lv.8 的高級獎勵是 PROFILE_ICON 115（profile_icon_CHRISTMAS_EVENT_name）；
    // Lv.6 的高級獎勵是 EMOJI 19（emoji_CHRISTMAS_EVENT_name 沒有 zh-tw）→ 只剩類型詞「表情符號」。
    expect(section('活動通行證')).toEqual([
      ['Lv.1', '350', gold('5,000'), gold('10,000')],
      ['Lv.2', '500', '魯道夫快遞橫幅', tm('50')],
      ['Lv.3', '600', rc('1'), rc('2')],
      ['Lv.4', '700', tm('20'), tm('50')],
      ['Lv.5', '800', rc('1'), rc('3')],
      ['Lv.6', '900', gold('10,000'), '表情符號'],
      ['Lv.7', '950', tm('30'), tm('100')],
      ['Lv.8', '1,050', gold('10,000'), '圖示「魯道夫快遞」'],
      ['Lv.9', '1,100', tm('50'), rc('5')],
      ['Lv.10', '1,150', rc('3'), rc('10')],
      // 表的 Level 0＝遊戲內最底下的「10+」重複獎勵，只有高級軌。
      ['10+', '800', '—', gold('5,000')],
    ]);
    // MultiplierTable 的 Rate 加總 10000；起點是上一列的 MaxMultiplier（第一列用 MinMultiplier）。
    expect(section('飛行倍數')).toEqual([
      ['×5～×10', '40%'],
      ['×10～×20', '30%'],
      ['×20～×50', '20%'],
      ['×50～×100', '10%'],
    ]);
    expect(section('活動任務')).toEqual([
      ['登入1次', ticket('2')],
      ['遊玩合作戰1次', ticket('2')],
      ['遊玩合作戰3次', ticket('2')],
      ['狩獵SP魔像30次', ticket('2')],
      ['使用1000金幣', ticket('2')],
      ['製作神器1次', ticket('2')],
      ['升級覺醒之甕1次', ticket('2')],
      ['雪橇出發5次', ticket('2')],
      ['確保×10以上1次', ticket('2')],
    ]);
    expect(event.currencies.map(c => c.kind)).toEqual(['flightticket']);
  });

  it('魯道夫快遞的摘要照 ⓘ 畫面 guide_01～04 接；倍數 note 明說機率套用方式還沒確認', () => {
    const event = events.find(e => e.id === 'rudolph-express-2026')!;
    expect(event.summary).toBe(
      '完成任務獲得搭乘券，坐上雪橇出發。飛得越遠，倍數越高。在飛行結束前，確保禮物吧！按照確保的倍數獲得XP。累積XP，可獲得活動通行證獎勵。',
    );
    expect(event.sections.find(s => s.title === '飛行倍數')!.note).toBe(
      '每次出發可使用 1 張或 3 張搭乘券，從 ×5 起飛。沒有在飛行結束前確保禮物時，每張搭乘券獲得 20 XP。倍數區間的機率怎麼套用、確保後的 XP 怎麼換算還沒確認。',
    );
  });

  it('魯道夫快遞的雪橇搭乘券格用 flightticket 圖、大恐慌核心格用 panic 圖', () => {
    const event = events.find(e => e.id === 'rudolph-express-2026')!;
    const cells = event.sections.flatMap(s => s.rows).flat();
    const textOf = (c: (typeof cells)[number]) => (typeof c === 'string' ? c : c.text);
    // 兩種貨幣的格子都存在，否則下面兩條在空轉。
    expect(cells.filter(c => textOf(c).startsWith('大恐慌核心')).length, '應有大恐慌核心格').toBeGreaterThan(0);
    expect(cells.filter(c => textOf(c).startsWith('雪橇搭乘券')).length, '應有雪橇搭乘券格').toBeGreaterThan(0);
    for (const cell of cells) {
      if (textOf(cell).startsWith('大恐慌核心')) expect(cell).toMatchObject({ icon: 'panic' });
      if (textOf(cell).startsWith('雪橇搭乘券')) expect(cell).toMatchObject({ icon: 'flightticket' });
    }
  });

  it('聖誕兌換券的券碼、時段、獎勵與大恐慌核心門檻照官方公告（UTC+8 換成 UTC+9）', () => {
    const event = events.find(e => e.id === 'xmas-coupon-2026')!;
    const section = (title: string) => event.sections.find(s => s.title === title)!;
    expect(event.period).toEqual({ begin: '2026-12-25', finish: '2026-12-29 11:59', tz: 'UTC+9' });
    expect(section('聖誕兌換券').rows).toEqual([
      ['XMAS2026', '12/25 12:00 ～ 12/26 11:59', { icon: 'treeSeed', text: '骰子樹種子 1' }, '—'],
      ['BOXINGDAY', '12/26 12:00 ～ 12/27 11:59', { icon: 'arenaTicket', text: '競技場入場券 10' }, '—'],
      ['YEAREND2026', '12/27 12:00 ～ 12/28 11:59', { icon: 'arenaTicket', text: '競技場入場券 5' }, { icon: 'coopTicket', text: '合作戰入場券 5' }],
      ['HOLIDAY26', '12/28 12:00 ～ 12/29 11:59', { icon: 'relicCrystal', text: '裂縫結晶 3' }, '—'],
    ]);
    expect(section('登入獎勵').rows).toEqual([['12/25 09:00 ～ 12/26 08:59', { icon: 'flightticket', text: '雪橇搭乘券 5' }]]);
    const panic = section('大恐慌超越登場紀念活動');
    expect(panic.note).toContain('2026-12-25 00:00 ～ 2026-12-28 23:59（UTC+9）');
    expect(panic.rows).toEqual([[1, 10, 10], [3, 15, 25], [5, 25, 50], [7, 50, 100], [10, 100, 200]].map(
      ([n, amount, total]) => [`${n} 次`, { icon: 'panic', text: `大恐慌核心 ${amount}` }, `${total}`],
    ));
  });

  it('固定登記的貨幣與每一種超越核心都在合法清單裡', () => {
    // 清單只有一份（`CURRENCY_ICON_KINDS` ＋ `MYTHIC_CORES`）——這條守的是「有人又複製了
    // 第二份」：新登記一種超越核心卻沒進這裡的話，資料檔用它就會驗證失敗而畫面沒問題。
    expect(EVENT_ICON_KINDS).toContain('gold');
    expect(EVENT_ICON_KINDS).toContain('chuseokcoin');
    for (const def of MYTHIC_CORES) expect(EVENT_ICON_KINDS).toContain(def.kind);
  });

  it('每一種合法的 kind 都產得出圖，路徑都在 /currency/ 底下', () => {
    for (const kind of EVENT_ICON_KINDS) {
      expect(eventIcon(kind)).toMatch(/^<img class="currency-icon" src="\/currency\/[\w-]+\.png"/);
    }
  });

  it('未登記的 kind 直接丟，不會安靜地產出一張破圖', () => {
    expect(() => eventIcon('mooncake')).toThrow(/未登記的貨幣圖種類/);
  });

  it('純文字的格子只做 escape，不會被當成 HTML', () => {
    expect(eventCellHtml('造型硬幣 10')).toBe('造型硬幣 10');
    expect(eventCellHtml('<b>x</b>')).toBe('&lt;b&gt;x&lt;/b&gt;');
  });

  it('帶圖的格子是「圖 ＋ 文字」，文字同樣 escape', () => {
    const html = eventCellHtml({ icon: 'gold', text: '金幣 500' });
    expect(html).toBe(`${eventIcon('gold')}金幣 500`);
    expect(eventCellHtml({ icon: 'gold', text: '<i>' })).toBe(`${eventIcon('gold')}&lt;i&gt;`);
  });
});
