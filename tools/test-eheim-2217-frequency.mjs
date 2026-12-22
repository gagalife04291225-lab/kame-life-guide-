import { applyReviewedChecklistCopy } from './reviewed-checklist-copy.mjs';
import {reviewedAquaticNote} from './reviewed-turtle-heater-scope.mjs';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import vm from 'node:vm';

const root = new URL('../', import.meta.url);
const data = process.argv[2] ? fs.readFileSync(process.argv[2], 'utf8') : fs.readFileSync(new URL('data/products.js', root), 'utf8');
const script = process.argv[3] ? fs.readFileSync(process.argv[3], 'utf8') : fs.readFileSync(new URL('js/starter-kit.js', root), 'utf8');
function load(code) {
  const ctx = vm.createContext({window: {location: {hostname:'localhost', pathname:'/shindan/', search:''}}, URLSearchParams});
  vm.runInContext(data + '\n' + code + '\nthis.products = PRODUCTS;',ctx);
  return ctx;
}
const product = 'filter_canister_premium';
const direct = 'https://item.rakuten.co.jp/chanet/182873/';
const issued60Sha = 'de6d862a38c65f46c4e81fab82e866186b0d922bf3fd168bb198afca50069b48';
const exact60 = markup => markup.match(/<a [^>]*aria-label="EHEIM クラシック 2217 60Hz用を楽天市場で見る"[^>]*>/)?.[0];
const c = load(script);
const kits = ['semi_aquatic_medium','fully_aquatic'];
for (const [key,tier] of [[kits[0],'premium'],[kits[1],'standard']]) {
  const html = c.renderStarterKitHtmlV2(key,{});
  assert.equal(html.split('60Hz用を楽天で見る').length,2,key);
  assert.ok(html.indexOf('50Hz用を楽天で見る') < html.indexOf('60Hz用を楽天で見る'));
  assert.match(html,/aria-label="EHEIM クラシック 2217 60Hz用を楽天市場で見る"/);
  assert.ok(html.includes('Amazonで周波数を確認'));
  const p = c.products[product];
  const card = c.renderSkCard({product:p,cat:'filter',tier},'test',key);
  assert.ok(card.includes(p.affiliateUrl)); assert.ok(card.includes(p.rakutenUrl));
  const a60 = exact60(card);
  assert.ok(a60);
  const issued = a60.match(/ href="([^"]+)"/)[1].replaceAll('&amp;','&');
  assert.equal(createHash('sha256').update(issued).digest('hex'),issued60Sha,'official URL retained exactly');
  const destination = new URL(issued);
  assert.equal(destination.hostname,'hb.afl.rakuten.co.jp');
  assert.equal(destination.searchParams.get('pc'),direct);
  assert.equal(destination.searchParams.get('link_type'),'hybrid_url');
  assert.match(a60,/rel="noopener noreferrer sponsored"/);
  assert.match(a60,/data-provider="rakuten" data-mode="affiliate"/);
  assert.equal(a60.match(/ data-click-url="([^"]+)"/)[1].replaceAll('&amp;','&'),issued);
  assert.doesNotMatch(card, /<a class="sk-card-media"/);
  assert.match(card, /<div class="sk-card-media"/);
  const inverted = c.renderSkCard({product:{...p,rakutenUrl:p.rakutenUrl.replace('45560','00000')},cat:'filter',tier},'test',key);
  assert.doesNotMatch(inverted,/50Hz用を楽天で見る/); assert.ok(exact60(inverted));
  const pending = c.renderSkCard({product:{...p,rakutenStatus:'pending'},cat:'filter',tier},'test',key);
  assert.doesNotMatch(pending,/50Hz用を楽天で見る/); assert.ok(exact60(pending));
}
const prev = load(execFileSync('git',['show','743842d643cb463b5acc58881a5ec444f048ea4f:js/starter-kit.js'],{cwd:root,encoding:'utf8'}));
// Historical render comparison excludes the four later page-not-found holds.
// test-dead-amazon-direct-links.mjs exercises the live policy and unaffected links.
const actualPageMissing = c.isAmazonOfferPageMissing;
c.isAmazonOfferPageMissing = () => false;
for (const key of ['semi_aquatic_small','japanese_pond','tortoise_dry_small','tortoise_forest','box_turtle']) {
  assert.equal(reviewedAquaticNote(c.renderStarterKitHtmlV2(key,{})),applyReviewedChecklistCopy(prev.renderStarterKitHtmlV2(key,{})),key);
}
c.isAmazonOfferPageMissing = actualPageMissing;
assert.doesNotMatch(script,/data-sk-direct|dataset\.skDirect/);
console.log('PASS: 2 kits select exact 50Hz + 60Hz, affiliate links unchanged; mismatched or pending Rakuten stays neutral; 5 unrelated kit renders identical.');
