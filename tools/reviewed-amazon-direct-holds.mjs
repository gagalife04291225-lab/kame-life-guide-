const missing = ['B0858Y7XJX', 'B09KLRGC1Y', 'B0CDLG5XF3', 'B0CZ42FLXM', 'B000NGQZU0'];
const oldName = 'テトラ レプトフィルター 10i';
const newName = 'テトラ レプトフィルター 25844（参考候補）';
const oldWhy = 'カメ飼育専用設計。浅い水位でも稼働し物理・生物・化学の3段ろ過を実現';
const newWhy = '米国メーカーの爬虫類用フィルター。日本向けの定格・購入先は確認できていません。';

export function reviewedAmazonHoldCatalog(source) {
  return source.replace("name: '" + oldName + "',", "name: '" + newName + "',").replace("why: '" + oldWhy + "',", "why: '" + newWhy + "',") + "\n// Amazon JP returned page-not-found for these four known offers on 2026-12-22.\n// Keep the master ASIN and URL for the read-only catalog check; never render them as active CTAs.\nfunction isAmazonOfferPageMissing(product) {\n  return ['B0858Y7XJX', 'B09KLRGC1Y', 'B0CDLG5XF3', 'B0CZ42FLXM'].includes(product?.asin);\n}\n\n// On 2026-12-23 the selected offer showed no stock or restock plan (model 25844).\n// This is not a missing page or proven end of production. Preserve the ASIN for rechecks.\nfunction isAmazonOfferOnHold(product) {\n  return isAmazonOfferPageMissing(product) || product?.asin === 'B000NGQZU0';\n}\n";
}

export function reviewedAmazonHoldRenderer(source) {
  return source.replace("  var hasUrl = p.affiliateUrl && p.affiliateUrl !== '#';",
    "  var amazonPageMissing = typeof isAmazonOfferOnHold === 'function' && isAmazonOfferOnHold(p);\n  var hasUrl = !amazonPageMissing && p.affiliateUrl && p.affiliateUrl !== '#';")
    .replace("p.amazonLinkStatus === 'identity_review' ?", "(amazonPageMissing || p.amazonLinkStatus === 'identity_review') ?");
}

export function reviewedAmazonHoldCard(html) {
  return html.replaceAll(oldName,newName).replaceAll(oldWhy,newWhy).replace(/<a class="sk-card-btn" href="https:\/\/www\.amazon\.co\.jp\/dp\/([A-Z0-9]{10})\?tag=kamelife090e-22"[^>]*>[^<]*<\/a>/g,
    (link, asin) => missing.includes(asin) ? '<span class="sk-card-btn sk-card-btn--soon">Amazonの掲載先を確認中</span>' : link);
}
