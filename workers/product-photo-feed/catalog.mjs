export const endpoint = 'https://klg-amazon-photo-staging-20261129.gagalife04291225.workers.dev';
export const identity = {
  "B000NGQZU0": [
    [
      "テトラ",
      "tetra"
    ],
    [
      "レプトフィルター"
    ],
    [
      "10i"
    ]
  ],
  "B00BF91SQK": [
    [
      "グラステラリウム"
    ],
    [
      "6030"
    ]
  ],
  "B00BUFVR56": [
    [
      "レプティランプボウル",
      "repti ramp"
    ],
    [
      "rrb-11",
      "large",
      "lg"
    ]
  ],
  "B00BR05SFO": [
    [
      "カメプロス"
    ],
    [
      "沈下"
    ],
    [
      "120g"
    ]
  ],
  "B0F31XT1KJ": [
    [
      "レプトミンスーパー"
    ],
    [
      "大粒"
    ],
    [
      "260g"
    ]
  ]
};
export const lifetime = 24 * 60 * 60 * 1000 - 60000;
export function validPair(asin, pair) {
  try {
    const image = new URL(pair.url), link = new URL(pair.detailUrl);
    return image.origin === 'https://m.media-amazon.com' && !image.username && !image.password && !image.search && !image.hash && /^\/images\/I\/[\w%+.,-]+\.(jpg|jpeg|png|webp)$/i.test(image.pathname) &&
      link.origin === 'https://www.amazon.co.jp' && !link.username && !link.password && !link.hash && ['/dp/'+asin,'/dp/'+asin+'/','/gp/product/'+asin,'/gp/product/'+asin+'/'].includes(link.pathname) && link.searchParams.getAll('tag').join(',') === 'kamelife090e-22';
  } catch { return false; }
}
