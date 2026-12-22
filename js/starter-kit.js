/**
 * Kame Life Guide - Starter Kit Engine (species page用)
 * Phase 6-C Task 3 → Phase 7A Task 1: 3段階 + Cost Box 対応
 *
 * 依存: data/products.js（PRODUCTS, EQUIPMENT_MAP, getTierProduct）
 *
 * 使い方（species page）:
 *   <script src="../data/products.js"></script>
 *   <script src="../js/starter-kit.js"></script>
 *   <div id="starter-kit-root"></div>
 *   <script>mountStarterKit({
 *     equipmentKey: 'tortoise_dry_small',
 *     name: 'ロシアリクガメ',
 *     difficulty: '入門〜中級',
 *     lifespan: '40〜80年',
 *     monthlyCost: '¥1,000〜3,000'   // 任意
 *   });</script>
 */

'use strict';

// ── Phase 7-C Step 3-A: Amazon URL 判定ヘルパー ──────────────────
function isAmazonUrl(url) {
  if (!url) return false;
  return /amazon\.co\.jp|amzn\.to|amzn\.asia|tag=kamelife090e-22/.test(url);
}

// ── Phase 10-D: GA4 payload helpers ──────────────────────────
/**
 * window.location.pathname を返す（テスト差し替え可能）
 */
function _skPagePath() {
  return (typeof window !== 'undefined' && window.location && window.location.pathname)
    ? window.location.pathname
    : 'unknown';
}

/**
 * 文字列フォールバック（空・null・undefined → 'unknown'）
 */
function _skStr(v) {
  return (v && typeof v === 'string' && v.trim() !== '') ? v.trim() : 'unknown';
}

/**
 * category → display_category マッピング
 * products.jsにdisplay_categoryフィールドがないため内部マップで解決
 */
var SK_DISPLAY_CAT_MAP = {
  enclosure:        'ケージ',
  lighting_uvb:     'UVBライト',
  lighting_basking: 'バスキングライト',
  heating:          '保温器具',
  filter:           'フィルター',
  substrate:        '床材',
  thermometer:      '温度・湿度の測定器',
  shelter:          'シェルター',
  water_dish:       '水入れ・水浴び容器',
  food:             'フード',
  supplements:      'サプリメント',
  water_test: '水質検査用品',
  fixture: '照明用スタンド・器具',
  filter_media: 'ろ材',
  accessory: '飼育用品',
  temperature_control: '温度制御器',
};

// 表示上の測定機能。型番未確認品は既存の商品名の範囲を超えて機能を追加しない。
function getMeasurementLabel(product) {
  var labels = {
    thermometer_digital: '温湿度計',
    thermometer_aqua: '水温計',
    thermometer_dual_probe: '温度計（本体・外部センサー）',
    thermometer_infrared: '赤外線温度計（表面温度）',
    thermometer_wifi: '温湿度計',
    thermometer_analog: '温度計'
  };
  return labels[product && product.id] || '温度・湿度の測定器';
}

function _skProductDisplayCat(product, cat) {
  return cat === 'thermometer' ? getMeasurementLabel(product) : _skDisplayCat(cat);
}

function _skDisplayCat(cat) {
  return SK_DISPLAY_CAT_MAP[cat] || _skStr(cat);
}

/**
 * 診断ルートをURL param ?r= から読み取る
 * species page経由の場合、shindan が ?r=routeId を URLに書き込んでいる
 * 非診断流入の場合は 'unknown' を返す
 */
function _skRoute() {
  try {
    var r = new URLSearchParams(window.location.search).get('r');
    var VALID = { land: 1, aquatic: 1, forest: 1, exotic: 1, all: 1 };
    return (r && VALID[r]) ? r : 'unknown';
  } catch(e) { return 'unknown'; }
}


// ── Phase 10-D Step 2: GA4 Debug Panel ──────────────────────
(function () {
  // Phase5-E: 本番ホストでは ?debug_ga=1 / ?ga_debug=1 が付いても絶対に有効化しない。
  // 有効化は「開発ホスト（localhost / 127.0.0.1 / LAN 等）」に限定する allowlist 方式。
  // これにより本番ドメイン（kamelifeguide.com）や github.io 等の公開ホストでは
  // クエリの有無に関わらずパネルは生成されない。
  var _host = (typeof window !== 'undefined' && window.location && window.location.hostname) || '';
  var _isDevHost = (
    _host === 'localhost' ||
    _host === '127.0.0.1' ||
    _host === '::1' ||
    _host === '0.0.0.0' ||
    /\.local$/.test(_host) ||                     // *.local（開発）
    /^192\.168\./.test(_host) ||                  // LAN
    /^10\./.test(_host) ||                         // LAN
    /^172\.(1[6-9]|2[0-9]|3[0-1])\./.test(_host)  // LAN 172.16〜172.31
  );
  var _debugEnabled = (
    _isDevHost && (
      /[?&]debug_ga=1/.test(window.location.search) ||
      /[?&]ga_debug=1/.test(window.location.search)
    )
  );

  if (!_debugEnabled) {
    // no-op stub: zero cost for normal users
    window.KAME_GA_DEBUG_LOG = function () {};
    return;
  }

  // ── Panel DOM ────────────────────────────────────────────
  var _panel, _list, _count = 0;
  var MAX_ROWS = 10;

  function _buildPanel() {
    if (_panel) return;

    // Inject minimal CSS
    var style = document.createElement('style');
    style.textContent = [
      '#kame-ga-debug{position:fixed;bottom:0;left:0;right:0;z-index:99999;',
      'background:rgba(13,20,16,.95);color:#d4f0d4;font:11px/1.4 monospace;',
      'max-height:220px;overflow:hidden;border-top:2px solid #4caf50;',
      'box-shadow:0 -4px 20px rgba(0,0,0,.5);}',
      '#kame-ga-debug-hdr{display:flex;align-items:center;justify-content:space-between;',
      'padding:5px 10px;background:rgba(0,0,0,.4);border-bottom:1px solid #2a4a2a;',
      'font-size:14px;letter-spacing:.08em;color:#6fcf6f;font-weight:700;}',
      '#kame-ga-debug-list{overflow-y:auto;max-height:170px;padding:4px 0;}',
      '.kgd-row{display:flex;gap:8px;padding:3px 10px;border-bottom:1px solid rgba(76,175,80,.12);',
      'font-size:14px;align-items:flex-start;transition:background .15s;}',
      '.kgd-row:hover{background:rgba(76,175,80,.08);}',
      '.kgd-row:first-child{background:rgba(76,175,80,.12);}',
      '.kgd-n{flex-shrink:0;color:#aaa;min-width:18px;text-align:right;}',
      '.kgd-ev{flex-shrink:0;color:#f0c060;font-weight:700;min-width:170px;}',
      '.kgd-pl{color:#9ef0ae;word-break:break-all;white-space:pre-wrap;}',
    ].join('');
    document.head.appendChild(style);

    _panel = document.createElement('div');
    _panel.id = 'kame-ga-debug';

    var hdr = document.createElement('div');
    hdr.id = 'kame-ga-debug-hdr';
    hdr.innerHTML =
      '<span>🐢 KAME GA DEBUG</span>' +
      '<span style="color:#f0c060">?debug_ga=1 — 最新10件表示</span>' +
      '<button onclick="document.getElementById(&quot;kame-ga-debug&quot;).remove()" ' +
        'style="background:none;border:1px solid #4caf50;color:#4caf50;' +
        'cursor:pointer;padding:1px 7px;border-radius:3px;font-size:14px;">✕ 閉じる</button>';

    _list = document.createElement('div');
    _list.id = 'kame-ga-debug-list';

    _panel.appendChild(hdr);
    _panel.appendChild(_list);

    // append when DOM is ready
    if (document.body) {
      document.body.appendChild(_panel);
    } else {
      document.addEventListener('DOMContentLoaded', function () {
        document.body.appendChild(_panel);
      });
    }
  }

  // ── Public logger ─────────────────────────────────────────
  window.KAME_GA_DEBUG_LOG = function (eventName, payload) {
    // Console にも出力（F12 Console で確認可能）
    console.log('[GA4:SK]', eventName, payload);
    _buildPanel();
    _count++;

    // compact JSON: max 120 chars per row
    var raw = JSON.stringify(payload, null, 0);
    var compact = raw.length > 200 ? raw.slice(0, 197) + '…}' : raw;

    var row = document.createElement('div');
    row.className = 'kgd-row';
    row.innerHTML =
      '<span class="kgd-n">' + _count + '</span>' +
      '<span class="kgd-ev">' + eventName + '</span>' +
      '<span class="kgd-pl">' + compact + '</span>';

    // prepend (newest first)
    if (_list.firstChild) {
      _list.insertBefore(row, _list.firstChild);
    } else {
      _list.appendChild(row);
    }

    // trim to MAX_ROWS
    while (_list.children.length > MAX_ROWS) {
      _list.removeChild(_list.lastChild);
    }
  };

})();

var SK_CAT_LABELS_PAGE = {
  enclosure:        '飼育ケージ',
  lighting_uvb:     'UVBライト',
  lighting_basking: 'バスキングライト',
  heating:          '保温器具',
  filter:           'フィルター',
  substrate:        '床材',
  thermometer:      '温度・湿度の測定器',
  shelter:          'シェルター',
  water_dish:       '水入れ・水浴び容器',
  food:             'フード',
  supplements:      'サプリ',
  water_test: '水質検査用品',
  fixture: '照明用スタンド・器具',
  filter_media: 'ろ材',
  accessory: '飼育用品',
  temperature_control: '温度制御器',
};

var SK_TIER_LABEL_PAGE = {
  budget:   'コスパ重視',
  standard: '標準価格帯',
  premium:  '本格派',
};

// tier別 Amazon CTAボタン文言
var SK_TIER_CTA = {
  budget:   'Amazonで最安値をチェック →',
  standard: 'Amazonで購入候補を見る →',
  premium:  'Amazonで本格セットを見る →',
};

// 3段階タブ定義
var SK_TABS = [
  { id: 'essential', label: '低価格帯の候補',   icon: '✅', desc: '価格を抑えた用品を比較。容器や器具のサイズは個体に合わせて選びます',     tiers: ['budget'] },
  { id: 'comfort',   label: '標準価格帯の候補',   icon: '⭐', desc: '標準価格帯の用品を比較。成体まで使えるかは種と製品ごとに確認します', tiers: ['standard'] },
  { id: 'advanced',  label: '高価格帯の候補',   icon: '🏆', desc: '機能や仕様を比較。価格の高さだけで適合は決まりません', tiers: ['premium'] },
];

var SK_CAT_ORDER = [
  'enclosure', 'lighting_uvb', 'lighting_basking',
  'heating', 'filter', 'substrate', 'thermometer',
  'shelter', 'water_dish', 'food', 'supplements'
];

/**
 * 指定tierのピックリスト生成
 */
function generateKitByTier(equipmentKey, tier) {
  if (typeof PRODUCTS === 'undefined' || typeof EQUIPMENT_MAP === 'undefined') return [];
  if (!EQUIPMENT_MAP[equipmentKey]) return [];

  var result = [], seen = {};

  SK_CAT_ORDER.forEach(function(cat) {
    var pick = null;

    if (typeof getTierProduct === 'function') {
      // 指定tierを優先、なければ隣接tierにフォールバック
      var fallbacks = (tier === 'budget')
        ? ['budget', 'standard']
        : (tier === 'premium')
        ? ['premium', 'standard']
        : ['standard', 'budget'];

      for (var i = 0; i < fallbacks.length; i++) {
        var p = getTierProduct(equipmentKey, cat, fallbacks[i]);
        if (p && !seen[p.id]) { pick = p; break; }
      }
    }

    if (!pick) return;
    seen[pick.id] = true;
    result.push({ cat: cat, tier: tier, product: pick });
  });

  return result;
}

/**
 * priceRange から下限・上限を解析
 */
function parsePriceRange(priceRange) {
  if (!priceRange) return { low: 0, high: 0 };
  var s = priceRange.replace(/[¥,]/g, '');
  var m = s.match(/(\d+)[^\d]+(\d+)/);
  if (m) return { low: parseInt(m[1], 10), high: parseInt(m[2], 10) };
  var single = parseInt(s.match(/\d+/), 10) || 0;
  return { low: single, high: single };
}

function fmtYen(n) {
  return '¥' + n.toLocaleString('ja-JP');
}

var SK_MONTHLY_COST = {
  semi_aquatic_small:  '¥1,000〜2,000',
  semi_aquatic_medium: '¥1,500〜3,000',
  fully_aquatic:       '¥2,500〜5,000',
  box_turtle:          '¥2,000〜4,000',
  tortoise_dry_small:  '¥2,000〜4,000',
  tortoise_forest:     '¥3,000〜5,000',
  tortoise_dry_large:  '¥5,000〜10,000',
  japanese_pond:       '¥1,500〜3,000',
};

/**
 * Cost Box HTML 生成
 */
function renderCostBox(picks, opts) {
  var totalLow = 0, totalHigh = 0;
  var missingPriceCount = picks.filter(function(item) { return !item.product.priceRange; }).length;
  picks.forEach(function(item) {
    var r = parsePriceRange(item.product.priceRange);
    totalLow  += r.low;
    totalHigh += r.high;
  });
  var costText = (totalLow && totalHigh && totalLow !== totalHigh)
    ? fmtYen(totalLow) + '〜' + fmtYen(totalHigh)
    : totalLow ? fmtYen(totalLow) + '〜' : '—';

  var diff    = opts.difficulty || '—';
  var life    = opts.lifespan   || '—';
  var monthly = opts.monthlyCost || SK_MONTHLY_COST[opts.equipmentKey] || '¥1,000〜3,000';

  return '<div class="sk-cost-box">' +
    '<div class="sk-cost-title">📊 飼育コスト早見表</div>' +
    '<div class="sk-cost-grid">' +
      '<div class="sk-cost-item">' +
        '<div class="sk-cost-label">標準価格帯の候補合計</div>' +
        '<div class="sk-cost-value">' + costText + '</div>' +
        '<div class="sk-cost-sub">飼育開始にかかる総額ではありません' + (missingPriceCount ? '（価格未掲載' + missingPriceCount + '点を除く）' : '') + '</div>' +
      '</div>' +
      '<div class="sk-cost-item">' +
        '<div class="sk-cost-label">月額維持費</div>' +
        '<div class="sk-cost-value">' + monthly + '</div>' +
        '<div class="sk-cost-sub">電気代・フード等</div>' +
      '</div>' +
      '<div class="sk-cost-item">' +
        '<div class="sk-cost-label">難易度</div>' +
        '<div class="sk-cost-value sk-cost-diff">' + diff + '</div>' +
      '</div>' +
      '<div class="sk-cost-item">' +
        '<div class="sk-cost-label">' + (opts.lifespanLabel || '寿命目安') + '</div>' +
        '<div class="sk-cost-value">' + life + '</div>' +
      '</div>' +
    '</div>' +
    '<p class="sk-cost-note">※機材価格は目安です。Amazon価格は変動します。</p>' +
  '</div>';
}

/**
 * Phase 17 Sprint3: CVRバッジ判定
 * カテゴリ・tier・equipmentKeyから「クリックする理由」バッジを返す
 */
function getCvrBadge(item, equipmentKey) {
  var cat = item.cat || '';
  var tier = item.tier || 'budget';
  var ek = equipmentKey || '';

  // ── カテゴリ固有バッジ ──────────────────────────────────────
  if (cat === 'filter') {
    if (tier === 'budget')   return { icon: '💰', label: 'コスパ◎' };
    if (tier === 'premium')  return { icon: '🤫', label: '静音設計' };
    return { icon: '🧼', label: 'ニオイ対策' };
  }
  if (cat === 'lighting_uvb') {
    return { icon: '☀️', label: '照射条件を確認' };
  }
  if (cat === 'lighting_basking') {
    return { icon: '🔥', label: '照射先の温度を確認' };
  }
  if (cat === 'food') {
    if (tier === 'budget')   return { icon: '🔰', label: 'はじめての方向け' };
    if (tier === 'premium')  return { icon: '🌿', label: '高品質' };
    return { icon: '🐢', label: '定番フード' };
  }
  if (cat === 'enclosure') {
    if (tier === 'budget')   return { icon: '💰', label: 'サイズを確認' };
    if (tier === 'premium')  return { icon: '🏆', label: 'サイズを確認' };
    return { icon: '🔰', label: 'サイズを確認' };
  }
  if (cat === 'substrate') {
    var isDryTortoise = ek.indexOf('tortoise_dry') >= 0;
    if (tier === 'premium')  return isDryTortoise ? { icon: '🌿', label: '天然素材' } : { icon: '🌱', label: '高保湿' };
    return isDryTortoise ? { icon: '🏜️', label: '乾燥環境向け' } : { icon: '💰', label: 'コスパ◎' };
  }
  if (cat === 'thermometer') {
    return { icon: '📊', label: '管理の要' };
  }
  if (cat === 'heating') {
    return { icon: '🌡️', label: '冬の必需品' };
  }
  if (cat === 'shelter') {
    return { icon: '🏠', label: 'ストレス軽減' };
  }
  if (cat === 'supplements') {
    return { icon: '💊', label: '健康維持' };
  }

  // ── equipmentKey 系統バッジ（上書き） ─────────────────────
  var isAquatic  = ek.indexOf('aquatic') >= 0 || ek === 'japanese_pond';
  var isTortoise = ek.indexOf('tortoise') >= 0;
  var isBox      = ek === 'box_turtle';
  var isForest   = ek === 'tortoise_forest';

  if (isAquatic)  return { icon: '🐢', label: '水棲向け' };
  if (isTortoise) return { icon: '🌿', label: 'リクガメ向け' };
  if (isBox)      return { icon: '🍂', label: 'ハコガメ向け' };
  if (isForest)   return { icon: '🌲', label: 'ヤマガメ向け' };

  // ── fallback ───────────────────────────────────────────────
  if (tier === 'budget')   return { icon: '💰', label: 'コスパ◎' };
  if (tier === 'premium')  return { icon: '🏆', label: '本格仕様' };
  return { icon: '🔰', label: '定番' };
}

/**
 * 属性値のエスケープ（画像URL・alt をHTML属性へ入れるため）
 */
function _skAttr(v) {
  return String(v == null ? '' : v).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

/**
 * 商品画像ブロック（楽天公式APIの提供画像URLを直接参照する）
 *
 * 表示条件は「rakutenImageUrl があること」だけ。
 * rakutenImageUrl は同期側で available かつ同一性検証を通過した商品にしか
 * 書き込まれないため、search / pending の商品には構造的に画像が出ない。
 *
 * - 画像は保存・コピーせず、楽天の配信URLをそのまま参照する
 * - 壊れている既存の p.image（placeholder.webp）は使わない
 * - クリック先は必ず「その商品の楽天アフィリエイトURL」。Amazon へは繋がない
 * - 画像が無い商品は空文字を返し、カードは従来表示のまま
 */
function renderSkCardMedia(p, disableLink) {
  var src = p && p.rakutenImageUrl;
  if (!src || typeof src !== 'string') return '';

  // 画像は装飾。商品名は直下にテキストで出ており、遷移先も「楽天で見る」と同じなので、
  // alt を空にし wrapper を aria-hidden にして読み上げ・タブ移動の重複を避ける。
  var img = '<img class="sk-card-media-img" src="' + _skAttr(src) + '"' +
    ' alt="" loading="lazy" decoding="async" width="128" height="128">';

  // available のときだけリンク化する（rakutenUrl は available にしか無い）
  if (!disableLink && p.rakutenStatus === 'available' && p.rakutenUrl) {
    return '<a class="sk-card-media" href="' + _skAttr(p.rakutenUrl) + '"' +
      ' target="_blank" rel="nofollow sponsored noopener"' +
      ' data-provider="rakuten" data-mode="affiliate"' +
      ' data-product-id="' + _skAttr(p.id) + '"' +
      ' tabindex="-1" aria-hidden="true">' + img + '</a>';
  }
  return '<div class="sk-card-media" aria-hidden="true">' + img + '</div>';
}

/**
 * カード1枚のHTML
 */
function renderSkCard(item, speciesName, equipmentKey) {
  var p = item.product;
  if (p.turtleReferenceOnly) return '';
  var catLabel  = item.cat === 'thermometer' ? getMeasurementLabel(p) : (SK_CAT_LABELS_PAGE[item.cat] || item.cat);
  var tierLabel = SK_TIER_LABEL_PAGE[item.tier] || '比較候補';
  var tierCls   = item.tier === 'budget'  ? 'sk-badge-budget'
                : item.tier === 'premium' ? 'sk-badge-premium'
                : 'sk-badge-standard';
  var amazonPageMissing = typeof isAmazonOfferPageMissing === 'function' && isAmazonOfferPageMissing(p);
  var hasUrl = !amazonPageMissing && p.affiliateUrl && p.affiliateUrl !== '#';
  // Phase 36: 役割が分かるAmazon文言に統一（tier別の販促文言から、機能明示の文言へ）
  var eheim2217 = p.id === 'filter_canister_premium' && item.cat === 'filter' &&
    ((equipmentKey === 'semi_aquatic_medium' && item.tier === 'premium') ||
     (equipmentKey === 'fully_aquatic' && item.tier === 'standard'));
  var amazonCtaText = eheim2217 ? 'Amazonで周波数を確認 →' : 'Amazonで在庫・価格を見る →';

  // Amazon CTA
  var amazonBtn = hasUrl
    ? '<a class="sk-card-btn" href="' + p.affiliateUrl + '" target="_blank" rel="noopener noreferrer sponsored"' +
      ' data-cat="' + p.category + '" data-species="' + (speciesName||'') + '"' +
      ' data-asin="' + (p.asin||'') + '" data-tier="' + (item.tier||'standard') + '"' +
      ' data-equipment-key="' + (equipmentKey||'') + '" data-product-id="' + p.id + '"' +
      ' data-display-cat="' + _skProductDisplayCat(p, p.category) + '"' +
      ' data-provider="amazon"' +
      ' data-click-url="' + p.affiliateUrl + '">' + amazonCtaText + '</a>'
    : '<span class="sk-card-btn sk-card-btn--soon">' + ((amazonPageMissing || p.amazonLinkStatus === 'identity_review') ? 'Amazonの掲載先を確認中' : catLabel + 'は選定中') + '</span>';

  // ── Rakuten CTA: TASK 2 Dual CTA UX (CASE A/B/C/D) ──────────
  // CASE A: amazon + rakuten available → 2ボタン（Amazon primary, Rakuten secondary）
  // CASE B: amazon only → rakutenBtn = '' (hidden)
  // CASE C: rakuten pending → Coming Soon badge（非クリッカブル）
  // CASE D: neither → btn全体非表示
  var _rakStatus = p.rakutenStatus || 'pending';
  var _rakSearchUrl = (typeof getRakutenSearchUrl === 'function') ? getRakutenSearchUrl(p) : null;
  var showRakuten  = (typeof hasRakuten === 'function') && hasRakuten(p);
  var showRakSearch = _rakStatus === 'search' && !!_rakSearchUrl;
  var showRakPending = _rakStatus === 'pending' && hasUrl;  // CASE C: Amazon存在時のみbadge表示

  var rakutenBtn = '';
  if (showRakuten) {
    var isEheimRakuten50 = eheim2217 && p.rakutenItemCode === 'chanet:10034011' &&
      p.rakutenUrl.indexOf('pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fchanet%2F45560%2F&') !== -1;
    // CASE A: 楽天 available → セカンダリCTA（forest色）
    rakutenBtn = '<a class="sk-card-btn sk-card-btn--rakuten"' +
      ' href="' + p.rakutenUrl + '"' +
      ' target="_blank" rel="noopener noreferrer sponsored"' +
      ' aria-label="' + p.name + (isEheimRakuten50 ? ' 50Hz用' : '') + 'を楽天市場で見る"' +
      ' data-cat="' + p.category + '" data-species="' + (speciesName||'') + '"' +
      ' data-tier="' + (item.tier||'standard') + '"' +
      ' data-equipment-key="' + (equipmentKey||'') + '" data-product-id="' + p.id + '"' +
      ' data-display-cat="' + _skProductDisplayCat(p, p.category) + '"' +
      ' data-provider="rakuten" data-mode="affiliate"' +
      ' data-click-url="' + p.rakutenUrl + '">' +
      (isEheimRakuten50 ? '50Hz用を楽天で見る →' : '楽天で価格・ポイントを見る →') + '</a>';
  } else if (showRakSearch) {
    // CASE B\'(search): 楽天検索 → アウトラインセカンダリ
    rakutenBtn = '<a class="sk-card-btn sk-card-btn--rakuten-search"' +
      ' href="' + _rakSearchUrl + '"' +
      ' target="_blank" rel="noopener noreferrer"' +
      ' aria-label="' + p.name + 'を楽天市場で検索"' +
      ' data-cat="' + p.category + '" data-species="' + (speciesName||'') + '"' +
      ' data-tier="' + (item.tier||'standard') + '"' +
      ' data-equipment-key="' + (equipmentKey||'') + '" data-product-id="' + p.id + '"' +
      ' data-display-cat="' + _skProductDisplayCat(p, p.category) + '"' +
      ' data-provider="rakuten" data-mode="search"' +
      ' data-click-url="' + _rakSearchUrl + '">楽天で商品を探す →</a>';
  } // Case C (pending): show Amazon only — rakutenBtn stays ''
  // CASE D: neither → rakutenBtn = '' (nothing rendered)

  // 60Hz (2217410): URL generated by Rakuten Affiliate for Charm's exact item 182873.
  var eheim60Url = 'https://hb.afl.rakuten.co.jp/ichiba/553e4bd4.e4a88576.553e4bd5.4a4e1a33/?pc=https%3A%2F%2Fitem.rakuten.co.jp%2Fchanet%2F182873%2F&link_type=hybrid_url&ut=eyJwYWdlIjoiaXRlbSIsInR5cGUiOiJoeWJyaWRfdXJsIiwic2l6ZSI6IjI0MHgyNDAiLCJuYW0iOjEsIm5hbXAiOiJyaWdodCIsImNvbSI6MSwiY29tcCI6ImRvd24iLCJwcmljZSI6MSwiYm9yIjoxLCJjb2wiOjEsImJidG4iOjEsInByb2QiOjAsImFtcCI6ZmFsc2V9';
  var eheimRakuten60 = eheim2217
    ? '<a class="sk-card-btn sk-card-btn--rakuten" href="' + _skAttr(eheim60Url) + '"' +
      ' target="_blank" rel="noopener noreferrer sponsored"' +
      ' aria-label="EHEIM クラシック 2217 60Hz用を楽天市場で見る"' +
      ' data-cat="' + _skAttr(p.category) + '" data-species="' + _skAttr(speciesName || '') + '"' +
      ' data-tier="' + _skAttr(item.tier || 'standard') + '"' +
      ' data-equipment-key="' + _skAttr(equipmentKey || '') + '" data-product-id="' + _skAttr(p.id) + '"' +
      ' data-display-cat="' + _skAttr(_skProductDisplayCat(p, p.category)) + '"' +
      ' data-provider="rakuten" data-mode="affiliate" data-click-url="' + _skAttr(eheim60Url) + '">' +
      '60Hz用を楽天で見る →</a>'
    : '';
  var btn = eheim2217 ? rakutenBtn + eheimRakuten60 + amazonBtn : amazonBtn + rakutenBtn;

  var cardTierCls = item.tier === 'standard' ? ' sk-card--standard'
                 : item.tier === 'premium'  ? ' sk-card--premium'
                 : ' sk-card--budget';
  // Phase 17 Sprint3: CVRバッジ
  var cvrBadge = getCvrBadge(item, equipmentKey);
  var cvrBadgeHtml = '<span class="sk-cvr-badge">' + cvrBadge.icon + ' ' + cvrBadge.label + '</span>';

  // 用品リストのチェック。販売先の在庫や購入の確認ではない。
  // hasUrl または 楽天導線が無い(URLなし)商品でもチェックUI自体は表示（外部リンク未クリックでも手動確認できる）
  var _chkId = 'sk-chk-' + (equipmentKey || 'x') + '-' + (item.tier || 't') + '-' + p.id;
  var checkHtml =
    '<label class="sk-card-check" for="' + _chkId + '">' +
      '<input type="checkbox" class="sk-card-check-input" id="' + _chkId + '"' +
        ' data-sk-check="1">' +
      '<span class="sk-card-check-box" aria-hidden="true"></span>' +
      '<span class="sk-card-check-text">リストにチェック</span>' +
    '</label>';

  return '<div class="sk-card' + cardTierCls + '"' +
    ' data-sk-product="' + p.id + '" data-sk-tier="' + (item.tier || 'standard') + '">' +
    renderSkCardMedia(p, eheim2217) +
    '<div class="sk-cat-label-row">' +
      '<div class="sk-cat-label">' + catLabel + '</div>' +
      cvrBadgeHtml +
    '</div>' +
    '<span class="sk-card-badge ' + tierCls + '">' + tierLabel + '</span>' +
    '<div class="sk-card-name">' + p.name + '</div>' +
    '<div class="sk-card-price">' + (p.priceRange ? p.priceRange + '<span class="sk-price-note">（目安）</span>' : '価格は販売先で確認') + '</div>' +
    (p.why ? '<div class="sk-card-why">' + p.why + '</div>' : '') +
    (item.cat === 'enclosure' ? '<p class="sk-card-why">種ページの成体の飼育スペースと、製品の内寸を比べて選んでください。子ガメ用の容器は、成長後に買い替えが必要になることがあります。</p>' : '') +
    btn +
    checkHtml +
  '</div>';
}

/**
 * タブパネル1枚のHTML
 */
function renderTabPanel(tabDef, picks, speciesName, equipmentKey) {
  if (!picks.length) {
    return '<div class="sk-tab-panel" id="sk-panel-' + tabDef.id + '" role="tabpanel" hidden>' +
      '<p class="sk-empty">このカテゴリの商品は現在選定中です。</p>' +
    '</div>';
  }
  var cards = picks.map(function(item) {
    return renderSkCard(item, speciesName, equipmentKey);
  }).join('');

  // 用品リストのチェック数（初期0 / n商品）。
  var _n = picks.length;
  var progressHtml =
    '<div class="sk-progress" data-sk-progress data-sk-total="' + _n + '"' +
      ' role="status" aria-live="polite">' +
      '<span class="sk-progress-text">用品のチェック：<span class="sk-progress-done">0</span> / ' +
        _n + '商品</span>' +
      '<span class="sk-progress-complete" hidden>✓ すべての用品にチェックが入りました</span>' +
    '</div>';

  return '<div class="sk-tab-panel" id="sk-panel-' + tabDef.id + '" role="tabpanel"' +
    (tabDef.id !== 'comfort' ? ' hidden' : '') + '>' +
    '<p class="sk-tab-desc">' + tabDef.icon + ' ' + tabDef.desc + '</p>' +
    progressHtml +
    '<div class="sk-scroll">' + cards + '</div>' +
  '</div>';
}

/**
 * メインHTML生成
 */
// ── Bundle Summary ───────────────────────────────────────────
/**
 * 各tierのpicksから合計価格（低価格帯の合計）を算出し¥100単位に丸める
 */
function calcBundlePrice(picks) {
  var total = 0;
  picks.forEach(function(item) {
    if (item.product && item.product.priceRange) {
      total += parsePriceRange(item.product.priceRange).low;
    }
  });
  return Math.round(total / 100) * 100;
}

/**
 * Phase 20-E: バンドル価格レンジ計算（低・高）
 */
function calcBundlePriceRange(picks) {
  var low = 0, high = 0;
  picks.forEach(function(item) {
    if (item.product && item.product.priceRange) {
      var r = parsePriceRange(item.product.priceRange);
      low  += r.low  || 0;
      high += r.high || r.low || 0;
    }
  });
  return {
    low:  Math.round(low  / 100) * 100,
    high: Math.round(high / 100) * 100,
  };
}

/**
 * Phase 20-E: 節約額文字列（budget vs standard比較）
 */
function calcSavingsStr(thisLow, standardLow) {
  if (!thisLow || !standardLow) return '';
  var diff = standardLow - thisLow;
  if (diff > 0) return fmtYen(Math.round(diff / 100) * 100) + 'の価格差';
  return '';
}

/**
 * バンドルサマリーHTML生成（タブの上に表示）
 */
function renderBundleSummary(tabData, speciesName) {
  var BUNDLES = [
    {
      tabId:    'essential',
      tier:     'budget',
      idx:      0,
      label:    '低価格帯',
      icon:     '🌱',
      desc:     '低価格帯の用品候補。必要な大きさや性能を満たすか確認してください。',
      mod:      'sk-bundle--budget',
    },
    {
      tabId:    'comfort',
      tier:     'standard',
      idx:      1,
      label:    '標準価格帯',
      icon:     '⭐',
      desc:     '標準価格帯の用品候補。容器の広さは種ページの目安と照らし合わせてください。',
      mod:      'sk-bundle--standard',
      recommended: false,
    },
    {
      tabId:    'advanced',
      tier:     'premium',
      idx:      2,
      label:    '高価格帯',
      icon:     '🏆',
      desc:     '高価格帯の用品候補。大型種の成体には、別途飼育場が必要な場合があります。',
      mod:      'sk-bundle--premium',
    },
  ];

    // Phase 20-E: standard tierの価格を先算出（savings基準）
  var _stdPicks = tabData[1] ? tabData[1].picks : [];
  var _stdRange = calcBundlePriceRange(_stdPicks);

  var cards = BUNDLES.map(function(b) {
    var picks    = tabData[b.idx] ? tabData[b.idx].picks : [];
    var range    = calcBundlePriceRange(picks);
    var count    = picks.length;
    var missingPriceCount = picks.filter(function(item) { return !item.product.priceRange; }).length;
    var priceStr = range.low > 0
      ? (range.high > range.low
          ? fmtYen(range.low) + '〜' + fmtYen(range.high)
          : fmtYen(range.low) + '〜')
      : '価格お問い合わせ';
    var savingsStr  = (b.idx === 0 && !missingPriceCount && !_stdPicks.some(function(item) { return !item.product.priceRange; })) ? calcSavingsStr(range.low, _stdRange.low) : '';
    var savingsHtml = savingsStr
      ? '<div class="sk-bundle-savings">💰 スタンダードより' + savingsStr + '</div>'
      : '';
    var recBadge = b.recommended
      ? '<span class="sk-bundle-rec-badge">⭐ 最もおすすめ</span>'
      : '';

    // Phase 20-E: カテゴリプレビュー（最大4件 + 残数）
    var previewTags = picks.slice(0, 4).map(function(item) {
      return '<span class="sk-bundle-item-tag">' + _skProductDisplayCat(item.product, item.cat) + '</span>';
    }).join('');
    var moreTag = picks.length > 4
      ? '<span class="sk-bundle-item-more">+' + (picks.length - 4) + '点</span>'
      : '';
    var itemsHtml = '<div class="sk-bundle-items">' + previewTags + moreTag + '</div>';

    // Phase 36: 主CTA — 商品数連動文言。0件時はCTA非表示。
    // 旧quick-link CTA（1商品へ直リンクし「構成」表示と不一致）は誤解を招くため撤去。
    var ctaHtml = count > 0
      ? '<button class="sk-bundle-cta" type="button"' +
          ' data-bundle-panel="sk-panel-' + b.tabId + '"' +
          ' aria-label="' + b.label + 'の候補' + count + '商品を確認する">' +
          '候補の' + count + '商品を確認する →' +
        '</button>'
      : '';

    return '<div class="sk-bundle-card ' + b.mod + (b.recommended ? ' sk-bundle-card--rec' : '') + '"' +
      ' data-bundle-tab="sk-panel-' + b.tabId + '"' +
      ' data-bundle-tier="' + b.tier + '"' +
      ' data-bundle-price="' + range.low + '"' +
      ' data-bundle-price-high="' + range.high + '"' +
      ' data-bundle-count="' + count + '"' +
      ' data-species="' + (speciesName || '') + '">' +
      '<div class="sk-bundle-head">' +
        '<span class="sk-bundle-icon" aria-hidden="true">' + b.icon + '</span>' +
        '<span class="sk-bundle-label">' + b.label + recBadge + '</span>' +
      '</div>' +
      '<p class="sk-bundle-desc">' + b.desc + '</p>' +
      itemsHtml +
      '<div class="sk-bundle-meta">' +
        '<span class="sk-bundle-price">' + priceStr + '</span>' +
        '<span class="sk-bundle-count">' + count + '点の候補</span>' +
        (missingPriceCount ? '<span class="sk-price-note">価格未掲載' + missingPriceCount + '点を除く合計</span>' : '') +
      '</div>' +
      savingsHtml +
      ctaHtml +
    '</div>';
  }).join('');

  return '<div class="sk-bundle-summary" role="region" aria-label="構成別セットガイド">' +
    '<p class="sk-bundle-eyebrow">価格帯ごとに用品を比較</p>' +
    '<div class="sk-bundle-grid">' + cards + '</div>' +
  '</div>';
}

function renderHomeEquipmentNote(opts) {
  if (opts.slug !== 'home-hinge-back-tortoise' && opts.name !== 'ホームセオレガメ') return '';
  return '<aside class="sk-hint sk-home-conditions"><strong>ホームセオレでは、湿った床と水場まで考えて選びます</strong>' +
    '<p>価格帯は飼育段階ではありません。45cm・90cmの容器を成体用として選ばず、本サイトの成体120cm級という目安と、隠れ家・水場を置いた後の床面積を確認してください。</p>' +
    '<details><summary>床材の量・水場・保温を確認する</summary>' +
    '<p>湿らせたバークやヤシガラに落ち葉を重ねる飼育例があります。デザートベースも湿り具合を見ながら使える天然土です。赤玉土・ソイル・バークも、商品名だけで決めず、加温した状態で湿り気を保てるかを見ます。水浸しにするのではなく、換気と清掃も続けます。</p>' +
    '<p>床材の価格は掲載された袋・商品単位です。合計にはケージに必要な袋数を反映していません。必要量の目安は「内底面の長さcm × 幅cm × 敷く厚さcm ÷ 1,000」でLに換算できます。水場などを除く実際の敷く面積で計算してください。kg表示の土は、そのままLに換算できません。</p>' +
    '<p>デザートベースのメーカー使用目安は厚さ3〜5cmで、種により量・湿度を調整する指定です。これはホームセオレの産卵床まで満たす厚さの指定ではありません。掘れる深さを取った飼育例とは分けて考えます。</p>' +
    '<p>水入れが一覧にない場合も、飲んだり体を浸したりできる水場は必要です。浅く出入りしやすい容器を体格に合わせて用意します。飲み水用の小皿だけで全身浴まで兼ねられるとは限りません。</p>' +
    '<p>底面ヒーターは補助加温です。厚く敷いた床材の下や機器の表示温度だけで判断せず、亀がいる床面・隠れ家・空気の温度を確認します。器具の取り付け方とサーモスタットの使用可否は各メーカーの説明に従ってください。UVBは商品名の数字だけで比較せず、設置距離・網の有無・日陰を確認します。</p>' +
    '<p>診断の入口によって候補の組み合わせが異なるため、上の条件はどの価格帯にも当てはめてください。価格が高いほど本種に適した一式になる、という一覧ではありません。</p>' +
    '<p>参考：<a href="https://product.gex-fp.co.jp/exoterra/index.php?cid=417&amp;id=2184&amp;m=ProductListDetail" target="_blank" rel="noopener">GEXの床材の使い方</a> / <a href="https://herpetoculturenetwork.com/homeana-at-home-care-and-breeding-of-kinixys-homeana/" target="_blank" rel="noopener">ホームセオレの飼育・繁殖例</a> / <a href="https://pitateki.com/faq.html" target="_blank" rel="noopener">底面ヒーターの使用条件</a></p>' +
    '</details></aside>';
}

function renderStarterKitHtmlV2(equipmentKey, opts) {
  var speciesName = opts.name || '';
  var heading = speciesName ? (speciesName + 'の飼育セットガイド') : '飼育セットガイド';

  // ── 水質管理メッセージ（水棲・半水棲系のみ表示。リクガメには出さない） ──
  var _ek = equipmentKey || '';
  var _isAquaticKit = (_ek.indexOf('aquatic') >= 0) || (_ek === 'japanese_pond');
  var _isTortoiseKit = (_ek.indexOf('tortoise') >= 0);
  var waterCareHtml = '';
  if (_isAquaticKit && !_isTortoiseKit) {
    waterCareHtml =
      '<div class="sk-watercare" style="margin:0 0 20px;padding:16px 18px;border-radius:12px;background:#eef7fb;border:1px solid #cfe6f0;">' +
        '<div style="font-weight:700;font-size:15px;color:#1a5f7a;margin-bottom:8px;">💧 機材の前に：水質管理でいちばん大切なこと</div>' +
        '<p style="margin:0 0 8px;font-size:14px;line-height:1.7;color:#333;">水棲ガメにとって最も理想的な水質管理は、<strong>毎日少量でも新しい水に交換すること</strong>です。水換えは、アンモニアや雑菌、臭いの原因を直接取り除ける、最も確実な方法です。</p>' +
        '<p style="margin:0 0 8px;font-size:14px;line-height:1.7;color:#333;">フィルターは水換えの代わりになる道具ではなく、<strong>水換えの負担を減らし、水質を安定させる補助器具</strong>です。どんな高性能フィルターでも、水換えを完全になくすことはできません。</p>' +
        '<p style="margin:0;font-size:14px;line-height:1.7;color:#333;">そのうえで、毎日の水換えが難しい方には、ろ過能力の高いフィルターがおすすめです。下記のセットを参考にしてください。</p>' +
      '</div>';
  }

  // 各タブのpicks生成
  var tabData = SK_TABS.map(function(tab) {
    var picks = generateKitByTier(equipmentKey, tab.tiers[0]);
    return { tab: tab, picks: picks };
  });

  // Cost Box は推奨セット(standard)のpicksで計算（Phase 32-A1b: default tab=comfortと一致）
  var essentialPicks = tabData[1].picks;
  var costBoxHtml = renderCostBox(essentialPicks, opts);

  // Bundle Summary（タブ上部）
  var bundleSummaryHtml = renderBundleSummary(tabData, speciesName);
  var controlNoteHtml = '';
  if (equipmentKey === 'tortoise_forest' || equipmentKey === 'box_turtle') {
    controlNoteHtml = '<aside class="sk-hint"><strong>保温器具と温度制御器は別のものです</strong>' +
      '<p>タイマーサーモRTT-1は接続した器具を制御する製品で、本体は発熱しません。上の候補合計には含めていません。必要な場合は、接続する保温器具の説明書を先に確認してください。</p>' +
      '<p>この一覧のピタリ適温プラスは、メーカーがサーモスタットとの接続を推奨していません。この2製品を組み合わせる案内ではありません。</p>' +
      '<p><a href="https://product.gex-fp.co.jp/exoterra/?cid=407&amp;id=984&amp;m=ProductListDetail" target="_blank" rel="noopener">GEXの温度制御器の説明</a> / ' +
      '<a href="https://pitateki.com/faq.html" target="_blank" rel="noopener">ピタリ適温プラスの接続条件</a></p></aside>';
  }

  // タブボタン
  var tabBtns = SK_TABS.map(function(tab, i) {
    var isDefault = (tab.id === 'comfort');
    var extraCls = isDefault ? ' sk-tab-btn--recommended' : '';
    return '<button class="sk-tab-btn' + (isDefault ? ' sk-tab-btn--active' : '') + extraCls + '"' +
      ' data-target="sk-panel-' + tab.id + '"' +
      ' role="tab" aria-selected="' + (isDefault ? 'true' : 'false') + '">' +
      tab.icon + ' ' + tab.label +
      '' +
    '</button>';
  }).join('');

  // パネル
  var panels = tabData.map(function(d) {
    return renderTabPanel(d.tab, d.picks, speciesName, equipmentKey);
  }).join('');

  return '<section class="sk-section" aria-label="' + heading + '">' +
    '<div class="sk-inner">' +
      '<h2 class="sk-heading-main">' + heading + '</h2>' +
      waterCareHtml +
      (_isAquaticKit ? '<p class="sk-hint sk-water-heater-safety"><strong>水中ヒーターを買う前に：</strong>観賞魚専用の製品はこのセットに含みません。加温が必要なら、カメに使えるか、水槽の実水量と最低水位に合うかを確認してください。<a href="/guides/temperature-guide.html#products">水中ヒーターの選び方</a></p>' : '') +
      costBoxHtml +
      '<p class="sk-hint sk-cost-scope">合計は掲載した商品単位の価格です。床材の必要袋数や、別売の照明器具・取り付け用品は含まれていない場合があります。ランプは対応する器具、床材は実際に敷く面積と厚さを確認してください。</p>' +
      '<p class="sk-hint">容器は、価格より先に今の甲長と成体に必要な広さを確認しましょう。小さく始める場合は成長に合わせて広げます。下の用品は比較候補で、そのまま一式そろえれば飼えるという意味ではありません。</p>' +
      renderHomeEquipmentNote(opts) +
      bundleSummaryHtml +
      controlNoteHtml +
      '<div class="sk-tabs" role="tablist">' + tabBtns + '</div>' +
      panels +
      '<p class="sk-disclaimer">※Amazonアソシエイトリンクを含みます　価格は目安です（変動あり）</p>' +
    '</div>' +
  '</section>';
}

/**
 * タブ切り替えイベント設定
 */
function initSkTabs(root, species, _ctx) {
  var _srcPage = (_ctx && _ctx.sourcePage) || 'species';
  var btns = root.querySelectorAll('.sk-tab-btn');
  var panels = root.querySelectorAll('.sk-tab-panel');
  // tab_id → tab_type / selected_tier マップ
  var TAB_META = {
    'sk-panel-essential': { tab_type: 'essential', selected_tier: 'budget' },
    'sk-panel-comfort':   { tab_type: 'comfort',   selected_tier: 'standard' },
    'sk-panel-advanced':  { tab_type: 'advanced',  selected_tier: 'premium' },
  };
  // 現在アクティブなtab状態をclosureで保持（click handler側で参照）
  // Phase 25-D: デフォルト表示タブをcomfort(推奨/standard)に変更したため、初期値もcomfortに整合
  var _currentMeta = TAB_META['sk-panel-comfort'];
  btns.forEach(function(btn) {
    btn.addEventListener('click', function() {
      var target = btn.dataset.target;
      _currentMeta = TAB_META[target] || {};
      btns.forEach(function(b) {
        b.classList.toggle('sk-tab-btn--active', b === btn);
        b.setAttribute('aria-selected', b === btn ? 'true' : 'false');
      });
      panels.forEach(function(p) {
        var show = p.id === target;
        if (show) p.removeAttribute('hidden');
        else p.setAttribute('hidden', '');
      });
      if (typeof gtag === 'function') {
        var meta = TAB_META[target] || {};
        // 既存イベント（維持）
        gtag('event', 'starter_kit_tab', {
          tab_id:           target,
          tab_type:         meta.tab_type      || 'unknown',
          selected_tier:    meta.selected_tier || 'unknown',
          species_name:     _skStr(species && species.name),
          species:          _skStr(species && species.name),
          equipment_key:    _skStr(species && species.equipmentKey),
          page_path:        _skPagePath(),
          affiliate_platform: 'amazon',
          route:            _skRoute(),
          source_page:      _srcPage,
        });
        window.KAME_GA_DEBUG_LOG('starter_kit_tab', {
          tab_type: meta.tab_type, selected_tier: meta.selected_tier,
          species: _skStr(species && species.name), page_path: _skPagePath(),
        });
        // 追加イベント
        gtag('event', 'starter_kit_tier_click', {
          tab_id:           target,
          tab_type:         meta.tab_type      || 'unknown',
          selected_tier:    meta.selected_tier || 'unknown',
          species:          _skStr(species && species.name),
          equipment_key:    _skStr(species && species.equipmentKey),
          page_path:        _skPagePath(),
          affiliate_platform: 'amazon',
          route:            _skRoute(),
          source_page:      _srcPage,
        });
        window.KAME_GA_DEBUG_LOG('starter_kit_tier_click', {
          tab_type: meta.tab_type, selected_tier: meta.selected_tier,
          species: _skStr(species && species.name), page_path: _skPagePath(),
        });
        // Phase 20-E: bundle_tier_switch
        gtag('event', 'bundle_tier_switch', {
          species:       _skStr(species && species.name),
          bundle_tier:   meta.selected_tier || 'unknown',
          equipment_key: _skStr(species && species.equipmentKey),
          page_path:     _skPagePath(),
          route:         _skRoute(),
          source_page:      _srcPage,
        });
        window.KAME_GA_DEBUG_LOG('bundle_tier_switch', {
          species: _skStr(species && species.name),
          bundle_tier: meta.selected_tier || 'unknown',
          equipment_key: _skStr(species && species.equipmentKey),
        });
      }
    });
  });
  // _currentMeta をmountStarterKit側に返す
  return { getMeta: function() { return _currentMeta; } };
}

/**
 * DOMにマウント（後方互換維持 + V2拡張）
 * @param {{ equipmentKey, name, difficulty, lifespan, monthlyCost }} species
 * @param {string} [mountId]
 * @param {{ sourcePage?: string, affiliateLocation?: string }} [analyticsCtx]
 *   analyticsCtx.sourcePage       — GA4 source_page param (default: 'species')
 *   analyticsCtx.affiliateLocation — GA4 location param in affiliate_click (default: 'starter_kit')
 */
/**
 * 楽天ウェブサービス公式クレジット（必須表示）
 *
 * 楽天APIから取得した情報（商品画像・商品URL）をページに表示するため、
 * 楽天が指定する Attribution Snippet の表示義務がある。
 *
 * 重要: 下の SNIPPET は楽天指定のHTMLそのままである。改変しない。
 * （ラップ用の div と日本語ラベルはスニペットの外側に置いている）
 *
 * 1ページに1回だけ描画する。window フラグで setup-products.js と共有し、
 * 同じページで二重に出ないようにしている。
 */
var RAKUTEN_ATTRIBUTION_SNIPPET =
  '<!-- Rakuten Web Services Attribution Snippet FROM HERE -->' +
  '<a href="https://developers.rakuten.com/" target="_blank">Supported by Rakuten Developers</a>\n\n' +
  '<!-- Rakuten Web Services Attribution Snippet TO HERE -->';

function renderRakutenAttribution() {
  try {
    if (window.__kameRakutenAttributionRendered) return '';
    window.__kameRakutenAttributionRendered = true;
  } catch (e) { /* window 不在環境では素通し */ }
  // インラインstyleで出す。ガイドページは starter-kit.css を読み込まないため、
  // 外部CSSに依存せず「実画面で必ず見える」ことを保証する。
  return '<p class="kame-rakuten-attribution" style="font-size:0.875rem;line-height:1.8;margin:14px 0 0;color:#5a5a52;padding-top:10px;border-top:1px solid rgba(0,0,0,.07);">' +
    '商品画像・商品情報の提供: ' + RAKUTEN_ATTRIBUTION_SNIPPET +
    '</p>';
}

function mountStarterKit(species, mountId, analyticsCtx) {
  var rootId = mountId || 'starter-kit-root';
  var root = document.getElementById(rootId);
  // Phase 31-C2a: analytics context — defaults preserve species-page behavior
  var _ctx = analyticsCtx || {};
  var _srcPage  = _ctx.sourcePage         || 'species';
  var _affLoc   = _ctx.affiliateLocation   || 'starter_kit';
  if (!root) return;
  if (!species || !species.equipmentKey) { root.style.display = 'none'; return; }

  var html = renderStarterKitHtmlV2(species.equipmentKey, species);
  if (!html) { root.style.display = 'none'; return; }

  root.innerHTML = html + renderRakutenAttribution();
  // Add reviewed photos after the actual kit has been mounted (including diagnosis rerenders).
  if (root.ownerDocument && root.querySelector('.sk-card[data-sk-product]')) {
    import('./catalog-photos.js').then(function (module) {
      module.renderCatalogPhotos(root, PRODUCTS);
    }).catch(function () { /* The existing text and purchase controls stay usable offline. */ });
  }
  var _tabCtrl = initSkTabs(root, species, _ctx);

  // ── Bundle card click: scroll-to-tab + GA4 ───────────────
  root.querySelectorAll('.sk-bundle-card').forEach(function(card) {
    card.querySelector('.sk-bundle-cta').addEventListener('click', function() {
      var targetPanelId = card.dataset.bundleTab;
      var tier          = card.dataset.bundleTier;
      var price         = parseInt(card.dataset.bundlePrice, 10) || 0;
      var count         = parseInt(card.dataset.bundleCount,  10) || 0;
      var sName         = card.dataset.species || _skStr(species && species.name);

      // Activate matching tab
      var btn = root.querySelector('.sk-tab-btn[data-target="' + targetPanelId + '"]');
      if (btn) btn.click();

      // Smooth-scroll to tabs（未対応環境でも後続処理を止めない）
      var tabsEl = root.querySelector('.sk-tabs');
      if (tabsEl && typeof tabsEl.scrollIntoView === 'function') {
        try { tabsEl.scrollIntoView({ behavior: 'smooth', block: 'start' }); } catch (e) {}
      }

      // GA4
      if (typeof gtag === 'function') {
        // Phase 36: 新規 — バンドル(構成)を開いた計測。既存イベント設計に整合。
        gtag('event', 'starter_kit_bundle_open', {
          species:          _skStr(sName),
          equipment_key:    _skStr(species && species.equipmentKey),
          tier:             tier,
          bundle_item_count: count,
          source_page:      _srcPage,
          page_path:        _skPagePath(),
        });
        window.KAME_GA_DEBUG_LOG('starter_kit_bundle_open', {
          species: _skStr(sName), tier: tier,
          bundle_item_count: count, source_page: _srcPage,
        });
        // Phase 20-E: bundle_click (canonical) — 維持
        gtag('event', 'bundle_click', {
          species:          _skStr(sName),
          bundle_tier:      tier,
          equipment_key:    _skStr(species && species.equipmentKey),
          estimated_price:  price,
          product_count:    count,
          page_path:        _skPagePath(),
          route:            _skRoute(),
          source_page:      _srcPage,
        });
        // Legacy (backward compat)
        gtag('event', 'bundle_card_click', {
          species:         _skStr(sName),
          bundle_type:     tier,
          estimated_price: price,
          product_count:   count,
          page_path:       _skPagePath(),
          route:           _skRoute(),
          source_page:      _srcPage,
        });
        window.KAME_GA_DEBUG_LOG('bundle_click', {
          species: _skStr(sName), bundle_tier: tier,
          equipment_key: _skStr(species && species.equipmentKey),
          estimated_price: price, product_count: count,
        });
      }
    });
  });

  if (typeof gtag === 'function') {
    var essentialPicks = generateKitByTier(species.equipmentKey, 'budget');
    gtag('event', 'starter_kit_shown', {
      species_name:     _skStr(species.name),
      species:          _skStr(species.name),
      equipment_key:    _skStr(species.equipmentKey),
      card_count:       essentialPicks.length,
      page_path:        _skPagePath(),
      affiliate_platform: 'amazon',
      route:            _skRoute(),
      source_page:      _srcPage,
    });
    window.KAME_GA_DEBUG_LOG('starter_kit_shown', {
      species: _skStr(species.name), equipment_key: _skStr(species.equipmentKey),
      page_path: _skPagePath(),
    });

    // Phase 20-E: bundle_view — fired once on kit mount
    var _bvBudget = calcBundlePriceRange(generateKitByTier(species.equipmentKey, 'budget'));
    var _bvStd    = calcBundlePriceRange(generateKitByTier(species.equipmentKey, 'standard'));
    var _bvPrem   = calcBundlePriceRange(generateKitByTier(species.equipmentKey, 'premium'));
    gtag('event', 'bundle_view', {
      species:              _skStr(species.name),
      equipment_key:        _skStr(species.equipmentKey),
      bundle_tier:          'all',
      budget_price_low:     _bvBudget.low,
      standard_price_low:   _bvStd.low,
      premium_price_low:    _bvPrem.low,
      page_path:            _skPagePath(),
      route:                _skRoute(),
      source_page:      _srcPage,
    });
    window.KAME_GA_DEBUG_LOG('bundle_view', {
      species: _skStr(species.name), equipment_key: _skStr(species.equipmentKey),
      budget_price_low: _bvBudget.low, standard_price_low: _bvStd.low,
    });
  }

  // ── Phase 36: 購入確認チェックリスト制御 ────────────────────
  // 進捗表示を更新（パネル単位）。localStorage永続化はしない（セッション内のみ）。
  function _skUpdateProgress(panel) {
    if (!panel) return;
    var prog = panel.querySelector('[data-sk-progress]');
    if (!prog) return;
    var total = parseInt(prog.getAttribute('data-sk-total'), 10) || 0;
    var done = panel.querySelectorAll('.sk-card-check-input:checked').length;
    var doneEl = prog.querySelector('.sk-progress-done');
    if (doneEl) doneEl.textContent = String(done);
    var completeEl = prog.querySelector('.sk-progress-complete');
    var allDone = (total > 0 && done >= total);
    if (completeEl) {
      if (allDone) completeEl.removeAttribute('hidden');
      else completeEl.setAttribute('hidden', '');
    }
    prog.classList.toggle('sk-progress--complete', allDone);
  }
  // カードのチェック状態を反映
  function _skSetConfirmed(card, confirmed) {
    if (!card) return;
    var input = card.querySelector('.sk-card-check-input');
    if (input && input.checked !== confirmed) input.checked = confirmed;
    card.classList.toggle('sk-card--confirmed', !!confirmed);
    var panel = card.closest('.sk-tab-panel');
    _skUpdateProgress(panel);
  }
  // チェックボックス手動操作
  root.querySelectorAll('.sk-card-check-input').forEach(function(input) {
    input.addEventListener('change', function() {
      var card = input.closest('.sk-card');
      _skSetConfirmed(card, input.checked);
    });
  });

  // クリックトラッキング
  root.querySelectorAll('.sk-card-btn[href]').forEach(function(a) {
    a.addEventListener('click', function() {
      // 販売先リンクを押したら、この用品にチェックを入れる。
      // （リンク自体は無効化せず、従来どおり新しいタブで開く）
      var _card = a.closest('.sk-card');
      if (_card) _skSetConfirmed(_card, true);
      if (typeof gtag === 'function') {
        // 既存イベント（維持）
        var _clickMeta = (_tabCtrl && _tabCtrl.getMeta) ? _tabCtrl.getMeta() : {};
        // Fix E: _provider/_mode を最初に宣言（参照前に定義）
        var _provider = a.dataset.provider || 'amazon';
        var _mode = a.dataset.mode || (_provider === 'amazon' ? 'affiliate' : 'search');
        gtag('event', 'starter_kit_click', {
          species_name:       _skStr(a.dataset.species),
          species:            _skStr(a.dataset.species),
          category:           _skStr(a.dataset.cat),
          product_category:   _skStr(a.dataset.cat),
          display_category:   a.dataset.displayCat || _skDisplayCat(a.dataset.cat),
          asin:               a.dataset.asin       || null,
          selected_tier:      _skStr(a.dataset.tier),
          tab_type:           _clickMeta.tab_type  || 'unknown',
          equipment_key:      _skStr(a.dataset.equipmentKey),
          product_id:         _skStr(a.dataset.productId),
          page_path:          _skPagePath(),
          affiliate_platform: _provider || 'amazon',
          route:              _skRoute(),
          source_page:      _srcPage,
        });
        // 既存イベント（維持）
        gtag('event', 'starter_kit_cta_click', {
          species:            _skStr(a.dataset.species),
          category:           _skStr(a.dataset.cat),
          product_category:   _skStr(a.dataset.cat),
          display_category:   a.dataset.displayCat || _skDisplayCat(a.dataset.cat),
          asin:               a.dataset.asin       || null,
          selected_tier:      _skStr(a.dataset.tier),
          tab_type:           _clickMeta.tab_type  || 'unknown',
          equipment_key:      _skStr(a.dataset.equipmentKey),
          product_id:         _skStr(a.dataset.productId),
          click_url:          a.dataset.clickUrl   || a.href,
          page_path:          _skPagePath(),
          affiliate_platform: _provider || 'amazon',
          route:              _skRoute(),
          source_page:      _srcPage,
        });
        // Phase 28-C: 統一affiliate_clickイベント（canonical schema、amazon_outbound_clickとの二重発火を解消）
        gtag('event', 'affiliate_click', {
          provider:       _provider,
          location:       _affLoc,
          category:       _skStr(a.dataset.cat) || 'unknown',
          product_id:     _skStr(a.dataset.productId) || a.dataset.asin || '',
          species_slug:   _skStr(a.dataset.species),
          tier:           _skStr(a.dataset.tier),
        });
        // Debug log: 1 entry per click (summary)
        window.KAME_GA_DEBUG_LOG('starter_kit_click', {
          species: _skStr(a.dataset.species),
          category: _skStr(a.dataset.cat),
          display_category: a.dataset.displayCat || _skDisplayCat(a.dataset.cat),
          asin: a.dataset.asin || null,
          selected_tier: _skStr(a.dataset.tier),
          tab_type: (_tabCtrl && _tabCtrl.getMeta) ? (_tabCtrl.getMeta().tab_type || 'unknown') : 'unknown',
          product_id: _skStr(a.dataset.productId),
          page_path: _skPagePath(),
          affiliate_platform: 'amazon',
        });
      }
    });
  });
}

// 後方互換 alias
function generateStarterKit(equipmentKey) {
  return generateKitByTier(equipmentKey, 'budget');
}
function generateStarterKitForEquipmentKey(equipmentKey) {
  return generateKitByTier(equipmentKey, 'budget');
}
function renderStarterKitHtml(picks, speciesName, equipmentKey) {
  // V1後方互換（単一tierリスト表示）
  if (!picks || !picks.length) return '';
  var heading = speciesName ? (speciesName + 'のおすすめ飼育セット') : 'おすすめ飼育セット';
  var cards = picks.map(function(item) {
    return renderSkCard(item, speciesName, equipmentKey);
  }).join('');
  return '<section class="sk-section" aria-label="' + heading + '">' +
    '<div class="sk-inner">' +
      '<h2 class="sk-heading-main">' + heading + '</h2>' +
      '<div class="sk-scroll">' + cards + '</div>' +
      '<p class="sk-disclaimer">※Amazonアソシエイトリンクを含みます</p>' +
    '</div>' +
  '</section>';
}

