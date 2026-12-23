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
  ['filter_turtle_clean','B000NGQZU0','semi_aquatic_small',true],
];
const collected = new Set(collectCatalog().products.map(p=>p.asin));
for(const [id,asin,key,search] of fixtures) {
  const p=ctx.products[id];
  assert.equal(p.asin,asin);
  assert.equal(p.affiliateUrl,'https://www.amazon.co.jp/dp/'+asin+'?tag=kamelife090e-22');
  assert.equal(ctx.isAmazonOfferPageMissing(p),asin!=='B000NGQZU0');
  assert.equal(ctx.isAmazonOfferOnHold(p),true);
  if(asin==='B000NGQZU0'){ assert.match(p.name,/25844/); assert.doesNotMatch(p.name,/10i/); assert.match(p.why,/日本向けの定格/); }
  assert.ok(collected.has(asin));
  const html=ctx.renderSkCard({cat:p.category,tier:'standard',product:p},'test',key);
  assert.match(html,/Amazon.{1,40}<\/span>/);
  assert.doesNotMatch(html,/data-provider="amazon"|amazon\.co\.jp\/dp\//);
  assert.equal(/search\.rakuten\.co\.jp/.test(html),search);
}
const food=ctx.products.food_aquatic_premium;
assert.match(ctx.renderSkCard({cat:food.category,tier:'standard',product:food},'test','semi_aquatic_small'),/data-provider="amazon"/);
console.log('PASS: five confirmed unavailable direct links suppressed, existing search lanes preserved, audit IDs retained; unrelated direct link remains');

// Exercise the real guide setup mounting path with the five exact product IDs.
for(const [id,asin,,search] of fixtures) {
  const box={hidden:true,innerHTML:'',getAttribute:()=> 'fixture',addEventListener(){}};
  const document={readyState:'complete',querySelectorAll:()=>[box]};
  const fixture={fixture:{categories:[{cat:'food',tier:'standard',need:'must'}],extras:[{productId:id,need:'must'}]}};
  const guide=vm.createContext({document,window:{},SETUP_SPECS:fixture,URLSearchParams});
  vm.runInContext(read('data/products.js')+'\n'+read('js/setup-products.js'),guide);
  assert.equal(box.hidden,false);
  assert.ok(box.innerHTML.includes('data-photo-product="'+id+'"'));
  assert.doesNotMatch(box.innerHTML,new RegExp('amazon\\.co\\.jp/dp/'+asin));
  assert.equal(/search\.rakuten\.co\.jp/.test(box.innerHTML),search);
}
const photoFallback=read('js/amazon-photo-fallback.js').match(/const approved = new Set\(\[([^\]]*)\]\)/)?.[1];
assert.ok(photoFallback);
for(const [,asin] of fixtures) assert.ok(!photoFallback.includes(asin));
console.log('PASS: actual guide product cards suppress the five held destinations; photo fallback cannot restore them');
