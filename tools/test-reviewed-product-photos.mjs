import assert from 'node:assert/strict';
import fs from 'node:fs';
import vm from 'node:vm';

const read = path => fs.readFileSync(new URL('../' + path, import.meta.url), 'utf8').replace(/^\uFEFF/, '');
const products = vm.runInNewContext(read('data/products.js') + '; PRODUCTS');
const photos = vm.runInNewContext(read('js/reviewed-product-photos.js').replace('export const', 'const') + '; reviewedPhotos');
const evidence = ['seller-review.jsonl','seller-review-followup.jsonl'].flatMap(file =>
  read('docs/qa/product-photos-20261207/' + file).trim().split('\n').map(line => JSON.parse(line)));
evidence.push(...read('docs/qa/product-photo-gaps-20261207/seller-review.jsonl').trim().split('\n').map(line => JSON.parse(line)));
const examples = vm.runInNewContext(read('js/category-photo-examples.js').replace('export const', 'const') + '; categoryPhotos');
for (const [asin, photo] of Object.entries({...photos, ...examples})) {
  if (!examples[asin]) assert.match(asin, /^[A-Z0-9]{10}$/);
  const link = new URL(photo.link);
  assert.equal(link.origin, 'https://hb.afl.rakuten.co.jp');
  const item = new URL(link.searchParams.get('pc'));
  assert.equal(item.origin, 'https://item.rakuten.co.jp');
  assert.equal(item.pathname.split('/')[1], photo.itemCode.split(':')[0]);
  assert.ok(['https://thumbnail.image.rakuten.co.jp','https://image.rakuten.co.jp'].includes(new URL(photo.image).origin));
  assert.ok(evidence.some(e => e.asin === asin && e.sku === photo.itemCode && e.source === item.href), asin);
  if (photo.productId) {
    const p = products[photo.productId];
    assert.equal(p.name, photo.masterName);
    if (examples[asin]) assert.equal(p.id,asin);
    else assert.equal(p.asin, asin);
    assert.ok(!p.rakutenIdentityHold);
  }
}
assert.ok(!photos.B00CB8KY78 && !photos.B00167XQLG, '商品識別を保留した旧リンク');
// 2026-12-22: merchant title says 50W but its JAN 4934743004949 is the 35W set.
assert.notEqual(photos.B0858Y7XJX?.itemCode, 'koiootani:10027652', 'Hold ambiguous Solarium 50W photo pending exact kit verification');
assert.ok(!Object.values(photos).some(p => p.itemCode === 'koiootani:10027652'));
console.log(Object.keys(photos).length + ' reviewed product/photo/destination pairs passed');
