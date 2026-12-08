/**
 * Kame Life Guide — 飼育費用の正本データ
 *
 * 公開ページに散らばっていた費用の数値が、同じ種で月額10倍・初期費用4.7倍まで
 * 食い違っていた（棚卸し: docs/qa/cost-consistency-20261208/README.md）。
 * 以後、費用はこのファイルを唯一の正本とし、各ページはここを参照する。
 *
 * 原則
 *   1. 根拠（確認日・出典・対象商品・販売単位・税の扱い）を持たない金額は置かない。
 *   2. メーカー希望小売価格と実売価格を分けて持つ。
 *   3. 確認できない費用は 0 円にせず、`UNVERIFIED_COSTS` に理由とともに明示する。
 *   4. 主観的な採点値（species_scores.json の cost 等）とは別物。混ぜない。
 *
 * 電気代の式
 *   月間消費電力量(kWh) = 消費電力(W) × 1日の使用時間 × 30日 × 通電率 ÷ 1000
 *   月間電気代(円)      = 月間消費電力量 × 電力料金単価(円/kWh)
 */

'use strict';

// ─────────────────────────────────────────────
// 1. 電気料金の前提
// ─────────────────────────────────────────────

const ELECTRICITY_BASIS = {
  unitPriceYen: 31,
  taxIncluded: true,
  unit: '円/kWh',
  sourceName: '公益社団法人 全国家庭電気製品公正取引協議会（公式Q&A）',
  sourceUrl: 'https://www.eftc.or.jp/qa/?post=1126',
  revisedOn: '2022-07-22',
  secondarySourceName: '政府広報オンライン（31円/kWhを用いた電気料金の計算方法）',
  secondarySourceUrl: 'https://www.gov-online.go.jp/article/202208/entry-9897.html',
  note:
    'これは比較用の目安単価です。実際の単価は契約・地域・時間帯で変わるため、' +
    '正確に知りたい場合は検針票の単価を使ってください。' +
    'メーカーの電気代表示は25円/kWhを使っていることがあり、当サイトの数値とは一致しません。',
  daysPerMonth: 30,
};

/** 月間消費電力量(kWh)。dutyCycle は 0〜1。不明なら null を渡さず、呼び出し側で扱う。 */
function monthlyKwh(watt, hoursPerDay, dutyCycle) {
  const d = (dutyCycle === undefined || dutyCycle === null) ? 1 : dutyCycle;
  return watt * hoursPerDay * ELECTRICITY_BASIS.daysPerMonth * d / 1000;
}

/** 月間電気代(円)。unitPrice を省略すると目安単価31円/kWhを使う。 */
function monthlyElectricityYen(watt, hoursPerDay, dutyCycle, unitPrice) {
  const u = (unitPrice === undefined || unitPrice === null)
    ? ELECTRICITY_BASIS.unitPriceYen : unitPrice;
  return monthlyKwh(watt, hoursPerDay, dutyCycle) * u;
}

// ─────────────────────────────────────────────
// 2. 価格の確認状態
// ─────────────────────────────────────────────
//   'rakuten-verified' … data/products.js の日次同期で実売価格を確認済み
//   'maker-list'       … メーカー公式の標準小売価格（実売とは別）
//   'unverified'       … 根拠なし。金額を掲載しない

const PRICE_STATUS = {
  RAKUTEN: 'rakuten-verified',
  MAKER_LIST: 'maker-list',
  UNVERIFIED: 'unverified',
};

// メーカー公式の標準小売価格（実売価格とは別物として持つ）
const MAKER_LIST_PRICES = {
  uvb_compact: {
    productId: 'uvb_compact',
    name: 'GEX エキゾテラ レプタイルUVB100 26W（PT2187）',
    listPriceExTaxYen: 3530,
    taxIncluded: false,
    watt: 26,
    replaceMonths: 12,
    replaceSourceText: '照射効果を確実にするために、一年を目安に交換してください。',
    sourceUrl: 'https://product.gex-fp.co.jp/exoterra/index.php?cid=402&id=957&m=ProductListDetail',
    confirmedOn: '2026-12-08',
    makerElectricityExample: '約8円(1kWh=25円) ※1日12時間使用した場合',
    note:
      'メーカー公式の電気代表示は1日あたり約8円（25円/kWhで計算）。当サイトは31円/kWhに統一し、' +
      '26W×12時間×30日＝9.36kWh、月290.16円として扱う。' +
      '同じ条件を25円/kWhで計算すると1日7.8円≒8円でメーカー表示と一致する。' +
      '標準小売価格3,530円+税は希望小売価格であり、実売価格（products.js の確認済み価格）とは別。',
  },
};

// ─────────────────────────────────────────────
// 3. 飼育タイプ別の設備モデル
// ─────────────────────────────────────────────
// items[].productId は data/products.js の id。価格はそこから引く（二重管理しない）。
// watt / hoursPerDay / dutyCycle は、確認できたものだけ数値を入れる。
// 確認できないものは null にし、シミュレーターで読者に入力してもらう。
// 「費用を安く見せるために必要な設備を外す」ことはしない。必要なら null のまま載せる。

const COST_MODELS = {
  aquatic_small: {
    label: '小型水棲ガメ',
    examples: 'ミシシッピニオイガメ・カブトニオイガメ',
    enclosureNote: '成体1匹は60cm以上が当サイトの目安（幼体は体格に合えば45cmから）',
    items: [
      { role: '水槽',         productId: 'tank_60',                   watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null },
      { role: 'フィルター',   productId: 'filter_small',              watt: null, hoursPerDay: 24,   dutyCycle: 1,    replaceMonths: null },
      { role: 'UVBライト',    productId: 'uvb_compact',               watt: 26,   hoursPerDay: 12,   dutyCycle: 1,    replaceMonths: 12 },
      { role: 'バスキング',   productId: 'basking_halogen_50w',       watt: 50,   hoursPerDay: 12,   dutyCycle: 1,    replaceMonths: null },
      { role: '水中ヒーター', productId: 'heater_gex_heatnavi_160',   watt: null, hoursPerDay: 24,   dutyCycle: null, replaceMonths: null },
      { role: '温度計',       productId: 'thermometer_dual_probe',    watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null },
      { role: 'シェルター',   productId: 'shelter_small',             watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null },
    ],
  },
  aquatic_medium: {
    label: '中型水棲ガメ',
    examples: 'クサガメ・ニホンイシガメ・ヤエヤマイシガメ（成体）',
    enclosureNote: '成体は90cm以上が当サイトの目安',
    items: [
      { role: '水槽',         productId: 'tank_90',                   watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null },
      { role: 'フィルター',   productId: 'filter_canister_xl',        watt: null, hoursPerDay: 24,   dutyCycle: 1,    replaceMonths: null },
      { role: 'UVBライト',    productId: 'uvb_compact',               watt: 26,   hoursPerDay: 12,   dutyCycle: 1,    replaceMonths: 12 },
      { role: 'バスキング',   productId: 'basking_75w',               watt: 75,   hoursPerDay: 12,   dutyCycle: 1,    replaceMonths: null },
      { role: '水中ヒーター', productId: 'heater_gex_heatnavi_160',   watt: null, hoursPerDay: 24,   dutyCycle: null, replaceMonths: null },
      { role: '温度計',       productId: 'thermometer_dual_probe',    watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null },
      { role: 'シェルター',   productId: 'shelter_medium',            watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null },
    ],
  },
  aquatic_large: {
    label: '大型水棲ガメ',
    examples: 'ジーベンロックナガクビガメ・スッポン（成体）',
    enclosureNote: '成体は120cm級が当サイトの目安。水量とろ過能力に余裕を持たせる',
    items: [
      { role: '水槽',         productId: null,                        watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null, unverifiedReason: '120cm級水槽の実売価格を確認済み商品に持っていない' },
      { role: 'フィルター',   productId: 'filter_canister_premium',   watt: null, hoursPerDay: 24,   dutyCycle: 1,    replaceMonths: null },
      { role: 'UVBライト',    productId: 'uvb_mvb_100',               watt: 80,   hoursPerDay: 12,   dutyCycle: 1,    replaceMonths: 12 },
      { role: 'バスキング',   productId: 'basking_100w',              watt: 100,  hoursPerDay: 12,   dutyCycle: 1,    replaceMonths: null },
      { role: '水中ヒーター', productId: 'heater_gex_heatnavi_160',   watt: null, hoursPerDay: 24,   dutyCycle: null, replaceMonths: null },
      { role: '温度計',       productId: 'thermometer_dual_probe',    watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null },
    ],
  },
  semi_aquatic: {
    label: '半水棲ガメ・ハコガメ',
    examples: 'ミツユビハコガメ・トウブハコガメ',
    enclosureNote: '成体は90cm級〜（床面積優先）が当サイトの目安',
    items: [
      { role: 'ケージ',       productId: 'enclosure_kayuso_90',       watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null },
      { role: 'UVBライト',    productId: 'uvb_compact',               watt: 26,   hoursPerDay: 12,   dutyCycle: 1,    replaceMonths: 12 },
      { role: 'バスキング',   productId: 'basking_halogen_50w',       watt: 50,   hoursPerDay: 12,   dutyCycle: 1,    replaceMonths: null },
      { role: 'パネルヒーター', productId: 'heater_panel_60',         watt: null, hoursPerDay: 24,   dutyCycle: null, replaceMonths: null },
      { role: 'サーモスタット', productId: 'thermostat_kotobuki_hydra', watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null },
      { role: '床材',         productId: 'substrate_gex_terrarium_soil', watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: 3 },
      { role: 'シェルター',   productId: 'shelter_medium',            watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null },
      { role: '温度計',       productId: 'thermometer_dual_probe',    watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null },
    ],
  },
  tortoise_dry: {
    label: '乾燥系リクガメ',
    examples: 'ロシアリクガメ・ヘルマンリクガメ・ギリシャリクガメ',
    enclosureNote: '成体は90〜120cm級が当サイトの目安（種により異なる）',
    items: [
      { role: 'ケージ',       productId: 'enclosure_kayuso_90',       watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null },
      { role: 'UVBライト',    productId: 'uvb_t5_desert_12',          watt: 26,   hoursPerDay: 12,   dutyCycle: 1,    replaceMonths: 12 },
      { role: 'バスキング',   productId: 'basking_100w',              watt: 100,  hoursPerDay: 12,   dutyCycle: 1,    replaceMonths: null },
      { role: '保温',         productId: 'heater_radiant_panel',      watt: null, hoursPerDay: 24,   dutyCycle: null, replaceMonths: null },
      { role: 'サーモスタット', productId: 'thermostat_digital',      watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null },
      { role: '床材',         productId: 'substrate_grassland_mix',   watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: 3 },
      { role: 'シェルター',   productId: 'shelter_medium',            watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null },
      { role: '温度計',       productId: 'thermometer_dual_probe',    watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null },
      { role: 'カルシウム剤', productId: 'supplement_calcium_d3',     watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: 6 },
    ],
  },
  tortoise_humid: {
    label: '多湿系リクガメ',
    examples: 'アカアシリクガメ・ヒョウモンガメ',
    enclosureNote: '成体は120cm規格でも手狭になる種がある。特注・部屋飼い・夏季屋外を検討',
    items: [
      { role: 'ケージ',       productId: 'enclosure_kayuso_90',       watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null, note: '成体にはこれより大きい容器が必要な種がある' },
      { role: 'UVBライト',    productId: 'uvb_compact',               watt: 26,   hoursPerDay: 12,   dutyCycle: 1,    replaceMonths: 12 },
      { role: 'バスキング',   productId: 'basking_100w',              watt: 100,  hoursPerDay: 12,   dutyCycle: 1,    replaceMonths: null },
      { role: '保温',         productId: 'heater_radiant_panel',      watt: null, hoursPerDay: 24,   dutyCycle: null, replaceMonths: null },
      { role: 'サーモスタット', productId: 'thermostat_digital',      watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null },
      { role: '床材',         productId: 'substrate_gex_terrarium_soil', watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: 3 },
      { role: 'シェルター',   productId: 'shelter_medium',            watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null },
      { role: '温度計',       productId: 'thermometer_dual_probe',    watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: null },
      { role: 'カルシウム剤', productId: 'supplement_calcium_d3',     watt: null, hoursPerDay: null, dutyCycle: null, replaceMonths: 6 },
    ],
  },
};

// ─────────────────────────────────────────────
// 4. 掲載しない費用（0円として合算しない）
// ─────────────────────────────────────────────

const UNVERIFIED_COSTS = [
  { key: 'animal',     label: '生体購入費',   reason: '店舗・時期・血統・個体差で大きく変わり、確認できる固定値がない' },
  { key: 'water',      label: '水道代',       reason: '換水量・地域の上下水道料金で変わり、当サイトで確認できる値がない' },
  { key: 'vet',        label: '動物病院の診療費', reason: '症状・病院・地域で変わる。健康診断の頻度も飼い主ごとに違う' },
  { key: 'food',       label: '餌代',         reason: '商品の実売価格は持っているが、1か月に食べる量の確定値がない。シミュレーターで入力する' },
  { key: 'consumable', label: '消耗品代',     reason: 'カルキ抜き・ろ材・掃除用品の交換頻度に確定値がない' },
];

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ELECTRICITY_BASIS, PRICE_STATUS, MAKER_LIST_PRICES,
    COST_MODELS, UNVERIFIED_COSTS, monthlyKwh, monthlyElectricityYen,
  };
}
