"""Open each eligible shared result on the live site and verify that its shopping gate stays closed."""
import asyncio
import importlib.util
import json
import sys
from pathlib import Path
from urllib.parse import urlencode, urlsplit
from playwright.async_api import async_playwright

async def run(scan_path, out):
    spec=importlib.util.spec_from_file_location('photo_scan',scan_path)
    scan=importlib.util.module_from_spec(spec)
    spec.loader.exec_module(scan)
    base=scan.SITE+'/shindan/'
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(channel='chrome')
        ctx=await browser.new_context(viewport={'width':320,'height':844},service_workers='block')
        await scan.protect(ctx,False)
        cache={}
        async def assets(route):
            if route.request.method!='GET' or urlsplit(route.request.url).hostname!='kamelifeguide.com':
                return await route.fallback()
            url=route.request.url
            if url not in cache:
                cache[url]=asyncio.create_task(route.fetch(max_redirects=0,timeout=20000))
            response=await cache[url]
            await route.fulfill(response=response)
        await ctx.route(lambda url:urlsplit(url).path.endswith(('.js','.css')),assets)
        seed=await ctx.new_page()
        await seed.goto(base,wait_until='load')
        # The route registry is initialized when diagnosis data is loaded.
        await seed.evaluate('async()=>{await window.loadSpecies()}')
        pairs=await seed.evaluate("""()=>ROUTES.flatMap(r=>r.species.filter(s=>!['archive','redirect','exclude'].includes(s.availability)&&s.legal!=='unknown_hold').map(s=>[r.id,s.name]))""")
        await seed.close()
        sem=asyncio.Semaphore(4)
        async def check(route,name):
            url=base+'?'+urlencode(dict(r=route,s=name))
            async with sem:
                page=await ctx.new_page()
                try:
                    response=await page.goto(url,wait_until='domcontentloaded',timeout=25000)
                    await page.locator('#res-name').wait_for(state='visible',timeout=12000)
                    records=[]
                    for width in (320,390):
                        await page.set_viewport_size({'width':width,'height':844})
                        await page.evaluate('()=>new Promise(requestAnimationFrame)')
                        measured=await page.evaluate("""()=>({name:document.querySelector('#res-name').textContent.trim(), cards:document.querySelectorAll('#starter-kit-section .sk-card').length, jump:!!document.querySelector('#result-kit-jump')?.getClientRects().length, purchase:[...document.querySelectorAll('#screen-result a[href]')].filter(a=>a.getClientRects().length && /amazon\\.co\\.jp|rakuten\\.co\\.jp/.test(a.href)).length})""")
                        ok=response.status==200 and name in measured['name'] and not (measured['cards'] or measured['jump'] or measured['purchase'])
                        records.append(dict(URL=url,検査項目='回答を引き継がない共有結果の購入導線',確認した箇所と条件=dict(幅=width,種=name,**measured),結果='PASS' if ok else 'FAIL',根拠=url,対応='記録済み' if ok else '表示内容を個別確認'))
                    return records
                except Exception as exc:
                    return [dict(URL=url,検査項目='共有結果の購入導線',確認した箇所と条件=str(width)+'px',結果='未確認',根拠=str(exc)[:180],対応='公開URLを再測定') for width in (320,390)]
                finally:await page.close()
        groups=await asyncio.gather(*(check(r,s) for r,s in pairs))
        await browser.close()
    records=[row for group in groups for row in group]
    out.write_text(''.join(json.dumps(row,ensure_ascii=False)+'\n' for row in records),encoding='utf8')
    print(len(pairs),'shared URLs;',len(records),'checks;',sum(r['結果']=='PASS' for r in records),'PASS')
if __name__=='__main__':asyncio.run(run(Path(sys.argv[1]),Path(sys.argv[2])))
