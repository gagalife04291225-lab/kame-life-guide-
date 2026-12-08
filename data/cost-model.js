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
const MAKER_SPECS = {
  // すべて GEX 公式製品ページで 2026-12-08 に確認した値。
  heater_gex_heatnavi_160: {
    name: 'GEX NEW セーフカバー ヒートナビ 160',
    watt: 160, wattSourceText: '160Wヒーターの一体型温度可変式ヒーターです。（本文。表に「定格消費電力」のラベルは無い）',
    suitableWaterL: 64, suitableSourceText: '適合水槽：水容量約64L以下',
    controlRange: '15〜32℃', thermostatBuiltIn: true,
    sourceUrl: 'https://product.gex-fp.co.jp/fish/?m=ProductListDetail&cid=351&id=1330',
    confirmedOn: '2026-12-08',
    usageScopeText: '本商品は「屋内観賞魚飼育用」です。／屋外またはガレージや倉庫にて使用することはできません。',
    replaceMonths: 12,
  },
  heater_gex_heatnavi_220: {
    name: 'GEX NEW セーフカバー ヒートナビ 220',
    watt: 220, suitableWaterL: 110, replaceMonths: 12,
    sourceUrl: 'https://product.gex-fp.co.jp/fish/?m=ProductListDetail&cid=351&id=1331',
  },
  heater_gex_navipack_300: {
    name: 'GEX セーフカバーナビパック 300',
    watt: 300, suitableWaterL: 150, replaceMonths: 12,
    sourceUrl: 'https://product.gex-fp.co.jp/fish/?m=ProductListDetail&cid=351&id=1260',
    replacementProductId: 'heater_gex_replacement_300',
  },
  uvb_t5_desert_12: {
    name: 'GEX エキゾテラ レプタイルUVB150 26W',
    watt: 26, wattSourceText: '定格消費電力 26W',
    replaceMonths: 12,
    replaceSourceText: '照射効果を確実にするために、一年を目安に交換してください。／定格寿命は約4000時間です。（FAQ）',
    listPriceExTaxYen: 3700,
    sourceUrl: 'https://product.gex-fp.co.jp/exoterra/?m=ProductListDetail&cid=402&id=959',
    confirmedOn: '2026-12-08',
    cautionSourceText: 'レプタイルUVB100、レプタイルUVB150は、ヤモリなどの夜行性の生態には、悪影響を与える場合がありますので、使用しないでください。',
  },
  filter_canister_xl: {
    name: 'GEX メガパワー 6090 外部フィルター',
    watt: 10, wattSourceText: '消費電力：10W(50Hz)/9W(60Hz)',
    suitableTank: '60〜90cm水槽用',
    makerElectricityExample: '1日当たり電気代 約6円(50Hz)、約5.4円(60Hz)',
    sourceUrl: 'https://product.gex-fp.co.jp/fish/?m=ProductListDetail&cid=342&id=253',
    confirmedOn: '2026-12-08',
    note: '10W×24時間＝0.24kWh。25円/kWhで6円となり、メーカー表示の「約6円(50Hz)」と一致する。' +
          '当サイトは31円/kWhで統一するため月あたり223.2円として扱う。',
  },
  fixture_exoterra_light_dome_18: {
    name: 'GEX エキゾテラ ライトドーム18cm PT2057',
    watt: 150, wattSourceText: '定格消費電力 150W',
    socket: 'E26',
    compatibleLampsText: '爬虫類飼育ランプ(白熱球:110V 150W以下、UV球:100V 26W以下、水銀灯:110V 125W以下)',
    solarGloText: 'FAQ「ソーラーグローUV各種（80ｗ・125ｗ）・ライトドーム18㎝」。100ｗ以上のランプの項にも18cmが挙がっている',
    listPriceExTaxYen: 5200,
    sizeText: '約幅17.7×奥行17.7×高さ19cm',
    sourceUrl: 'https://product.gex-fp.co.jp/exoterra/?m=ProductListDetail&cid=405&id=980',
    confirmedOn: '2026-12-08',
    note: '100Wのバスキングライトと80Wのソーラーグローはこちら。14cmは定格75Wで使えない。',
  },
  fixture_exoterra_light_dome_14: {
    name: 'GEX エキゾテラ ライトドーム14cm PT2055',
    watt: 75, wattSourceText: '定格消費電力 75W',
    socket: 'E26',
    compatibleLampsText: '爬虫類飼育ランプ(白熱球:110V 75W以下、UV球:100V 26W以下)',
    incompatibleText: '14㎝は定格電流が足りないため使用不可です（FAQ。ソーラーグローUV 80W/125W、Heat Glo・Sun Glo 100W以上）',
    listPriceExTaxYen: 5000,
    sourceUrl: 'https://product.gex-fp.co.jp/exoterra/?m=ProductListDetail&cid=405&id=979',
    confirmedOn: '2026-12-08',
    note: '白熱球75W・UV球26Wが上限。100Wバスキングや80Wの水銀灯には使えない。',
  },
  uvb_mvb_100: {
    name: 'GEX エキゾテラ ソーラーグローUV 80W（PT2334）',
    watt: 80, wattSourceText: '定格消費電力 80W',
    combinedUvbAndBasking: true,
    combinedSourceText: 'これだけでUVB&バスキング! / 最適な紫外線(UV)を照射すると同時に、バスキングエリアを作ることができるランプです。',
    replaceMonths: 12, replaceSourceText: 'ランプの定格寿命は約3000時間です。1年を目安に交換することをおすすめします。（FAQ）',
    listPriceExTaxYen: 9460,
    sourceUrl: 'https://product.gex-fp.co.jp/exoterra/?m=ProductListDetail&cid=402&id=1697',
    confirmedOn: '2026-12-08',
    note: '水銀灯でUVBと熱を兼ねる。別にバスキングライトを足すと二重計上になる。',
  },
};

const MAKER_LIST_PRICES = {
  uvb_mvb_100: {
    productId: 'uvb_mvb_100',
    name: 'GEX エキゾテラ ソーラーグローUV 80W（PT2334）',
    listPriceExTaxYen: 9460,
    taxIncluded: false,
    watt: 80,
    replaceMonths: 12,
    replaceSourceText: 'ランプの定格寿命は約3000時間です。1年を目安に交換することをおすすめします。',
    sourceUrl: 'https://product.gex-fp.co.jp/exoterra/?m=ProductListDetail&cid=402&id=1697',
    confirmedOn: '2026-12-08',
    note: 'UVBとバスキングを兼ねる水銀灯。別途バスキングライトを足さない。',
  },
  fixture_exoterra_light_dome_18: {
    productId: 'fixture_exoterra_light_dome_18',
    name: 'GEX エキゾテラ ライトドーム18cm PT2057',
    listPriceExTaxYen: 5200,
    taxIncluded: false,
    sourceUrl: 'https://product.gex-fp.co.jp/exoterra/?m=ProductListDetail&cid=405&id=980',
    confirmedOn: '2026-12-08',
    note: '実売価格は未確認。希望小売価格であり実売とは別。定格150Wで、100Wバスキングと80Wソーラーグローに対応する。',
  },
  fixture_exoterra_light_dome_14: {
    productId: 'fixture_exoterra_light_dome_14',
    name: 'GEX エキゾテラ ライトドーム14cm PT2055',
    listPriceExTaxYen: 5000,
    taxIncluded: false,
    sourceUrl: 'https://product.gex-fp.co.jp/exoterra/?m=ProductListDetail&cid=405&id=979',
    confirmedOn: '2026-12-08',
    note: '実売価格は確認できていない。希望小売価格であり実売とは別。白熱球75W・UV球26Wが上限。',
  },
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
// 2-2. 水槽の寸法と実水量
// ─────────────────────────────────────────────
// ヒーターの適合水量は「水容量」で示されるため、水槽の幅だけでは足りるか判断できない。
// 外寸・公称容量は識別用。試算に使うのは利用者が測った内寸と水深だけ。

const TANK_SPECS = {
  tank_60: {
    name: 'GEX マリーナ60cm水槽 MR600BKST-N',
    outerW: 60, outerD: 30, outerH: 36, fullL: 57,
    source: '当サイト商品DB（メーカー表記の約57L）', confirmedOn: '2026-12-07',
  },
  tank_90: {
    name: 'コトブキ工芸 ワイド900（掲載品の型番表記との一致は未確認）',
    outerW: 90, outerD: 30, outerH: 36, fullL: 90,
    sourceText: 'W900×D300×H360（90L）',
    sourceUrl: 'https://www.kotobuki-kogei.co.jp/product/?m=Detail&cid=152&id=39',
    confirmedOn: '2026-12-08',
    note: 'メーカーサイトで確認できたのは「ワイド900ブラック」。当サイト掲載の型番表記と同一かは未確認。',
  },
  tank_120_aqua: {
    name: 'コトブキ工芸 アクアリスト KC-1200LT 120cm ガラス水槽',
    outerW: 120, outerD: 45, outerH: 45, fullL: null,
    note: 'メーカーサイトの水槽一覧に該当型番が見つからず、満水容量を確認できていない。' +
          '当サイト商品DBの「約205L」は出典を確認できていないため、確定値として扱わない。',
    confirmedOn: null,
  },
};

/** 水中の底材などの体積を差し引く。判定に表示丸めを使わない。 */
function waterVolumeL(innerW, innerD, depthCm, displacementL = 0) {
  if (![innerW, innerD, depthCm].every(v => Number.isFinite(v) && v > 0)
      || !Number.isFinite(displacementL) || displacementL < 0) return null;
  const water = innerW * innerD * depthCm / 1000 - displacementL;
  return water > 0 && Number.isFinite(water) ? water : null;
}

const HEATER_SCENARIOS = [
  { id: 'heater_gex_heatnavi_160', qty: 2, label: 'ヒートナビ160 × 2本' },
  { id: 'heater_gex_heatnavi_220', qty: 1, label: 'ヒートナビ220 × 1本' },
  { id: 'heater_gex_navipack_300', qty: 1, label: 'ナビパック300 × 1本' },
];

function heaterScenarioCost(scenario, products, duty, unit, waterL) {
  const spec = MAKER_SPECS[scenario.id];
  const price = id => {
    const item = products[id];
    return item && item.rakutenStatus === 'available' &&
      Number.isFinite(item.rakutenPrice) && item.rakutenPrice > 0 ? item.rakutenPrice : null;
  };
  const initial = price(scenario.id);
  const replacement = price(spec.replacementProductId || scenario.id);
  const watts = spec.watt * scenario.qty;
  return {
    watts,
    monthlyKwh: monthlyKwh(watts, 24, duty),
    monthlyYen: monthlyElectricityYen(watts, 24, duty, unit),
    initialYen: initial === null ? null : initial * scenario.qty,
    yearlyReplacementYen: replacement === null ? null : replacement * scenario.qty * 12 / spec.replaceMonths,
    aboveSingleRating: scenario.qty === 1 && waterL !== null && waterL > spec.suitableWaterL,
  };
}

// ─────────────────────────────────────────────
// 3. 飼育タイプ別の設備モデル
// ─────────────────────────────────────────────
// items[].productId は data/products.js の id。価格はそこから引く（二重管理しない）。
// 価格が未確認の設備も **一覧から外さない**。外すと必要な設備を省いたように見え、
// 合計も実態より安く見えるため、`価格未確認` として残し、合計には入れない。
// watt / hoursPerDay / dutyCycle は確認できたものだけ数値を入れる。null はシミュレーターで入力してもらう。
// replaceMonths も根拠のあるものだけ。根拠がないものは null にして入力式にする。

const COST_MODELS = {
  aquatic_small: {
    label: '小型水棲ガメ',
    examples: 'ミシシッピニオイガメ・カブトニオイガメ',
    enclosureNote: '成体1匹は60cm以上が当サイトの目安（幼体は体格に合えば45cmから）',
    items: [
      { role: '水槽',           productId: 'tank_60' },
      { role: 'フィルター',     productId: 'filter_small',               hoursPerDay: 24, dutyCycle: 1 },
      { role: 'UVBライト',      productId: 'uvb_compact',   watt: 26,    hoursPerDay: 12, dutyCycle: 1, replaceMonths: 12, replaceSource: 'maker' },
      { role: '照明器具（ソケット）', productId: 'fixture_exoterra_light_dome_14' },
      { role: 'バスキングライト', productId: 'basking_halogen_50w', watt: 50, hoursPerDay: 12, dutyCycle: 1 },
      { role: '水中ヒーター', productId: null, hoursPerDay: 24, note: 'カメへの使用と設置条件を確認した機種を入力。下のヒーター比較は参考試算で、この小計には含めません。' },
      { role: '水温計',         productId: 'thermometer_dual_probe' },
      { role: '陸場・水入れ',   productId: 'waterdish_zoomed_ramp_bowl' },
      { role: 'シェルター',     productId: 'shelter_small' },
    ],
  },
  aquatic_medium: {
    label: '中型水棲ガメ',
    examples: 'クサガメ・ニホンイシガメ・ヤエヤマイシガメ（成体）',
    enclosureNote: '成体は90cm以上が当サイトの目安',
    items: [
      { role: '水槽',           productId: 'tank_90' },
      { role: 'フィルター',     productId: 'filter_canister_xl', watt: 10, hoursPerDay: 24, dutyCycle: 1, note: 'メーカー公式 10W(50Hz)/9W(60Hz)・60〜90cm水槽用。ここでは50Hzの10Wで計算' },
      { role: 'ろ材（交換分）', productId: null, unverifiedReason: 'メーカーサイトに「6090用 交換ろ材セット」という商品が見つからない。' + 'メガマット／メガスポンジ／メガカーボン／メガバイオ／メガリングが個別販売で、いずれも標準小売価格はオープン。商品を選び直す必要がある' },
      { role: 'UVBライト',      productId: 'uvb_compact',   watt: 26,    hoursPerDay: 12, dutyCycle: 1, replaceMonths: 12, replaceSource: 'maker' },
      { role: '照明器具（ソケット）', productId: 'fixture_exoterra_light_dome_14' },
      { role: 'バスキングライト', productId: 'basking_75w',  watt: 75,   hoursPerDay: 12, dutyCycle: 1 },
      { role: '水中ヒーター', productId: null, hoursPerDay: 24, note: 'カメへの使用と設置条件を確認した機種を入力。下のヒーター比較は参考試算で、この小計には含めません。' },
      { role: '水温計',         productId: 'thermometer_dual_probe' },
      { role: '陸場・水入れ',   productId: 'waterdish_zoomed_ramp_bowl' },
      { role: 'シェルター',     productId: 'shelter_medium' },
    ],
  },
  aquatic_large: {
    label: '大型水棲ガメ',
    examples: 'ジーベンロックナガクビガメ・スッポン（成体）',
    enclosureNote: '成体は120cm級が当サイトの目安。水量とろ過能力に余裕を持たせる',
    items: [
      { role: '水槽',           productId: 'tank_120_aqua' },
      { role: 'フィルター',     productId: 'filter_canister_premium',    hoursPerDay: 24, dutyCycle: 1 },
      { role: 'ろ材（交換分）', productId: 'media_eheim_2217_fine' },
      // ソーラーグローUVは水銀灯でUVBと熱を兼ねる。別途バスキングライトを足すと二重計上になる。
      { role: 'UVB兼バスキング', productId: 'uvb_mvb_100', watt: 80, hoursPerDay: 12, dutyCycle: 1, replaceMonths: 12, replaceSource: 'maker', note: 'メーカー公式「これだけでUVB&バスキング!」。別途バスキングライトは足さない' },
      { role: '照明器具（ソケット）', productId: 'fixture_exoterra_light_dome_18', note: 'ライトドーム18cm（定格150W）。' + '14cmは定格75Wでメーカーが「定格電流が足りないため使用不可」としているため、100Wバスキング／80Wソーラーグローにはこちらを使う' },
      { role: '水中ヒーター', productId: null, hoursPerDay: 24, note: 'カメへの使用と設置条件を確認した機種を入力。下のヒーター比較は参考試算で、この小計には含めません。' },
      { role: '水温計',         productId: 'thermometer_dual_probe' },
      { role: '陸場・水入れ',   productId: 'waterdish_zoomed_ramp_bowl' },
    ],
  },
  semi_aquatic: {
    label: '半水棲ガメ・ハコガメ',
    examples: 'ミツユビハコガメ・トウブハコガメ',
    enclosureNote: '成体は90cm級〜（床面積優先）が当サイトの目安',
    items: [
      { role: 'ケージ',         productId: 'enclosure_kayuso_90' },
      { role: 'UVBライト',      productId: 'uvb_compact',   watt: 26,    hoursPerDay: 12, dutyCycle: 1, replaceMonths: 12, replaceSource: 'maker' },
      { role: '照明器具（ソケット）', productId: 'fixture_exoterra_light_dome_14' },
      { role: 'バスキングライト', productId: 'basking_halogen_50w', watt: 50, hoursPerDay: 12, dutyCycle: 1 },
      { role: 'パネルヒーター', productId: 'heater_panel_60',            hoursPerDay: 24 },
      { role: 'サーモスタット', productId: 'thermostat_kotobuki_hydra' },
      { role: '床材',           productId: 'substrate_gex_terrarium_soil' },
      { role: '温湿度計',       productId: 'thermometer_digital' },
      { role: '水入れ',         productId: 'waterdish_zoomed_ramp_bowl' },
      { role: 'シェルター',     productId: 'shelter_medium' },
    ],
  },
  tortoise_dry: {
    label: '乾燥系リクガメ',
    examples: 'ロシアリクガメ・ヘルマンリクガメ・ギリシャリクガメ',
    enclosureNote: '成体は90〜120cm級が当サイトの目安（種により異なる）',
    items: [
      { role: 'ケージ',         productId: 'enclosure_kayuso_90' },
      { role: 'UVBライト',      productId: 'uvb_t5_desert_12', watt: 26, hoursPerDay: 12, dutyCycle: 1, replaceMonths: 12, replaceSource: 'maker' },
      { role: '照明器具（ソケット）', productId: 'fixture_exoterra_light_dome_18', note: 'ライトドーム18cm（定格150W）。' + '14cmは定格75Wでメーカーが「定格電流が足りないため使用不可」としているため、100Wバスキング／80Wソーラーグローにはこちらを使う' },
      { role: 'バスキングライト', productId: 'basking_100w', watt: 100,  hoursPerDay: 12, dutyCycle: 1 },
      { role: '保温（暖突）',   productId: 'heater_radiant_panel',       hoursPerDay: 24 },
      { role: 'サーモスタット', productId: 'thermostat_digital' },
      { role: '床材',           productId: 'substrate_grassland_mix' },
      { role: '温湿度計',       productId: 'thermometer_digital' },
      { role: '水入れ・餌入れ', productId: 'waterdish_zoomed_ramp_bowl' },
      { role: 'シェルター',     productId: 'shelter_medium' },
      { role: 'カルシウム剤',   productId: 'supplement_calcium_d3' },
    ],
  },
  tortoise_humid: {
    label: '多湿系リクガメ',
    examples: 'アカアシリクガメ',
    enclosureNote: '成体は120cm規格でも手狭。特注・部屋飼い・夏季屋外の組み合わせを検討する',
    enclosureInsufficient: '掲載しているケージは成体には手狭。終生飼育には特注や部屋飼いが要るため、この金額では足りない',
    items: [
      { role: 'ケージ',         productId: 'enclosure_tortoise_120' },
      { role: 'UVBライト',      productId: 'uvb_compact',   watt: 26,    hoursPerDay: 12, dutyCycle: 1, replaceMonths: 12, replaceSource: 'maker' },
      { role: '照明器具（ソケット）', productId: 'fixture_exoterra_light_dome_18', note: 'ライトドーム18cm（定格150W）。' + '14cmは定格75Wでメーカーが「定格電流が足りないため使用不可」としているため、100Wバスキング／80Wソーラーグローにはこちらを使う' },
      { role: 'バスキングライト', productId: 'basking_100w', watt: 100,  hoursPerDay: 12, dutyCycle: 1 },
      { role: '保温（暖突）',   productId: 'heater_radiant_panel',       hoursPerDay: 24 },
      { role: 'サーモスタット', productId: 'thermostat_digital' },
      { role: '床材',           productId: 'substrate_gex_terrarium_soil' },
      { role: '温湿度計',       productId: 'thermometer_digital' },
      { role: '水入れ・餌入れ', productId: 'waterdish_zoomed_ramp_bowl' },
      { role: 'シェルター',     productId: 'shelter_medium' },
      { role: 'カルシウム剤',   productId: 'supplement_calcium_d3' },
    ],
  },
};

// 屋外飼育場が前提の種。室内設備一式の金額では終生飼育費を表せないため、
// 金額ではなくこの注記を出す。
const OUTDOOR_REQUIRED = {
  'leopard-tortoise':  '成体は甲長40〜65cm。当サイトの目安は「室内規格超・屋外飼育場＋冬の大空間加温」で、室内ケージ一式の金額では表せません。',
  'sulcata-tortoise':  '成体は甲長60〜86cm・体重30〜100kg。当サイトの目安は「屋外6畳以上が必須」で、室内ケージ一式の金額では表せません。',
};

// 根拠が取れていない交換頻度・使用量。確定値として扱わず、読者の入力に回す。
const REPLACEMENT_UNVERIFIED = [
  { key: 'substrate',  label: '床材',       reason: 'ケージの床面積と敷く深さで必要量が変わる。販売単位あたり何か月持つかの確定値がない' },
  { key: 'supplement', label: 'カルシウム剤', reason: '給餌回数と個体の大きさで消費量が変わる。1本あたりの持ち期間の確定値がない' },
  { key: 'media',      label: 'ろ材',       reason: 'メーカーの交換目安は飼育密度と汚れ方で前後する。確定値として扱わない' },
  { key: 'basking',    label: 'バスキングライト', reason: '寿命がメーカー公式仕様で確認できていない' },
];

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

// ─────────────────────────────────────────────
// 5. 集計（各ページ・シミュレーター・テストが同じ関数を使う）
// ─────────────────────────────────────────────
// 「確認済み分の小計」と「未計上」を必ず分けて返す。
// 未確認の価格を 0 円として小計に足さない。
// complete が false のとき、小計を「一式の総額」として表示してはならない。

function summarizeModel(key, products, unitPrice) {
  const model = COST_MODELS[key];
  if (!model) return null;
  const u = (unitPrice === undefined || unitPrice === null)
    ? ELECTRICITY_BASIS.unitPriceYen : unitPrice;
  const r = {
    key: key, label: model.label,
    verifiedSubtotalYen: 0, verifiedCount: 0,
    // 実売を確認できないが、メーカーの標準小売価格が確認できたもの。
    // 希望小売価格と実売価格は別物なので、小計には混ぜず別建てで持つ。
    makerListSubtotalExTaxYen: 0, makerListItems: [],
    unpricedItems: [],          // 実売もメーカー希望小売も確認できない設備（一覧から外さない）
    monthlyKwh: 0, electricityCountedItems: [], electricityUnknownItems: [], upperBoundItems: [],
    yearlyReplacementYen: 0, replacementUnknownItems: [],
    totalItems: model.items.length,
    enclosureInsufficient: model.enclosureInsufficient || null,
  };
  for (const it of model.items) {
    const p = it.productId && products ? products[it.productId] : null;
    const qty = it.qty || 1;
    const priced = p && p.rakutenStatus === 'available' && typeof p.rakutenPrice === 'number';
    const listed = !priced && it.productId && MAKER_LIST_PRICES[it.productId]
      && typeof MAKER_LIST_PRICES[it.productId].listPriceExTaxYen === 'number'
      ? MAKER_LIST_PRICES[it.productId] : null;
    if (priced) { r.verifiedSubtotalYen += p.rakutenPrice * qty; r.verifiedCount++; }
    else if (listed) {
      r.makerListSubtotalExTaxYen += listed.listPriceExTaxYen * qty;
      r.makerListItems.push(it.role);
    }
    else r.unpricedItems.push(it.role);

    const w = (it.watt === undefined) ? null : it.watt;
    const h = (it.hoursPerDay === undefined) ? null : it.hoursPerDay;
    const d = (it.dutyCycle === undefined) ? null : it.dutyCycle;
    if (w !== null && h !== null && d !== null) {
      r.monthlyKwh += monthlyKwh(w * qty, h, d);
      r.electricityCountedItems.push(it.role);
      if (it.dutyIsUpperBound) r.upperBoundItems.push(it.role);
    } else if (h !== null) {
      r.electricityUnknownItems.push(it.role);
    }

    const rm = (it.replaceMonths === undefined) ? null : it.replaceMonths;
    if (rm && it.replaceSource === 'maker' && priced) r.yearlyReplacementYen += p.rakutenPrice * qty * (12 / rm);
    else if (rm && it.replaceSource === 'maker') r.replacementUnknownItems.push(it.role + '（価格未確認）');
  }
  r.monthlyKwh = Math.round(r.monthlyKwh * 100) / 100;
  r.monthlyElectricityYen = Math.round(r.monthlyKwh * u);
  r.yearlyReplacementYen = Math.round(r.yearlyReplacementYen);
  r.makerListSubtotalExTaxYen = Math.round(r.makerListSubtotalExTaxYen);
  r.complete = r.unpricedItems.length === 0 && r.makerListItems.length === 0
            && r.electricityUnknownItems.length === 0
            && !r.enclosureInsufficient;
  return r;
}

if (typeof module !== 'undefined' && module.exports) {
  module.exports = {
    ELECTRICITY_BASIS, PRICE_STATUS, MAKER_LIST_PRICES,
    COST_MODELS, UNVERIFIED_COSTS, OUTDOOR_REQUIRED, REPLACEMENT_UNVERIFIED, MAKER_SPECS, TANK_SPECS,
    waterVolumeL, HEATER_SCENARIOS, heaterScenarioCost,
    monthlyKwh, monthlyElectricityYen, summarizeModel,
  };
}
