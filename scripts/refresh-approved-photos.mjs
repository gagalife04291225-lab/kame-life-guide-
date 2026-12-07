import { createPrivateKey, sign } from 'node:crypto';
import { endpoint, identity, validPair } from '../workers/product-photo-feed/catalog.mjs';
import { describeCreatorsError } from './creators-api-error.mjs';
const fold = text=>String(text || '').normalize('NFKC').toLowerCase().replace(/[\s‐−－-]+/g,'');
async function post(url, body, headers={}) {
  const res=await fetch(url,{method:'POST',redirect:'error',signal:AbortSignal.timeout(15000),headers:{'Content-Type':'application/json',...headers},body});
  if (!res.ok) {
    // Read the body only to classify it. describeCreatorsError returns enumerated
    // values and fixed text, so nothing from the response reaches the log.
    let text=''; try { text=await res.text(); } catch {}
    if (url.startsWith('https://creatorsapi.amazon/')) console.error(describeCreatorsError(res.status, text));
    throw Error('HTTP '+res.status);
  }
  return res.json();
}
async function refresh() {
  const env=process.env;
  if (!env.PHOTO_FEED_SIGNING_KEY || env.AMAZON_CREATORS_CREDENTIAL_VERSION!=='3.3') throw Error('configuration');
  const token=await post('https://api.amazon.co.jp/auth/o2/token',JSON.stringify({grant_type:'client_credentials',client_id:env.AMAZON_CREATORS_CREDENTIAL_ID,client_secret:env.AMAZON_CREATORS_CREDENTIAL_SECRET,scope:'creatorsapi::default'}));
  if (typeof token.access_token !== 'string' || !token.access_token) throw Error('authorization');
  const checkedAt=Date.now(), ids=Object.keys(identity);
  const data=await post('https://creatorsapi.amazon/catalog/v1/getItems',JSON.stringify({itemIds:ids,itemIdType:'ASIN',marketplace:'www.amazon.co.jp',partnerTag:'kamelife090e-22',resources:['images.primary.large','images.primary.medium','itemInfo.title']}),{Authorization:'Bearer '+token.access_token,'x-marketplace':'www.amazon.co.jp'});
  const rows=data.itemsResult?.items;
  if (!Array.isArray(rows) || rows.some(r=>!ids.includes(r.asin)) || new Set(rows.map(r=>r.asin)).size!==rows.length || !rows.length) throw Error('catalog response');
  const photos={};
  for (const r of rows) {
    const title=fold(r.itemInfo?.title?.displayValue);
    const pair={url:r.images?.primary?.large?.url || r.images?.primary?.medium?.url,detailUrl:r.detailPageURL||r.detailPageUrl};
    if (identity[r.asin].every(group=>group.some(token=>title.includes(fold(token)))) && validPair(r.asin,pair)) photos[r.asin]=pair;
  }
  const body=JSON.stringify({checkedAt,photos});
  const privateKey=createPrivateKey({key:Buffer.from(env.PHOTO_FEED_SIGNING_KEY,'base64'),type:'pkcs8',format:'der'});
  const accepted=await post(endpoint+'/refresh',body,{'X-Photo-Signature':sign(null,Buffer.from(body),privateKey).toString('base64')});
  if (accepted.count!==Object.keys(photos).length) throw Error('receipt');
  console.log('Photo references accepted:',accepted.count,'of',ids.length);
}
refresh().catch(error=>{console.error('Photo refresh stopped:',/^HTTP [0-9]{3}$/.test(error.message)?error.message:'configuration, transport or catalog validation');process.exitCode=1;});
