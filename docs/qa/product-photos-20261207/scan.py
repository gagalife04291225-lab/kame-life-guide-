"""Count rendered product offers at every site HTML path. Keep ASINs, never Amazon image URLs."""
import argparse
import asyncio
import gzip
import json
import subprocess
import xml.etree.ElementTree as ET
from pathlib import Path
from urllib.parse import unquote, urlsplit
from urllib.request import urlopen

from playwright.async_api import async_playwright

SITE = 'https://kamelifeguide.com'
ROOT = Path(__file__).resolve().parents[3]
FIND = r"""() => {
 const detail = /\/(?:dp|gp\/product)\/([A-Z0-9]{10})(?:[/?#]|$)/i;
 const context = '.sk-card,.setup-product-offer,.prod-card,[data-photo-product],.gear-card,.item,.diy,.gear,.rank-list-item,.amazon-placeholder,.amazon-cta,.info-box,.kid-card,tr,li';
 const rows = [];
 const boxes = new Map();
 for(const a of document.querySelectorAll('a[href],a[data-asin],a[data-href]')){
   const url = a.dataset.href || a.href || '';
   if (!/amazon\.co\.jp|amzn\.(?:asia|to)|rakuten\.co\.jp/.test(url) && !a.dataset.asin) continue;
   if (/developers\.rakuten|affiliate\.amazon/.test(url) || a.closest('.sk-card-media,.product-photo,.kame-rakuten-attribution')) continue;
   const box = a.closest(context) || a.parentElement;
   if (!boxes.has(box)) boxes.set(box,boxes.size + 1);
   const product = a.dataset.productId || box.dataset.skProduct || box.dataset.photoProduct || box.querySelector('.product-photo-slot')?.dataset.photoProduct || '';
   const heading = box.querySelector('.sk-card-name,h2,h3,h4,.gear-name,.rank-list-name,.gear-title,.name,.diy-title');
   const asin = a.dataset.asin || (url.match(detail)||[])[1] || '';
   const photos = [...box.querySelectorAll('.sk-card-media img,.product-photo img,img.klg-amazon-product-img')];
   const photo = photos.find(i => !asin || !i.closest('.product-photo')?.dataset.photoAsin || i.closest('.product-photo').dataset.photoAsin === asin);
   const rect = photo?.getBoundingClientRect();
   const slot=box.querySelector('.product-photo-slot');
   const expected=!!slot?.dataset.photoExample || !!(slot?.dataset.photoAsin && (!asin || slot.dataset.photoAsin===asin)) || !!box.querySelector('.sk-card-media img');
   rows.push({placement:boxes.get(box),shop:/rakuten\.co\.jp/.test(url)?'楽天':'Amazon', id:product, asin:a.dataset.asin || (url.match(detail)||[])[1] || '',
    title:heading?.textContent.trim().slice(0,140) || a.textContent.trim().slice(0,120),scope:box.className||box.tagName,
    label:a.textContent.trim().slice(0,85), expected,tier:box.dataset.skTier || '', photo:!!photo,
    decoded:!!(photo?.complete && photo.naturalWidth), visible:!!photo?.getClientRects().length,
    lookup:/amazon\.co\.jp\/s[/?]|search\.rakuten/.test(url), fits:photo?.dataset.auditFits==='yes', shown:!!a.getClientRects().length});
 }
 for (const slot of document.querySelectorAll('.home-photo-list .product-photo-slot')) {
   const i=slot.querySelector('img'), r=i?.getBoundingClientRect();
   rows.push({placement:'home-'+slot.dataset.photoProduct,shop:'掲載写真',expected:true,id:slot.dataset.photoProduct,title:slot.parentElement.textContent.trim(),photo:!!i,decoded:!!i?.naturalWidth,visible:!!r?.width,shown:true,fits:!!(r?.width && r.left>=-1 && r.right<=innerWidth+1)});
 }
 return rows;
}"""


def targets():
    files = subprocess.check_output(['git', 'ls-files', '*.html'], cwd=ROOT).decode().splitlines()
    urls = {SITE + '/' + (s[:-10] if s.endswith('index.html') and s.split('/')[-1]=='index.html' else s)
            for s in files if s.split('/')[0] not in ('docs','workers','tools','qc-evidence')}
    with urlopen(SITE + '/sitemap.xml', timeout=25) as response:
        sitemap = ET.fromstring(response.read())
    urls.update(node.text for node in sitemap.findall('.//{*}loc') if urlsplit(node.text).hostname == 'kamelifeguide.com')
    return sorted(urls)


async def protect(context, local):
    async def route(r):
        host = urlsplit(r.request.url)
        if r.request.method != 'GET':
            return await r.abort()
        if host.hostname in ('thumbnail.image.rakuten.co.jp','image.rakuten.co.jp','m.media-amazon.com'):
            return await r.continue_()
        if host.hostname != 'kamelifeguide.com' or host.path.startswith(('/collect','/g/collect')):
            return await r.abort()
        if r.request.resource_type in ('image','font','media'):
            return await r.abort()
        if local:
            f=(ROOT / unquote(host.path.lstrip('/'))).resolve()
            if f.is_dir(): f=f/'index.html'
            if f.is_relative_to(ROOT) and f.is_file(): return await r.fulfill(path=f)
            return await r.fulfill(status=404,body='Not found')
        return await r.continue_()
    await context.route('**/*',route)


async def run(opts):
    todo = targets()
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel='chrome')
        context = await browser.new_context(viewport={'width':opts.width,'height':844}, service_workers='block')
        await protect(context,opts.local)
        sem=asyncio.Semaphore(5)
        async def inspect(url):
            async with sem:
                p=await context.new_page()
                try:
                    res=await p.goto(url,wait_until='load',timeout=25000)
                    await p.wait_for_load_state('networkidle', timeout=20000)
                    await p.wait_for_timeout(150)
                    async def capture():
                        await p.evaluate("""async()=>{const imgs=document.querySelectorAll('.sk-card-media img,.product-photo img'); await Promise.all([...imgs].map(async i=>{i.loading='eager';try{await i.decode()}catch{}})); for(const i of imgs){if(!i.getClientRects().length)continue;i.scrollIntoView({behavior:'instant',block:'nearest',inline:'center'});const r=i.getBoundingClientRect();i.dataset.auditFits=r.width>0&&r.left>=-1&&r.right<=innerWidth+1?'yes':'no'}}""")
                        return await p.evaluate(FIND)
                    rows=await capture()
                    for tab in await p.locator('.sk-tab-btn').all():
                        if await tab.is_visible():
                            await tab.click(timeout=3000)
                            view=await capture()
                            if len(view)!=len(rows): raise ValueError('Offer count changed on tab switch')
                            for previous, latest in zip(rows,view):
                                if latest['shown']: previous.update(latest)
                    return dict(url=url,final=p.url,status=res.status,rows=rows)
                except Exception as e: return dict(url=url,error=str(e)[:240],rows=[])
                finally: await p.close()
        results=await asyncio.gather(*(inspect(u) for u in todo))
        await browser.close()
    with gzip.open(opts.output,'wt',encoding='utf8') as f:
        for row in results:f.write(json.dumps(row,ensure_ascii=False)+'\n')
    print(len(results),'URLs;',sum('error' in r for r in results),'retrieval errors')


if __name__=='__main__':
    p=argparse.ArgumentParser()
    p.add_argument('output',type=Path)
    p.add_argument('--width',type=int,default=390)
    p.add_argument('--local',action='store_true')
    asyncio.run(run(p.parse_args()))
