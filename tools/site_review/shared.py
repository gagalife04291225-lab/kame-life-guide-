"""Register and open each site's own share URL, independently of seeded result rendering."""
import asyncio
import csv
import gzip
import json
import sys
from pathlib import Path
from playwright.async_api import async_playwright
from browser import safe_route
from inventory import ORIGIN, write_table


async def run(out):
    async with async_playwright() as p:
        browser=await p.chromium.launch(channel="chrome")
        ctx=await browser.new_context(viewport={"width":390,"height":844},is_mobile=True,service_workers="block")
        await ctx.route("**/*",safe_route)
        seed=await ctx.new_page()
        await seed.goto(ORIGIN+"/shindan/")
        urls=await seed.evaluate("""async()=>{
          await loadSpecies();
          return Object.entries(SPECIES).flatMap(([route,species])=>species.map(s=>{
            saveResultToUrl(route,s.name);return {route,name:s.name,url:location.href,availability:s.availability||'',legal:s.legal||''}
          }))
        }""")
        await seed.close()
        sem=asyncio.Semaphore(5)
        async def inspect(target):
            async with sem:
                page=await ctx.new_page()
                try:
                    resp=await page.goto(target["url"],wait_until="domcontentloaded")
                    await page.wait_for_function("""()=>document.querySelector('#screen-result.active') ||
                        (!new URL(location.href).searchParams.has('s') && document.querySelector('#screen-start.active .route-card'))""",timeout=10000)
                    result=await page.evaluate("""()=>{const box=document.querySelector('#screen-result');
                      return {screen:document.querySelector('.screen.active').id,final:location.href,
                        shown:document.querySelector('#res-name').innerText, note:document.querySelector('#result-preparation-note').innerText,
                        text:box.innerText,links:[...new Set([...box.querySelectorAll('a[href]')].filter(a=>a.getClientRects().length).map(a=>a.href))],
                        jump:!!document.querySelector('#result-kit-jump').getClientRects().length,cards:box.querySelectorAll('.sk-card').length}
                    }""")
                    return dict(**target,status=resp.status,**result)
                except Exception as ex:
                    return dict(**target,status=0,error=str(ex)[:400])
                finally:
                    await page.close()
        with gzip.open(out/"shared-results.jsonl.gz","wt",encoding="utf8") as f:
            for r in await asyncio.gather(*(inspect(t) for t in urls)):
                f.write(json.dumps(r,ensure_ascii=False)+"\n")
        await browser.close()


if __name__=="__main__":
    asyncio.run(run(Path(sys.argv[1])))
