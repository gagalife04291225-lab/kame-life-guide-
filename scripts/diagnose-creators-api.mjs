// One-off: make a single getItems call and report ONLY the classified error line.
// Prints no credential, no token, no response body. One transaction.
import { identity } from '../workers/product-photo-feed/catalog.mjs';
import { describeCreatorsError } from './creators-api-error.mjs';
const env = process.env;
const asin = Object.keys(identity)[0];
const say = (...a) => console.log('DIAG', ...a);
async function call(url, body, headers) {
  const res = await fetch(url, {method:'POST', redirect:'error', signal:AbortSignal.timeout(15000),
    headers:{'Content-Type':'application/json',...headers}, body});
  return res;
}
try {
  say('version_matches_3.3 =', env.AMAZON_CREATORS_CREDENTIAL_VERSION === '3.3');
  say('credential_id_present =', !!env.AMAZON_CREATORS_CREDENTIAL_ID,
      '/ secret_present =', !!env.AMAZON_CREATORS_CREDENTIAL_SECRET);
  const tokenRes = await call('https://api.amazon.co.jp/auth/o2/token', JSON.stringify({
    grant_type:'client_credentials', client_id:env.AMAZON_CREATORS_CREDENTIAL_ID,
    client_secret:env.AMAZON_CREATORS_CREDENTIAL_SECRET, scope:'creatorsapi::default'}));
  say('token_http =', tokenRes.status);
  if (!tokenRes.ok) { say('token_failed — stopping before getItems'); process.exit(0); }
  const token = await tokenRes.json();
  say('token_issued =', typeof token.access_token === 'string' && token.access_token.length > 0,
      '/ token_type =', String(token.token_type || '').slice(0, 16),
      '/ expires_in =', Number(token.expires_in) || 0,
      '/ scope =', String(token.scope || '').slice(0, 40));
  const res = await call('https://creatorsapi.amazon/catalog/v1/getItems', JSON.stringify({
    itemIds:[asin], itemIdType:'ASIN', marketplace:'www.amazon.co.jp', partnerTag:'kamelife090e-22',
    resources:['images.primary.large','images.primary.medium','itemInfo.title']}),
    {Authorization:'Bearer '+token.access_token, 'x-marketplace':'www.amazon.co.jp'});
  say('getitems_http =', res.status, '/ asins =', 1);
  if (!res.ok) { say(describeCreatorsError(res.status, await res.text())); process.exit(0); }
  const data = await res.json();
  const row = data.itemsResult?.items?.[0];
  say('getitems_ok items =', data.itemsResult?.items?.length ?? 0,
      '/ asin_matches =', row?.asin === asin,
      '/ has_image =', !!(row?.images?.primary?.large?.url || row?.images?.primary?.medium?.url),
      '/ has_title =', !!row?.itemInfo?.title?.displayValue,
      '/ has_detail_url =', !!(row?.detailPageURL || row?.detailPageUrl));
} catch (error) {
  say('transport_or_setup_failure (no detail printed):', /^[A-Za-z ]{0,40}$/.test(error.name) ? error.name : 'Error');
  process.exitCode = 0;
}
