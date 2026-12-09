import {reviewedHeaterRecords,allowedTurtleKit,reviewedHeaterCatalog} from './reviewed-turtle-heater-scope.mjs';
import {applyReviewedAmazonHolds,applyCommittedRakutenSync,applyReviewedShrimpCopy} from './commerce-identity-baseline.mjs';
import './test-shared-products-round3.mjs';
import './test-equipment-route-consistency.mjs';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
const cwd=fileURLToPath(new URL('../',import.meta.url));
const read=p=>fs.readFileSync(new URL('../'+p,import.meta.url),'utf8').replace(/\r\n/g,'\n');
const base=p=>execFileSync('git',['-C',cwd,'show','6b1ac588:'+p],{encoding:'utf8'}).replace(/\r\n/g,'\n');
function context(reader){const c=vm.createContext({console,window:{},document:{}});const h=reader('shindan/index.html');const a=h.indexOf('function resolveEquipmentKey('),b=h.indexOf('\n}',a);vm.runInContext((reader===base?reviewedHeaterCatalog(reader('data/products.js')):reader('data/products.js'))+'\n'+reader('js/starter-kit.js')+'\n'+reader('shindan/species.js')+'\n'+h.slice(a,b+2)+';this.species=SPECIES;this.products=PRODUCTS;',c);return c;}
const old=context(base),now=context(read),plain=x=>JSON.parse(JSON.stringify(x));
applyReviewedAmazonHolds(old.products,now.products);
applyReviewedShrimpCopy(old.products,now.products);
applyCommittedRakutenSync(old.products,now.products,cwd);
reviewedHeaterRecords(old.products);

const stripped=p=>{const o=plain(p);delete o.why;return o;};
assert.deepEqual(Object.keys(now.products),Object.keys(old.products));
for(const id of Object.keys(old.products)){assert.deepEqual(stripped(now.products[id]),stripped(old.products[id]),id);if(!['substrate_grassland_mix','thermometer_dual_probe','food_tortoise_gel','supplement_multivitamin'].includes(id))assert.equal(now.products[id].why,old.products[id].why,id);}
const js=read('js/starter-kit.js');assert.ok(!js.includes('SK_SPECIES_PRODUCT_HOLDS'));assert.ok(!js.includes('getHeldKitItems'));
let count=0;
for(const [route,list] of Object.entries(now.species).filter(([r])=>r!=='all'))for(let i=0;i<list.length;i++)for(const r of [route,'all'])for(const tier of ['budget','standard','premium']){
 const sp=list[i],prior=old.species[route][i];assert.equal(sp.name,prior.name);
 const key=now.resolveEquipmentKey(r,sp);assert.equal(key,old.resolveEquipmentKey(route,prior));
 const a=now.generateKitByTier(key,tier,sp.slug),b=allowedTurtleKit(old.generateKitByTier(key,tier));
 const clean=arr=>plain(arr).map(x=>({...x,product:stripped(x.product)}));assert.deepEqual(clean(a),clean(b),sp.name+' '+r+' '+tier);
 assert.deepEqual(plain(now.calcBundlePriceRange(a)),plain(old.calcBundlePriceRange(b)));
 const html=now.renderStarterKitHtmlV2(key,{...sp,equipmentKey:key});
 assert.equal(html.includes('sk-home-conditions'),sp.slug==='home-hinge-back-tortoise');count++;
}
assert.equal(count,714);
const home=read('species/home-hinge-back-tortoise.html');
assert.ok(home.includes("slug: 'home-hinge-back-tortoise'"));
assert.ok(/var spV2 = \{[\s\S]*?slug:\s*sp.slug/.test(read('shindan/index.html')));
const jsons=[...home.matchAll(/<script[^>]*type="application\/ld\+json"[^>]*>([\s\S]*?)<\/script>/g)].map(m=>JSON.parse(m[1]));
const faq=jsons.flatMap(j=>j['@graph']||[j]).find(j=>j['@type']==='FAQPage');assert.ok(faq);
const visible=[...home.matchAll(/<div class="faq-body">([\s\S]*?)<\/div>/g)].map(m=>m[1].replace(/<[^>]*>/g,''));
assert.deepEqual(visible,faq.mainEntity.map(x=>x.acceptedAnswer.text));
assert.ok(!home.includes('夏場の高温は問題ない'));assert.ok(!home.includes('25℃以下）は危険'));
assert.equal(now.renderHomeEquipmentNote({slug:'russian-tortoise',name:'ロシアリクガメ'}),'');
assert.ok(now.renderHomeEquipmentNote({name:'ホームセオレガメ'}).includes('袋数'));
// Mount actual implementation with an inert DOM; capture GA in memory, no network.
function mountEvents(c,key){const events=[];const root={style:{},innerHTML:'',querySelectorAll(){return [];},querySelector(){return null;}};c.document={getElementById(){return root;}};c.gtag=(...args)=>events.push(plain(args));c.mountStarterKit({name:'ホームセオレガメ',slug:'home-hinge-back-tortoise',equipmentKey:key},'test',{sourcePage:'diagnosis'});return events;}
for(const key of ['tortoise_dry_small','tortoise_forest'])assert.deepEqual(mountEvents(now,key),mountEvents(old,key));
console.log('PASS: 119 species x native/all x 3 tiers (714), native selections preserved; all normalized to native; product records unchanged except separately tested why and exact committed Rakuten-feed fields, Home note only, FAQ matched, actual mount GA unchanged, no exclusion.');
// Quick Facts: retain Home copy; other species differ only by the reviewed cost/CTA wording.
// Use the reviewed safe shortlist in the old renderer before comparing the copy.
const priorPick=old.generateKitByTier;
old.generateKitByTier=(...args)=>allowedTurtleKit(priorPick(...args));
vm.runInContext(base('js/quick-facts.js'),old);
vm.runInContext(read('js/quick-facts.js'),now);
let qfCount=0;
for(const [route,list] of Object.entries(now.species).filter(([r])=>r!=='all'))for(const sp of list)for(const r of [route,'all']){
 const opts={...sp,equipmentKey:now.resolveEquipmentKey(r,sp)};
 const before=old.renderQuickFacts(opts),after=now.renderQuickFacts(opts);
 const stickyBefore=old.renderStickyCTA(opts),stickyAfter=now.renderStickyCTA(opts);
 if(sp.name==='ホームセオレガメ'){
  assert.ok(after.includes('森林性リクガメ（湿った床・水場）'));
  assert.ok(after.includes('低価格帯の候補合計'));
  assert.ok(after.includes('床材・水場の清掃で変わる'));
  assert.ok(after.includes('用品の比較候補と選び方を見る'));
  assert.ok(!after.includes('この亀を今日から飼えるセット'));
  assert.ok(stickyAfter.includes('用品の比較候補と選び方を見る'));
  assert.equal(after.match(/<span class="qf-cost">([\s\S]*?)<\/span>/)?.[1],before.match(/<span class="qf-cost">([\s\S]*?)<\/span>/)?.[1]);
 }else{
  const expected=before.replace('初期費用目安','低価格帯の候補合計')
    .replace('機材セット合計（目安）','価格未掲載の商品・別売器具などは含みません')
    .replace('この亀を今日から飼えるセットを見る →','飼育セットガイドを見る →');
  const stickyExpected=stickyBefore.replace('はじめての方向けに全部選んだ飼育セットを見る','飼育セットガイドを見る')
    .replace('はじめての方向け飼育セットを見る','飼育セットガイドを見る');
  assert.equal(after,expected,sp.name+' Quick Facts');
  assert.equal(stickyAfter,stickyExpected,sp.name+' sticky CTA');qfCount++;
 }
}
assert.equal(qfCount,236);
console.log('PASS: Quick Facts and sticky CTA differ only by approved wording for other 118 species x 2 routes; Home labels and cost text preserved.');
