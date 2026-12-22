const missing = ['B0858Y7XJX', 'B09KLRGC1Y', 'B0CDLG5XF3', 'B0CZ42FLXM'];

export function reviewedAmazonHoldCatalog(source) {
  return source + "\n// Amazon JP returned page-not-found for these four known offers on 2026-12-22.\n// Keep the master ASIN and URL for the read-only catalog check; never render them as active CTAs.\nfunction isAmazonOfferPageMissing(product) {\n  return ['B0858Y7XJX', 'B09KLRGC1Y', 'B0CDLG5XF3', 'B0CZ42FLXM'].includes(product?.asin);\n}\n";
}

export function reviewedAmazonHoldRenderer(source) {
  return source.replace("  var hasUrl = p.affiliateUrl && p.affiliateUrl !== '#';",
    "  var amazonPageMissing = typeof isAmazonOfferPageMissing === 'function' && isAmazonOfferPageMissing(p);\n  var hasUrl = !amazonPageMissing && p.affiliateUrl && p.affiliateUrl !== '#';")
    .replace("p.amazonLinkStatus === 'identity_review' ?", "(amazonPageMissing || p.amazonLinkStatus === 'identity_review') ?");
}

export function reviewedAmazonHoldCard(html) {
  return html.replace(/<a class="sk-card-btn" href="https:\/\/www\.amazon\.co\.jp\/dp\/([A-Z0-9]{10})\?tag=kamelife090e-22"[^>]*>[^<]*<\/a>/g,
    (link, asin) => missing.includes(asin) ? '<span class="sk-card-btn sk-card-btn--soon">Amazonの掲載先を確認中</span>' : link);
}
