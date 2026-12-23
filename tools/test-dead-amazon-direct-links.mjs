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
// Exercise the actual published guide setup, not just a synthetic product extra.
const muskBox={hidden:true,innerHTML:'',getAttribute:()=> 'musk',addEventListener(){}};
const muskCtx=vm.createContext({document:{readyState:'complete',querySelectorAll:()=>[muskBox]},window:{},URLSearchParams});
vm.runInContext(['data/products.js','data/setup-specs.js','js/setup-products.js'].map(read).join('\n'),muskCtx);
assert.equal(muskBox.hidden,false);
const reptoOffer=muskBox.innerHTML.split('data-photo-product="filter_turtle_clean"')[1].split('</div></div>')[0];
assert.ok(reptoOffer.includes(ctx.products.filter_turtle_clean.why),'Japanese compatibility and seller warning must be beside the real guide offer');
assert.match(reptoOffer,/25844/);
assert.match(reptoOffer,/search\.rakuten\.co\.jp/);
assert.doesNotMatch(reptoOffer,/amazon\.co\.jp\/dp\/B000NGQZU0/);
assert.ok(muskBox.innerHTML.includes('data-retailer="amazon"'),'unrelated buyable product link remains');
assert.equal(muskBox.innerHTML.split(ctx.products.filter_turtle_clean.why).length,2,'only the affected offer gets the warning');
console.log('PASS: real musk guide shows the same compatibility warning beside the held offer and keeps other links');

const photoFallback=read('js/amazon-photo-fallback.js').match(/const approved = new Set\(\[([^\]]*)\]\)/)?.[1];
assert.ok(photoFallback);
for(const [,asin] of fixtures) assert.ok(!photoFallback.includes(asin));
console.log('PASS: actual guide product cards suppress the five held destinations; photo fallback cannot restore them');
