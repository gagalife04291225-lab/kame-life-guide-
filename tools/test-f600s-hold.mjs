import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { collectCatalog } from '../scripts/audit-asin.mjs';

const read = name => fs.readFileSync(new URL('../' + name, import.meta.url), 'utf8');
const page = read('cage-best10.html');
const asin = 'B07DJFGVBY';
const heading = 'コトブキ レグラスフラット F-600S（標準型・高さ36cm）';
const card = page.slice(page.indexOf('aria-label="掲載番号 15"'), page.indexOf('<section class="closing">'));
assert.ok(card.includes('<h3>' + heading + '</h3>'));
assert.ok(card.includes('data-photo-heading="' + heading + '"'));
assert.match(card, /外寸60×30×36cm/);
assert.match(card, /高さ23cmのF-600S-LOWは別型番/);
assert.doesNotMatch(card, /浅型・低水位対応|実現した浅型水槽/);
const hold = card.match(/<a[^>]+data-asin="B07DJFGVBY"[^>]*>Amazonは型番確認中<\/a>/)[0];
assert.doesNotMatch(hold, /\shref=/);
assert.match(hold, /data-amazon-hold="true"/);
assert.match(hold, /aria-disabled="true"/);
assert.ok(collectCatalog().products.some(p => p.asin === asin), 'ASIN remains in catalog audit');

const script = [...page.matchAll(/<script>([\s\S]*?)<\/script>/g)]
  .map(m => m[1]).find(s => s.includes('var btns = document.querySelectorAll'));
assert.ok(script);
function button(id, held) {
  const attrs = new Map([['data-asin', id]]);
  const classes = new Set();
  return {
    attrs, classes, dataset: held ? {amazonHold:'true'} : {},
    getAttribute: name => attrs.get(name) || null,
    setAttribute: (name, val) => attrs.set(name,val),
    removeAttribute: name => attrs.delete(name),
    classList: {add: name => classes.add(name)},
    set href(value) { attrs.set('href',value); },
    get href() { return attrs.get('href'); }
  };
}
const blocked = button(asin,true);
const controls = [...page.matchAll(/class="amazon-btn"[^>]*data-asin="([A-Z0-9]{10})"/g)].map(m=>button(m[1],false));
assert.ok(controls.length >= 14);
const rakuten = [];
const item = {querySelector(selector) {
  if(selector==='h3') return {textContent:heading};
  if(selector==='.btn-area') return {appendChild:btn=>rakuten.push(btn)};
  return null;
}};
const document = {querySelectorAll: selector => selector.startsWith('.amazon-btn') ? [blocked,...controls] : [item],createElement:()=>({})};
vm.runInNewContext(script,{document,encodeURIComponent});
assert.equal(blocked.href,undefined);
assert.equal(blocked.attrs.get('aria-disabled'),'true');
assert.ok(blocked.classes.has('disabled'));
for (const live of controls) assert.equal(live.href,'https://www.amazon.co.jp/dp/'+live.attrs.get('data-asin')+'/?tag=kamelife090e-22');
assert.equal(rakuten.length,1);
assert.equal(decodeURIComponent(rakuten[0].href),'https://search.rakuten.co.jp/search/mall/コトブキ レグラスフラット F-600S');
const photos=vm.runInNewContext(read('js/reviewed-product-photos.js').replace('export const','const')+'; reviewedPhotos');
const examples=vm.runInNewContext(read('js/category-photo-examples.js').replace('export const','const')+'; categoryPhotos');
for(const p of [photos[asin], examples.kotobuki_leglass_flat_f600s]){
  assert.equal(p.label,heading);
  assert.equal(p.itemCode,'plantstech:10000789');
  assert.equal(new URL(p.link).searchParams.get('pc'),'https://item.rakuten.co.jp/plantstech/13707/');
}
assert.equal(photos[asin].image,examples.kotobuki_leglass_flat_f600s.image);
assert.equal(photos[asin].link,examples.kotobuki_leglass_flat_f600s.link);
console.log('PASS: F-600S standard vs LOW, held Amazon and retained catalog ID, '+controls.length+' unaffected direct Amazon links, same Rakuten search and two exact photo aliases.');
