// One-off, read-only lookup of source photos for review. No changes to product records.
import fs from 'node:fs';
import {setTimeout as sleep} from 'node:timers/promises';
import helpers from './update-rakuten.js';
const queries = JSON.parse(fs.readFileSync(new URL('./photo-queries.json', import.meta.url), 'utf8'));
const results = [];
for (const row of queries) {
  const url = new URL('https://openapi.rakuten.co.jp/ichibams/api/IchibaItem/Search/20260701');
  const params = {applicationId: process.env.RAKUTEN_APP_ID, accessKey: process.env.RAKUTEN_ACCESS_KEY,
    affiliateId: process.env.RAKUTEN_AFFILIATE_ID, keyword: row.term, hits: '12', format: 'json'};
  if (Object.values(params).some(v => !v)) throw new Error('Missing required setting');
  url.search = new URLSearchParams(params);
  const res = await fetch(url, {headers:{Origin:'https://gagalife04291225-lab.github.io', Referer:'https://gagalife04291225-lab.github.io/'},redirect:'error',signal:AbortSignal.timeout(20000)});
  if ([401,403,429,503].includes(res.status)) { results.push({...row,status:res.status}); break; }
  const data = res.ok ? await res.json() : {};
  const items = (data.Items || []).map(entry => entry.Item || entry).map(item => ({
    title:item.itemName, itemCode:item.itemCode, itemUrl:item.itemUrl, affiliateUrl:item.affiliateUrl,
    image:helpers.extractRakutenImageUrl(item)
  })).filter(item=>item.image && item.affiliateUrl);
  results.push({...row,status:res.status,items});
  await sleep(1150);
}
fs.writeFileSync('photo-review.json', JSON.stringify(results));
console.log('Queries completed',results.length,'with candidates',results.filter(r=>r.items?.length).length);
