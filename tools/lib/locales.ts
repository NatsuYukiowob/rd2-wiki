// 譯文資料（`data/locales/<語言>/`）的讀取。validate CLI、build-data、測試共用這一支。
// 每個語言一個資料夾，裡面的檔名固定（LOCALE_FILES）；資料夾名就是語言代碼。
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

export const LOCALE_FILES = ['nodes', 'keywords', 'dice-stats', 'tactics', 'boss', 'rift-shop', 'relics', 'relic-crystal', 'seasons', 'rewards', 'offgame-effects'] as const;
export type LocaleFile = typeof LOCALE_FILES[number];
/** 語言代碼 → 檔名 → 解析後的內容（檔案不存在時是 `null`）。型別刻意 `unknown`：規則 35 要擋的就是形狀不對的。 */
export type LocaleData = Record<string, Record<LocaleFile, unknown>>;

/** 讀 `dir` 底下每個語言資料夾。JSON 壞掉時丟例外，訊息帶檔名（呼叫端各自決定怎麼報）。 */
export function readLocales(dir: string): LocaleData {
  if (!existsSync(dir)) return {};
  const out: LocaleData = {};
  for (const ent of readdirSync(dir, { withFileTypes: true })) {
    if (!ent.isDirectory()) continue;
    const files = {} as Record<LocaleFile, unknown>;
    for (const f of LOCALE_FILES) {
      const p = join(dir, ent.name, `${f}.json`);
      if (!existsSync(p)) { files[f] = null; continue; }
      try {
        files[f] = JSON.parse(readFileSync(p, 'utf8'));
      } catch (e) {
        throw new Error(`${p.replaceAll('\\', '/')} 不是合法的 JSON：${(e as Error).message}`);
      }
    }
    out[ent.name] = files;
  }
  return out;
}
