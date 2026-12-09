/**
 * 公開ページの費用の金額を data/cost-model.js の算出結果に同期する。
 *
 * 費用の数値はページごとに手で書かない。商品DBの価格が日次同期で変わっても、
 * トップ・診断・ガイド・ランキング・比較・種ページ・シミュレーターがずれないようにする。
 *
 *   node scripts/sync-cost-figures.mjs          … 差分があればページと台帳を書き換える
 *   node scripts/sync-cost-figures.mjs --check  … 差分があれば異常終了する（CI用）
 *
 * 仕組み: data/cost-figures.json に「いま公開ページに書かれている文字列」を保持し、
 * 算出値と違えば、その文字列を公開ページ全体で置換して台帳を更新する。
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';

const require = createRequire(import.meta.url);
const CM = require('../data/cost-model.js');
const LEDGER = 'data/cost-figures.json';

const ctx = { console };
vm.createContext(ctx);
vm.runInContext(readFileSync('data/products.js', 'utf8').replace(/'use strict';/, '') + ';this.__P=PRODUCTS;', ctx);
const PRODUCTS = ctx.__P;

const yen = n => '¥' + n.toLocaleString('ja-JP');

const SKIP_DIRS = /^(\.|node_modules|docs|tools|scripts|tests|images|css|js|data)$/;
function htmlFiles(dir = '.', out = []) {
  for (const e of readdirSync(dir, { withFileTypes: true })) {
    if (e.isDirectory()) { if (!SKIP_DIRS.test(e.name)) htmlFiles(dir + '/' + e.name, out); }
    else if (e.name.endsWith('.html')) out.push((dir + '/' + e.name).replace(/^\.\//, ''));
  }
  return out;
}

const ledger = JSON.parse(readFileSync(LEDGER, 'utf8'));
const check = process.argv.includes('--check');
const drift = [];
const edits = [];

for (const [key, rec] of Object.entries(ledger.models)) {
  const s = CM.summarizeModel(key, PRODUCTS, ledger.unitPriceYen);
  if (!s) { console.error('未知のモデル: ' + key); process.exit(1); }
  // 金額のすぐ横に、価格が分からず合計に入れていない用品の数を出す
  // （読者が「これで全部そろう金額」と読み違えないように、数字のすぐ隣に置く）
  const unp = s.unpricedItems.length ? `（ほか${s.unpricedItems.length}点は価格未確認）` : '';
  // サーモ制御機器を定格24時間連続で計上したモデルは、多めに見た金額であることを数値に添える
  const ub = s.upperBoundItems && s.upperBoundItems.length ? '（多めに見た金額）' : '';
  const want = { subtotal: yen(s.verifiedSubtotalYen) + unp, electricity: '約' + yen(s.monthlyElectricityYen) + ub };
  for (const field of ['subtotal', 'electricity']) {
    if (rec[field] !== want[field]) {
      drift.push(`${rec.label} ${field}: 台帳 ${rec[field]} → 算出 ${want[field]}`);
      edits.push({ key, field, from: rec[field], to: want[field], label: rec.label });
    }
  }
}

if (!drift.length) {
  console.log('費用の金額は正本と一致しています（' + Object.keys(ledger.models).length + 'モデル）。');
  process.exit(0);
}

if (check) {
  console.error('公開ページの費用が正本とずれています。`node scripts/sync-cost-figures.mjs` で同期してください。');
  drift.forEach(d => console.error('  - ' + d));
  process.exit(1);
}

const files = htmlFiles();
let touched = 0, replaced = 0;
for (const f of files) {
  let t = readFileSync(f, 'utf8'); const before = t;
  for (const e of edits) {
    // ラベルと組になっている金額だけを置換する（無関係な同額を巻き込まない）
    const pats = e.field === 'subtotal' ? [e.label + ' ' + e.from] : [e.from];
    for (const pat of pats) {
      if (!pat || !t.includes(pat)) continue;
      const to = pat.replace(e.from, e.to);
      const n = t.split(pat).length - 1;
      t = t.split(pat).join(to); replaced += n;
    }
    // 数字のみの表記（JSON-LD や本文の「17,054円」）
    const plain = s => s.replace(/¥([\d,]+)/, '$1円');
    const plainFrom = plain(e.from).replace(/^約/, '');
    const plainTo = plain(e.to).replace(/^約/, '');
    if (t.includes(plainFrom)) { const n = t.split(plainFrom).length - 1; t = t.split(plainFrom).join(plainTo); replaced += n; }
  }
  if (t !== before) { writeFileSync(f, t); touched++; }
}

for (const e of edits) ledger.models[e.key][e.field] = e.to;
writeFileSync(LEDGER, JSON.stringify(ledger, null, 2) + '\n');
console.log(`同期しました: ${touched} ファイル / ${replaced} 箇所`);
drift.forEach(d => console.log('  - ' + d));
