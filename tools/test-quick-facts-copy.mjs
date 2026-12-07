import {applyReviewedWaterSpaceText} from './shared-water-space-baseline.mjs';
import { reviewedMarshTurtleOrigin } from './reviewed-marsh-turtle-origin.mjs';
import { applyCommittedRakutenSync, RAKUTEN_FEED_KEYS, reviewedEheim2217Text, reviewedInkbirdText, reviewedShrimpText } from './commerce-identity-baseline.mjs';
import { fileURLToPath } from 'node:url';
import fs from 'node:fs';
import vm from 'node:vm';
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
const root=new URL('../',import.meta.url), base='5c2b665555dc513072b7385f66786bc49f5ac154';
const read=p=>fs.readFileSync(new URL(p,root),'utf8').replace(/\r\n/g,'\n');
const old=p=>execFileSync('git',['show',base+':'+p],{cwd:root,encoding:'utf8'}).replace(/\r\n/g,'\n');
function context(qf){let c=vm.createContext({console,window:{},document:{}});vm.runInContext(read('data/products.js')+'\n'+read('js/starter-kit.js')+'\n'+qf,c);return c;}
const before=context(old('js/quick-facts.js')),after=context(read('js/quick-facts.js'));
const opts={equipmentKey:'semi_aquatic_small',name:'ミシシッピニオイガメ',difficulty:'入門'};
const html=after.renderQuickFacts({...opts,monthlyCostReference:true});
assert.match(html,/低価格帯の候補合計/); assert.match(html,/¥10,300〜¥24,000/);
assert.match(html,/価格未掲載の商品・別売器具などは含みません/);
assert.match(html,/<a href="#starter-kit-root">下の飼育セットガイドで確認<\/a>/);
assert.ok(!html.includes('¥1,000〜2,500'));
assert.ok(!html.includes('今日から'));assert.ok(!after.renderStickyCTA(opts).includes('全部選んだ'));
assert.match(read('species/musk-turtle.html'),/mountQuickFacts\(\{ monthlyCostReference: true,/);
assert.equal((read('species/musk-turtle.html').match(/monthlyCostReference/g)||[]).length,1);
for(const key of Object.keys(after.QF_MONTHLY)){
 assert.equal(after.QF_MONTHLY[key],before.QF_MONTHLY[key]);
 const o={equipmentKey:key,name:'別の種',difficulty:'中級'};
 assert.deepEqual([...after.renderQuickFacts(o).matchAll(/<span class="qf-cost">(.*?)<\/span>/g)].map(m=>m[1]),[...before.renderQuickFacts(o).matchAll(/<span class="qf-cost">(.*?)<\/span>/g)].map(m=>m[1]));
}
const home={equipmentKey:'tortoise_forest',name:'ホームセオレガメ'};
assert.equal(after.renderQuickFacts(home),before.renderQuickFacts(home));
assert.equal(after.renderStickyCTA(home),before.renderStickyCTA(home));
// Keep exact text outside fields owned by the trusted Rakuten generator.
const withoutFeed = source => source.replace(
 new RegExp('^    (?:' + RAKUTEN_FEED_KEYS.join('|') + '): [^\\r\\n]+,\\r?\\n', 'gm'), '');
const productObjects = source => JSON.parse(JSON.stringify(vm.runInNewContext(source+'\nPRODUCTS;')));
const historicalProducts = old('data/products.js'), currentProducts = read('data/products.js');
assert.equal(withoutFeed(currentProducts), withoutFeed(reviewedEheim2217Text(reviewedInkbirdText(reviewedShrimpText(historicalProducts)))), 'product data outside Rakuten feed fields unchanged');
applyCommittedRakutenSync(productObjects(historicalProducts), productObjects(currentProducts), fileURLToPath(root));
const reviewed2217Kit = [
  ["function renderSkCardMedia(p) {", "function renderSkCardMedia(p, disableLink) {"],
  ["  if (p.rakutenStatus === 'available' && p.rakutenUrl) {", "  if (!disableLink && p.rakutenStatus === 'available' && p.rakutenUrl) {"],
  ["    renderSkCardMedia(p) +", "    renderSkCardMedia(p, eheim2217) +"],
  ["  var amazonCtaText = 'Amazonで在庫・価格を見る →';", "  var eheim2217 = p.id === 'filter_canister_premium' && item.cat === 'filter' &&\n    ((equipmentKey === 'semi_aquatic_medium' && item.tier === 'premium') ||\n     (equipmentKey === 'fully_aquatic' && item.tier === 'standard'));\n  var amazonCtaText = eheim2217 ? 'Amazonで周波数を確認 →' : 'Amazonで在庫・価格を見る →';"],
  ["  if (showRakuten) {\n    // CASE A:", "  if (showRakuten) {\n    var isEheimRakuten50 = eheim2217 && p.rakutenItemCode === 'chanet:10034011' &&\n      p.rakutenUrl.indexOf('pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fchanet%2F45560%2F&') !== -1;\n    // CASE A:"],
  ["      ' aria-label=\"' + p.name + 'を楽天市場で見る\"' +", "      ' aria-label=\"' + p.name + (isEheimRakuten50 ? ' 50Hz用' : '') + 'を楽天市場で見る\"' +"],
  ["      ' data-click-url=\"' + p.rakutenUrl + '\">楽天で価格・ポイントを見る →</a>';", "      ' data-click-url=\"' + p.rakutenUrl + '\">' +\n      (isEheimRakuten50 ? '50Hz用を楽天で見る →' : '楽天で価格・ポイントを見る →') + '</a>';"],
  ["  var btn = amazonBtn + rakutenBtn;", "  // 60Hz (2217410): reviewed retailer listing, not an affiliate URL.\n  var eheimRakuten60 = eheim2217\n    ? '<a class=\"sk-card-btn sk-card-btn--rakuten\" data-sk-direct=\"1\"' +\n      ' href=\"https://item.rakuten.co.jp/chanet/182873/\" target=\"_blank\" rel=\"noopener noreferrer\"' +\n      ' aria-label=\"EHEIM クラシック 2217 60Hz用を楽天市場で見る\">60Hz用を楽天で見る →</a>'\n    : '';\n  var btn = eheim2217 ? rakutenBtn + eheimRakuten60 + amazonBtn : amazonBtn + rakutenBtn;"],
  ["  root.querySelectorAll('.sk-card-btn[href]').forEach(function(a) {", "  root.querySelectorAll('.sk-card-btn[href]').forEach(function(a) {\n    if (a.dataset.skDirect === '1') return; // A direct retailer listing is not an affiliate click."],
];
let expectedKit = old('js/starter-kit.js');
for (const [was, now] of reviewed2217Kit) {
  assert.equal(expectedKit.split(was).length, 2, 'one reviewed EHEIM 2217 edit');
  expectedKit = expectedKit.replace(was, () => now);
}
assert.equal(read('js/starter-kit.js'), expectedKit, 'only verified EHEIM 2217 controls differ');
const sourcedSpecies = reviewedMarshTurtleOrigin(old('shindan/species.js'));
const priorSpecies = sourcedSpecies.replace(/\{ name: 'オリノコマタマタ'[\s\S]*?\n  \},/, record => record
 .replaceAll("'26〜30℃'", "'通年約26℃（飼育資料の目安）'")
 .replaceAll("'90cm〜'", "'成体が無理なく向きを変えられる幅と奥行き'")
 .replace("links: [", "links: [{ label: 'オリノコマタマタの飼育環境・水温の出典', href: '../species/amazon-matamata.html' }, "));
const redCheekStart = priorSpecies.indexOf("{ name: 'ホオアカドロガメ'");
const redCheekEnd = priorSpecies.indexOf('\n  },', redCheekStart);
assert.ok(redCheekStart >= 0 && redCheekEnd > redCheekStart);
const redCheek = priorSpecies.slice(redCheekStart, redCheekEnd)
 .replace('温和な性格で45cm水槽から飼育可能。','水槽は開始時60cm級、成体90cm級が当サイトの目安です。体の小さな子亀は、甲長に合った小さめの容器から始めることもできます。')
 .replaceAll("'45cm〜'","'開始時60cm級・成体90cm級（当サイトの目安）'");
assert.equal(read('shindan/species.js'),applyReviewedWaterSpaceText(priorSpecies.slice(0,redCheekStart)+redCheek+priorSpecies.slice(redCheekEnd)),
 'only reviewed enclosure and origin copy differs');
// The maintenance wording cannot prescribe a frequency or say an external filter replaces water changes;
// every other question, choice and numerical score stays byte-for-byte stable.
const reviewedRoutes = old('shindan/routes.js')
 .replace('水替えやフィルター管理はどのくらいできますか？','水換えやフィルターの手入れに、どのくらい時間を取れますか？')
 .replace('週1〜2回は水替えできる','こまめに水換えや手入れの時間を取れる')
 .replace('外部フィルターで月1回程度','定期的に時間は取れるが、こまめな手入れは難しい');
assert.equal(read('shindan/routes.js'),reviewedRoutes,'only reviewed aquatic maintenance wording changed');
console.log('PASS: budget total unchanged, exclusions visible, musk monthly reference only, 8 fallback tables unchanged, Home exact output, product, kit and species scoring unchanged; only reviewed diagnosis wording changed.');

vm.runInContext(read('shindan/species.js')+';this.species=SPECIES;',after);
let checked=0;
for(const [route,list] of Object.entries(after.species).filter(([r])=>r!=='all'))for(const sp of list){
 if(sp.name==='ホームセオレガメ')continue;
 const o={...sp,equipmentKey:sp.equipmentKey||route};
 const expected=before.renderQuickFacts(o).replace('初期費用目安','低価格帯の候補合計').replace('機材セット合計（目安）','価格未掲載の商品・別売器具などは含みません').replace('この亀を今日から飼えるセットを見る →','飼育セットガイドを見る →');
 assert.equal(after.renderQuickFacts(o),expected,sp.name);
 const sticky=before.renderStickyCTA(o).replace('はじめての方向けに全部選んだ飼育セットを見る','飼育セットガイドを見る').replace('はじめての方向け飼育セットを見る','飼育セットガイドを見る');
 assert.equal(after.renderStickyCTA(o),sticky,sp.name); checked++;
}
assert.equal(checked,118);console.log('PASS: all 118 non-Home species exact renderer outputs differ only by approved copy.');
