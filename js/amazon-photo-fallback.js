const endpoint = 'https://klg-amazon-photo-staging-20261129.gagalife04291225.workers.dev/api/amazon-product-images';
// B000NGQZU0: catalog title mixes 10i/25844; no orderable JP offer. Keep photo/CTA held.
const approved = new Set(['B00BF91SQK','B00BUFVR56','B00BR05SFO','B0F31XT1KJ']);
const pending = new WeakSet();
let cached;
let nextFetch=0;
export async function fillAmazonPhotos(targets, afterRender) {
  const slots = targets.filter(({asin,el})=>approved.has(asin) && !pending.has(el));
  if (!slots.length) return;
  slots.forEach(({el})=>pending.add(el));
  try {
    if (Date.now()>=nextFetch) { cached=null; nextFetch=Date.now()+300000; }
    cached ||= fetch(endpoint+'?items='+[...approved].join(','),{credentials:'omit',referrerPolicy:'no-referrer',cache:'no-store',signal:AbortSignal.timeout(7000)}).then(r=>r.ok?r.json():{}).catch(()=>({}));
    const {photos} = await cached;
    for (const {el,asin,label,kit} of slots) {
      const row = photos?.[asin];
      if (!el.isConnected || el.querySelector('.product-photo,.sk-card-media') || !row || !Number.isSafeInteger(row.expiresAt) || row.expiresAt<=Date.now() || row.expiresAt>Date.now()+86400000) continue;
      const image=new URL(row.url), detail=new URL(row.detailUrl);
      if (image.origin!=='https://m.media-amazon.com' || !image.pathname.startsWith('/images/I/') || detail.origin!=='https://www.amazon.co.jp' || !['/dp/'+asin,'/gp/product/'+asin].includes(detail.pathname.replace(/\/$/,'')) || detail.searchParams.get('tag')!=='kamelife090e-22') continue;
      const a=document.createElement('a'), img=document.createElement('img');
      a.className='product-photo'+(kit?' product-photo--kit':''); a.dataset.photoAsin=asin;
      a.dataset.expiresAt=String(row.expiresAt);
      a.href=detail.href; a.target='_blank'; a.rel='sponsored nofollow noopener';
      img.alt=label+'の商品写真（Amazon）'; img.width=img.height=128; img.loading='lazy';
      img.addEventListener('error',()=>a.remove(),{once:true}); img.src=image.href; a.append(img); el.prepend(a);
      setTimeout(()=>a.remove(),Math.max(0,row.expiresAt-Date.now())); afterRender(); el.closest('#starter-kit-section')?.dispatchEvent(new Event('product-photo-ready'));
    }
  } finally { slots.forEach(({el})=>pending.delete(el)); }
}
