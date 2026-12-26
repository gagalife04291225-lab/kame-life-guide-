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
 * 小計はモデル別の既知掲載箇所を検証し、原文に対する一回の編集で同期する。
 * 電気代の変更は同額の別モデルがあるため、掲載箇所の個別確認が必要。
 */
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import { planSubtotals } from './cost-subtotal-slots.mjs';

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
const wanted = {};

for (const [key, rec] of Object.entries(ledger.models)) {
  const s = CM.summarizeModel(key, PRODUCTS, ledger.unitPriceYen);
  if (!s) { console.error('未知のモデル: ' + key); process.exit(1); }
  // 金額のすぐ横に、価格が分からず合計に入れていない用品の数を出す
  // （読者が「これで全部そろう金額」と読み違えないように、数字のすぐ隣に置く）
  const unp = s.unpricedItems.length ? `（ほか${s.unpricedItems.length}点は価格未確認）` : '';
  // サーモ制御機器を定格24時間連続で計上したモデルは、多めに見た金額であることを数値に添える
  const ub = s.upperBoundItems && s.upperBoundItems.length ? '（多めに見た金額）' : '';
  const want = { subtotal: yen(s.verifiedSubtotalYen) + unp, electricity: '約' + yen(s.monthlyElectricityYen) + ub };
  wanted[key] = want;
  for (const field of ['subtotal', 'electricity']) {
    if (rec[field] !== want[field]) {
      drift.push(`${rec.label} ${field}: 台帳 ${rec[field]} → 算出 ${want[field]}`);
      edits.push({ key, field, from: rec[field], to: want[field], label: rec.label });
    }
  }
}


// Always inspect static HTML, even when the ledger already agrees.
const files = new Map(htmlFiles().map(f => [f, readFileSync(f, 'utf8')]));
let plan;
try {
  plan = planSubtotals(files, ledger.models, wanted);
} catch (error) {
  console.error('小計の掲載箇所を確認してください: ' + error.message);
  process.exit(1);
}
const numSlots = [...plan.locations.values()].reduce((sum, n) => sum + n, 0);
if (!drift.length && !plan.changes.size) {
  console.log('費用台帳と小計の掲載箇所は正本と一致（' + Object.keys(ledger.models).length + 'モデル / ' + numSlots + '箇所）。');
  process.exit(0);
}
for (const d of drift) console.error('  - ' + d);
for (const [file, change] of plan.changes) console.error('  - ' + file + ': 小計 ' + change.edits.length + '箇所');
if (check) process.exit(1);
if (edits.some(e => e.field !== 'subtotal')) {
  console.error('電気代の変更にはモデル別の掲載箇所の確認が必要です。書き込みは行いません。');
  process.exit(1);
}
// Planning completed for every file before any write. Never rewrite a
// non-target amount just because it happens to match a subtotal.
let replaced = 0;
for (const [file, change] of plan.changes) {
  writeFileSync(file, change.text);
  replaced += change.edits.length;
}
for (const e of edits) ledger.models[e.key][e.field] = e.to;
if (edits.length) writeFileSync(LEDGER, JSON.stringify(ledger, null, 2) + '\n');
console.log(`同期しました: ${plan.changes.size} ファイル / ${replaced} 箇所`);
