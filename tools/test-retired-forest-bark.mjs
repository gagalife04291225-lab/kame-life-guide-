import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const comparison = read('substrate-best10.html');
const review = read('substrate-review.html');
for (const page of [comparison, review]) {
  assert.doesNotMatch(page, /B07PGZN9CF|(?:href|data-href)="[^"]*フォレストバーク/);
}
assert.match(comparison, /フォレストバーク 8.8L（旧製品）[\s\S]*?メーカー出荷終了/);
assert.equal((review.match(/床材 比較候補9点/g) || []).length, 2);
for (const group of review.matchAll(/床材 比較候補9点<\/h2>\s*<div class="rank-list">([\s\S]+?)(?=<h2>|<div class="amazon-cta">)/g)) {
  assert.equal((group[1].match(/class="rank-list-item"/g) || []).length, 9);
}
console.log('Retired forest bark: official notice plus removed shopping links across two static listings.');
