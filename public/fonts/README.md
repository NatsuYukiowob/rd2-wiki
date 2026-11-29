# Manrope（拉丁 subset）

`manrope-latin-500-800.woff2` — 12.7 KB。掛在 `--font-num` 的位置（`.meta`／`.stat-v`／`.game-id`／
`.nav-updated` 等「數字與代號」），中文一律不走它（沒有中文字，會自動退回 `--font`）。

**自架不連 Google Fonts**：站台目前零第三方連線，不為了一個數字字型破例。

## 這個檔是怎麼來的

上游是 Google Fonts 供應的 Manrope 拉丁 subset（可變字體，wght 200–800，約 24 KB）。
兩道加工壓到 12.7 KB：

```sh
UA="Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/120.0.0.0 Safari/537.36"
curl -A "$UA" "https://fonts.googleapis.com/css2?family=Manrope:wght@500;600;700;800&display=swap"
# → 取 /* latin */ 區段的 .woff2（四個字重指向同一個可變字體檔）

pip install fonttools brotli
fonttools varLib.instancer manrope-latin.woff2 wght=500:800 -o inst.ttf
pyftsubset inst.ttf --output-file=manrope-latin-500-800.woff2 --flavor=woff2 \
  --unicodes="U+0020-007E,U+00B7,U+00D7,U+2013-2014,U+2018-201D,U+2026,U+00A0" \
  --layout-features='kern,tnum,liga,rvrn' --no-hinting
```

⚠️ **`pyftsubset` 對來源沒有的碼位靜靜跳過**：加碼位之後要回頭驗 cmap（上游沒有 `U+2192` →
與 `U+201B` ‛，這兩個字會逐字退回 `--font`）。
⚠️ **`--layout-features` 不要留空**：留空會把 `kern` 與 `tnum` 一起砍掉。Manrope 的預設數字是
**比例寬**（`1` 比 `0` 窄三成多），沒有 `tnum` 的話 `tabular-nums` 完全不會生效。
⚠️ **要上下對齊的數字得自己寫 `font-variant-numeric: tabular-nums`**：掛上 `--font-num` 不會自動等寬。
⚠️ `tnum` 不保證數字等寬：Chromium 把前進寬度四捨五入到整數像素。不要拿「換一天寬度不變」當斷言。

## 授權

SIL Open Font License 1.1，全文見 `OFL.txt`（上游 `google/fonts` 的 `ofl/manrope/OFL.txt`）。
OFL 要求散布字型時附上授權，所以 `OFL.txt` 跟 `.woff2` 一起進 `public/`。
