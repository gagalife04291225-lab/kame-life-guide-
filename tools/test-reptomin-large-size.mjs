import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import { test } from 'node:test';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8');
const context = vm.createContext({ window: {}, document: {}, console });
vm.runInContext(read('data/products.js') + '\n' + read('js/starter-kit.js') + '\nthis.products=PRODUCTS;this.keys=Object.keys(EQUIPMENT_MAP);', context);
const id='food_aquatic_premium';
const groups=['semi_aquatic_small','semi_aquatic_medium','fully_aquatic','japanese_pond'];
const product = context.products[id];
const offer='https://www.amazon.co.jp/dp/B0F31WW4Q2?tag=kamelife090e-22';

test('exact existing food name and manufacturer size guidance stay next to the same purchase offer', () => {
  assert.equal(product.name, 'テトラ レプトミン 大粒200g');
  assert.equal(product.why, '甲長10cm以上の水棲ガメに適した成体向けフード。10cm未満は甲長や口の大きさに合った粒を選びましょう。');
  assert.equal(product.asin,'B0F31WW4Q2');
  assert.equal(product.priceRange,'¥500–1,200');
  assert.equal(product.affiliateUrl,offer);
  assert.equal(product.rakutenSearchTerm,'レプトミン テトラ 亀 餌');
});
for (const group of groups) for (const tier of ['standard','premium']) {
  test(`${group}/${tier}: recommended card carries the exact size guidance and offer`, () => {
    const food=context.generateKitByTier(group,tier).find(x=>x.cat==='food');
    assert.equal(food.product.id,id);
    const html=context.renderSkCard(food,'fixture',group);
    assert.ok(html.includes(product.name));
    assert.ok(html.includes(product.why));
    assert.ok(html.includes(`href="${offer}"`));
    assert.ok(html.includes('data-product-id="'+id+'"'));
  });
}
test('budget and unrelated dry/forest groups do not acquire the Large product', () => {
  for (const key of context.keys) for (const tier of ['budget','standard','premium']) {
    const ids=context.generateKitByTier(key,tier).map(x=>x.product.id);
    assert.equal(ids.includes(id),groups.includes(key)&&tier!=='budget',`${key}/${tier}`);
  }
});
