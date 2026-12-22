import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import { collectCatalog } from '../scripts/audit-asin.mjs';

const read = p => fs.readFileSync(new URL('../' + p, import.meta.url), 'utf8');
const ctx = vm.createContext({window:{location:{hostname:'kamelifeguide.com'}},document:{},URLSearchParams,console});
vm.runInContext(read('data/products.js')+'\n'+read('js/starter-kit.js')+'\nthis.products=PRODUCTS;',ctx);
const fixtures = [
  ['basking_hid_70w','B0858Y7XJX','tortoise_dry_large',true],
  ['thermometer_aqua','B09KLRGC1Y','semi_aquatic_small',true],
  ['enclosure_tortoise_120','B0CDLG5XF3','tortoise_dry_small',true],
  ['thermometer_wifi','B0CZ42FLXM','japanese_pond',false],
];
const collected = new Set(collectCatalog().products.map(p=>p.asin));
for(const [id,asin,key,search] of fixtures) {
  const p=ctx.products[id];
  assert.equal(p.asin,asin);
  assert.equal(p.affiliateUrl,'https://www.amazon.co.jp/dp/'+asin+'?tag=kamelife090e-22');
  assert.equal(ctx.isAmazonOfferPageMissing(p),true);
  assert.ok(collected.has(asin));
  const html=ctx.renderSkCard({cat:p.category,tier:'standard',product:p},'test',key);
  assert.match(html,/Amazon.{1,40}<\/span>/);
  assert.doesNotMatch(html,/data-provider="amazon"|amazon\.co\.jp\/dp\//);
  assert.equal(/search\.rakuten\.co\.jp/.test(html),search);
}
const food=ctx.products.food_aquatic_premium;
assert.match(ctx.renderSkCard({cat:food.category,tier:'standard',product:food},'test','semi_aquatic_small'),/data-provider="amazon"/);
console.log('PASS: four dead direct links suppressed, existing search lanes preserved, audit IDs retained; unrelated direct link remains');
