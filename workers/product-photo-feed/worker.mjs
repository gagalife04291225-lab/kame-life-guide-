import { endpoint, identity, validPair, lifetime } from './catalog.mjs';
const site = 'https://kamelifeguide.com';
const key = 'approved-feed-v1';
const reply = (data, status=200) => Response.json(data,{status,headers:{'Cache-Control':'no-store','Access-Control-Allow-Origin':site,'Vary':'Origin','X-Content-Type-Options':'nosniff'}});
export default { async fetch(request, env) {
  const url = new URL(request.url);
  if (url.origin !== endpoint) return reply({},404);
  const now = Date.now();
  if (url.pathname === '/api/amazon-product-images' && request.method === 'GET') {
    if (request.headers.get('Origin') !== site) return reply({},403);
    const ids = (url.searchParams.get('items') || '').split(',');
    if (ids.length>20 || ids.some(id=>!(/^[A-Z0-9]{10}$/.test(id)))) return reply({},400);
    const feed = await env.KLG_AMAZON_IMAGES.get(key,'json');
    const photos = {};
    for (const id of ids) {
      const pair = feed?.photos?.[id];
      if (Object.hasOwn(identity,id) && pair && validPair(id,pair) && feed.checkedAt<=now && now<feed.checkedAt+lifetime)
        photos[id]={...pair, expiresAt:feed.checkedAt+lifetime};
    }
    return reply({photos});
  }
  if (url.pathname !== '/refresh' || request.method !== 'POST') return reply({},404);
  const length = Number(request.headers.get('Content-Length'));
  const signature = request.headers.get('X-Photo-Signature') || '';
  if (!length || length>20000 || !/^[A-Za-z0-9+/]{86}==$/.test(signature)) return reply({},403);
  const raw = await request.arrayBuffer();
  if (raw.byteLength !== length) return reply({},400);
  const decode = s=>Uint8Array.from(atob(s),c=>c.charCodeAt(0));
  const publicKey = await crypto.subtle.importKey('spki', decode(env.FEED_VERIFY_KEY), 'Ed25519', false,['verify']);
  if (!await crypto.subtle.verify('Ed25519',publicKey,decode(signature),raw)) return reply({},403);
  let feed;
  try { feed=JSON.parse(new TextDecoder().decode(raw)); } catch { return reply({},400); }
  if (!Number.isSafeInteger(feed?.checkedAt) || feed.checkedAt>now || now-feed.checkedAt>300000 || !feed.photos || Array.isArray(feed.photos) || typeof feed.photos!=='object' || Object.entries(feed.photos).some(([id,pair])=>!Object.hasOwn(identity,id) || !validPair(id,pair))) return reply({},400);
  await env.KLG_AMAZON_IMAGES.put(key,JSON.stringify(feed),{expiration:Math.floor((feed.checkedAt+lifetime)/1000)});
  return reply({count:Object.keys(feed.photos).length});
}};
