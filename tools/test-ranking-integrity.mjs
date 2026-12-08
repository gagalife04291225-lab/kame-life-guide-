/**
 * ランキングの整合性テスト
 *
 * 公開中のランキングページが採点エンジンの結果とずれていた事故（2026-12-08）の再発防止。
 * 採点対象外の種が9位・10位に載り、種ページの成体容器とカードの記載も食い違っていた。
 *
 *   node tools/test-ranking-integrity.mjs
 */
import { readFileSync, existsSync, readdirSync } from 'node:fs';
import vm from 'node:vm';

let pass = 0, fail = 0;
const t = (name, ok, detail) => {
  if (ok) { pass++; console.log('  PASS  ' + name); }
  else { fail++; console.log('  FAIL  ' + name + (detail ? '\n        ' + detail : '')); }
};

const raw = JSON.parse(readFileSync('data/species_scores.json', 'utf8'));
const DATA = Array.isArray(raw) ? raw : Object.values(raw).find(Array.isArray);
const ELIGIBLE = DATA.filter(s => s.ranking_eligible !== false);

const WEIGHTS = {
  type0: { beginner: .30, smell: .20, cost: .20, space: .15, maintenance: .15 },
  type5: { cost: .40, space: .20, beginner: .20, maintenance: .10, smell: .10 },
};
const engineTop = (type, n = 10) => ELIGIBLE
  .map(s => ({ name: s.species_name_ja, slug: s.slug, url: s.species_page_url,
               score: Math.round(Object.entries(WEIGHTS[type]).reduce((a, [k, w]) => a + s[k] * w, 0) * 100) / 100 }))
  .sort((a, b) => b.score - a.score).slice(0, n);

// 公開ページ → 使っている採点式
const PAGES = [
  { file: 'ranking-beginner-top10.html', type: 'type0' },
  { file: 'ranking-cost-top10.html',     type: 'type5' },
];

const text = html => html.replace(/<script[\s\S]*?<\/script>|<style[\s\S]*?<\/style>/g, '')
                         .replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

console.log('\n[1] 公開順位が採点エンジンの結果と一致する');
for (const { file, type } of PAGES) {
  const html = readFileSync(file, 'utf8');
  const names = [...html.matchAll(/<div class="rank-name">([^<]*)</g)].map(m => m[1].trim());
  const want = engineTop(type);
  t(`${file} — 掲載順`, JSON.stringify(names) === JSON.stringify(want.map(x => x.name)),
    `載っている: ${names.join(' / ')}\n        エンジン: ${want.map(x => x.name).join(' / ')}`);
  // 表示スコアも一致させる（小数2桁）
  const shown = [...html.matchAll(/<span class="score-num">\s*([\d.]+)/g)].map(m => Number(m[1]));
  t(`${file} — 表示スコア`, shown.length === want.length && shown.every((v, i) => Math.abs(v - want[i].score) < 0.005),
    `表示: ${shown.join(', ')}\n        エンジン: ${want.map(x => x.score).join(', ')}`);
}

console.log('\n[2] 掲載種は採点対象で、種ページが実在する');
for (const { file, type } of PAGES) {
  const html = readFileSync(file, 'utf8');
  const names = [...html.matchAll(/<div class="rank-name">([^<]*)</g)].map(m => m[1].trim());
  const quarantined = DATA.filter(s => s.ranking_eligible === false).map(s => s.species_name_ja);
  const known = new Set(ELIGIBLE.map(s => s.species_name_ja));
  const bad = names.filter(n => !known.has(n));
  t(`${file} — 採点対象外の種が載っていない`, bad.length === 0,
    bad.map(n => `${n}${quarantined.includes(n) ? '（ranking_eligible=false）' : '（採点データに無い）'}`).join(', '));
  const missing = engineTop(type).filter(x => !x.url || !existsSync('.' + x.url)).map(x => x.name);
  t(`${file} — 掲載種の種ページが実在する`, missing.length === 0, missing.join(', '));
}

console.log('\n[3] 必要スペースの点数が、種ページの終生容器と矛盾しない');
// 水棲・半水棲は「終生飼育に必要な水槽の目安」の最大寸法で採点する。
// 大きい容器を要する種が、小さい容器で足りる種より高い space を持ってはならない。
const AQUATIC = new Set(['aquatic', 'side_neck', 'exotic']);
const maxCm = s => {
  if (!s.species_page_url || !existsSync('.' + s.species_page_url)) return null;
  const x = text(readFileSync('.' + s.species_page_url, 'utf8'));
  const m = x.match(/終生飼育に必要な水槽の目安[：:]\s*([^容]{3,60})/);
  if (!m) return null;
  const nums = [...m[1].matchAll(/(\d{2,3})\s*cm/g)].map(v => Number(v[1]));
  return nums.length ? Math.max(...nums) : null;
};
const aq = ELIGIBLE.filter(s => AQUATIC.has(s.category)).map(s => ({ s, cm: maxCm(s) })).filter(x => x.cm);
let viol = [];
for (const a of aq) for (const b of aq) {
  if (a.cm > b.cm && a.s.space > b.s.space)
    viol.push(`${a.s.species_name_ja}(終生${a.cm}cm・space${a.s.space}) > ${b.s.species_name_ja}(終生${b.cm}cm・space${b.s.space})`);
}
t(`水棲系 ${aq.length}種の space が終生容器と単調`, viol.length === 0, viol.join('\n        '));

console.log('\n[4] 開始時の容器と成体の容器を取り違えていない');
for (const { file, type } of PAGES) {
  const html = readFileSync(file, 'utf8');
  const bad = [];
  for (const x of engineTop(type)) {
    if (!x.url || !existsSync('.' + x.url)) continue;
    const sp = text(readFileSync('.' + x.url, 'utf8'));
    const line = sp.match(/終生飼育に必要な(?:水槽|ケージ|飼育容器|容器)(?:（テラリウム）)?の目安[：:]\s*([^容]{3,60})/);
    if (!line) continue;
    // 「成体（メス25cm級）は90cm以上」のように甲長が混ざるため、
    // 終生容器は行内の最大寸法を採る（[3]の採点ルールと同じ読み方）。
    const nums = [...line[1].matchAll(/(\d{2,3})\s*cm/g)].map(v => Number(v[1]));
    if (!nums.length) continue;
    const cm = String(Math.max(...nums));
    // カード本文に成体側の寸法が出ていること
    const card = html.split('<div class="rank-name">' + x.name)[1];
    if (!card) continue;
    const body = card.slice(0, 3500);
    if (!body.includes(cm + 'cm')) bad.push(`${x.name}: 種ページの成体${cm}cmがカードに無い`);
  }
  t(`${file} — 成体の容器サイズがカードに出ている`, bad.length === 0, bad.join('\n        '));
}

console.log('\n[5] ランキングカードと比較表が一致する（費用ランキング）');
{
  const html = readFileSync('ranking-cost-top10.html', 'utf8');
  const names = [...html.matchAll(/<div class="rank-name">([^<]*)</g)].map(m => m[1].trim());
  const rows = [...html.matchAll(/<tr><td>\d+位\s*([^<]*)</g)].map(m => m[1].trim());
  t('カード順と表の順が一致', JSON.stringify(names) === JSON.stringify(rows),
    `カード: ${names.join(' / ')}\n        表    : ${rows.join(' / ')}`);
}

console.log('\n[6] 費用ランキングに金額を書かない（根拠のない価格を載せない約束）');
{
  const body = text(readFileSync('ranking-cost-top10.html', 'utf8'));
  const yen = [...body.matchAll(/[¥￥]\s?[\d,]{3,}|[\d,]{3,}\s?円/g)].map(m => m[0]);
  t('円・¥の金額表記が無い', yen.length === 0, yen.join(', '));
}

console.log('\n[7] 電気代の計算式が基準値どおり');
{
  const cm = await import('../data/cost-model.js');
  const ref = [[13,12,145.08],[26,12,290.16],[5,24,111.60],[50,12,558],[100,24,2232]];
  const bad = ref.filter(([w,h,want]) => Math.abs(cm.monthlyElectricityYen(w,h,1) - want) > 0.005)
                 .map(([w,h,want]) => `${w}W×${h}h → ${cm.monthlyElectricityYen(w,h,1)}（期待${want}）`);
  t('5件の基準値と一致', bad.length === 0, bad.join('\n        '));
  t('目安単価は31円/kWh（税込）', cm.ELECTRICITY_BASIS.unitPriceYen === 31 && cm.ELECTRICITY_BASIS.taxIncluded === true);
  t('出典URLを持つ', /^https:\/\/www\.eftc\.or\.jp\//.test(cm.ELECTRICITY_BASIS.sourceUrl || ''));
}

console.log('\n[8] 公開ページの費用の数値が正本と一致する');
{
  // data/cost-model.js と data/products.js から、掲載してよい金額の集合を作る。
  // 出典のない金額が公開ページに混ざると、ここで落ちる。
  const cm = await import('../data/cost-model.js');
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(readFileSync('data/products.js','utf8').replace(/'use strict';/, '') + ';this.__P=PRODUCTS;', ctx);
  const PROD = ctx.__P;
  const allowed = new Set();
  for (const m of Object.values(cm.COST_MODELS)) {
    let init = 0, kwh = 0;
    for (const it of m.items) {
      const p = it.productId && PROD[it.productId];
      if (p && p.rakutenStatus === 'available' && typeof p.rakutenPrice === 'number') {
        init += p.rakutenPrice;
        allowed.add(p.rakutenPrice.toLocaleString('ja-JP'));
      }
      if (it.watt !== null && it.hoursPerDay !== null && it.dutyCycle !== null)
        kwh += it.watt * it.hoursPerDay * 30 * it.dutyCycle / 1000;
    }
    allowed.add(init.toLocaleString('ja-JP'));
    allowed.add(Math.round(kwh * cm.ELECTRICITY_BASIS.unitPriceYen).toLocaleString('ja-JP'));
  }
  for (const v of Object.values(cm.MAKER_LIST_PRICES)) allowed.add(v.listPriceExTaxYen.toLocaleString('ja-JP'));

  const files = [];
  const walk = d => {
    for (const e of readdirSync(d, { withFileTypes: true })) {
      if (e.isDirectory()) { if (!/^(\.|node_modules|docs|tools|scripts|tests|images|css|js|data)$/.test(e.name)) walk(d + '/' + e.name); }
      else if (e.name.endsWith('.html')) files.push((d + '/' + e.name).replace(/^\.\//, ''));
    }
  };
  walk('.');
  const ctxRe = /(初期費用|初期設備費|月額|月間|月々|ランニング|個体価格|維持費|電気代)[^。<]{0,60}?([¥￥][\d,]{3,}|[\d,]{3,}\s?円|\d+〜\d+万円)/g;
  const offenders = [];
  for (const f of files) {
    const x = text(readFileSync(f, 'utf8'));
    for (const m of x.matchAll(ctxRe)) {
      const s = m[0];
      if ([...allowed].some(a => s.includes(a))) continue;
      offenders.push(`${f}: ${s.slice(0, 70)}`);
    }
  }
  t(`公開 ${files.length} ページに出典のない費用の金額が無い`, offenders.length === 0,
    offenders.slice(0, 12).join('\n        '));
}

console.log(`\n結果: ${pass} PASS / ${fail} FAIL`);
process.exit(fail ? 1 : 0);
