// One-off, read-only Rakuten lookup that prints candidates to the job log.
// The artifact host is unreachable from the review session, so the findings go
// to the log, which api.github.com serves. Writes no file and changes no record.
// Rakuten item names, item codes, thumbnails and affiliate links are already
// published in js/reviewed-product-photos.js, so the log adds no new secret.
import fs from 'node:fs';
import { setTimeout as sleep } from 'node:timers/promises';
import helpers from './update-rakuten.js';

const rows = JSON.parse(fs.readFileSync(new URL('./photo-candidate-terms.json', import.meta.url), 'utf8'));
const secrets = [process.env.RAKUTEN_APP_ID, process.env.RAKUTEN_ACCESS_KEY].filter(Boolean);
const safe = (text) => secrets.reduce((acc, value) => acc.split(value).join('***'), String(text));

// A row marked searchPage checks what a reader actually reaches on Rakuten's own
// search page, which the API's result count does not answer. Only the status and
// a few count probes are printed, never page content.
async function checkSearchPage(term) {
  const url = 'https://search.rakuten.co.jp/search/mall/' + encodeURIComponent(term) + '/';
  try {
    const res = await fetch(url, { redirect: 'follow', signal: AbortSignal.timeout(25000),
      headers: { 'accept-language': 'ja', 'user-agent': 'Mozilla/5.0 (compatible; research)' } });
    const body = res.ok ? await res.text() : '';
    const title = (body.match(/<title>([^<]*)<\/title>/) || [, ''])[1].replace(/\s+/g, ' ').trim();
    const counts = [...body.matchAll(/([\d,]+)\s*件/g)].map(m => m[1]).slice(0, 4);
    const none = /に一致する商品は見つかりませんでした|該当する商品がありませんでした|検索結果がありませんでした/.test(body);
    console.log(`  searchPage http=${res.status} bytes=${body.length}`);
    console.log(`    title=${safe(title).slice(0, 110)}`);
    console.log(`    件数表記=${JSON.stringify(counts)} 不一致メッセージ=${none}`);
  } catch (error) {
    console.log(`  searchPage FAILED: ${safe(error.message)}`);
  }
}

for (const row of rows) {
  const url = new URL('https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701');
  const params = {
    applicationId: process.env.RAKUTEN_APP_ID,
    accessKey: process.env.RAKUTEN_ACCESS_KEY,
    affiliateId: process.env.RAKUTEN_AFFILIATE_ID,
    hits: '12', format: 'json',
  };
  // An offer already chosen by the daily sync is looked up by its itemCode, so the
  // photo that is filled in belongs to that exact offer and not to a similar one.
  if (row.itemCode) params.itemCode = row.itemCode; else params.keyword = row.term;
  if (row.searchPage) { console.log(`### ${row.product} / ${row.term}`); await checkSearchPage(row.term); await sleep(1150); continue; }
  if (Object.values(params).some((value) => !value)) throw new Error('Missing required setting');
  url.search = new URLSearchParams(params);

  let res;
  try {
    res = await fetch(url, {
      headers: { Origin: 'https://gagalife04291225-lab.github.io', Referer: 'https://gagalife04291225-lab.github.io/' },
      redirect: 'error', signal: AbortSignal.timeout(20000),
    });
  } catch (error) {
    console.log(`### ${row.product} / ${row.itemCode || row.term}\n  REQUEST FAILED: ${safe(error.message)}`);
    await sleep(1150);
    continue;
  }

  if (!res.ok) {
    console.log(`### ${row.product} / ${row.itemCode || row.term}\n  http=${res.status} (no candidates read)`);
    if ([401, 403, 429, 503].includes(res.status)) break;
    await sleep(1150);
    continue;
  }

  const data = await res.json();
  const items = (data.Items || []).map((entry) => entry.Item || entry);
  const usable = items
    .map((item) => ({
      title: item.itemName, itemCode: item.itemCode,
      image: helpers.extractRakutenImageUrl(item), affiliateUrl: item.affiliateUrl,
    }))
    .filter((item) => item.image && item.affiliateUrl);

  console.log(`### ${row.product} / ${row.itemCode ? 'itemCode=' + row.itemCode : row.term}`);
  console.log(`  http=${res.status} total=${data.count ?? 'n/a'} returned=${items.length} usable=${usable.length}`);
  usable.forEach((item, index) => {
    console.log(`  [${index + 1}] ${safe(item.title)}`);
    console.log(`      itemCode=${item.itemCode}`);
    console.log(`      image=${safe(item.image)}`);
    console.log(`      affiliate=${safe(item.affiliateUrl)}`);
  });
  await sleep(1150);
}
console.log('Lookup finished. No file written, no record changed.');
