import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';
import {HELD_HEATERS} from './reviewed-turtle-heater-scope.mjs';
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8');
const profiles=['semi_aquatic_small','semi_aquatic_medium','fully_aquatic','japanese_pond'];
const tiers=['budget','standard','premium'];
const box={hidden:true,innerHTML:'',getAttribute:()=> 'sample',addEventListener(){}};
const document={readyState:'complete',querySelectorAll:()=>[box]};
const c=vm.createContext({console,window:{},document});
vm.runInContext(read('data/products.js')+'\n'+read('js/starter-kit.js')+'\nthis.catalog=PRODUCTS;this.picksMap=EQUIPMENT_MAP;',c);
for(const key of profiles){
 const layout=c.renderStarterKitHtmlV2(key,{equipmentKey:key});
 assert.match(layout,/魚専用の製品はこのセットに含みません/);
 assert.match(layout,/飼育開始にかかる総額ではありません/);
 for(const tier of tiers){
  assert.equal(c.getTierProduct(key,'heating',tier),null,key+' '+tier);
  assert.ok(!c.generateKitByTier(key,tier).some(x=>x.cat==='heating'),key+' '+tier);
 }
 for(const id of HELD_HEATERS){
  assert.equal(c.catalog[id].turtleReferenceOnly,true,id);
  assert.ok(c.catalog[id].affiliateUrl.includes(c.catalog[id].asin),id+' audit identity kept');
  assert.equal(c.renderSkCard({product:c.catalog[id],tier:'standard',cat:'heating'},'test',key),'',id+' render guard');
  assert.ok(!layout.includes(id)&&!layout.includes(c.catalog[id].asin),id);
 }
}
assert.ok(c.getTierProduct('tortoise_forest','heating','standard'));
assert.ok(c.getProductsByCategory('heating').every(p=>!HELD_HEATERS.has(p.id)));
assert.equal(c.picksMap.semi_aquatic_medium.filter.premium,'filter_canister_premium');
// Simulate accidental reintroduction into an aquatic profile and a guide extra.
c.picksMap.semi_aquatic_small.heating.standard='heater_gex_heatnavi_160';
assert.equal(c.getTierProduct('semi_aquatic_small','heating','standard'),null);
c.SETUP_SPECS={sample:{equipmentKey:'semi_aquatic_small',categories:[{cat:'heating',need:'must',tier:'standard'}],
extras:[{productId:'heater_gex_heatnavi_160',need:'optional',note:'unsafe extra should not render'}]}};
vm.runInContext(read('js/setup-products.js'),c);
assert.match(box.innerHTML,/観賞魚専用のヒーターは候補にしていません/);
assert.doesNotMatch(box.innerHTML,/heater_gex_heatnavi_160|B01FI29HW6|unsafe extra/);
console.log('PASS: 4 profiles x 3 tiers; purchase rows, fallback, computed costs and accidental reintroduction guards; unaffected terrestrial and filter products remain.');
