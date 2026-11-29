"""Decode DOM images in their page context, including lazy and folded content."""
import asyncio
import csv
import json
import sys
from pathlib import Path
from urllib.parse import urlsplit
from playwright.async_api import async_playwright
from browser import safe_route
from inventory import ORIGIN


async def run(out):
    inventory=list(csv.DictReader((out/"urls.tsv").open(encoding="utf-8-sig"),delimiter="\t"))
    urls=sorted({r["url"] if urlsplit(r["url"]).query else r["group"] for r in inventory if r["status"]=="200"})
    image_hosts={urlsplit(r["url"]).netloc for r in csv.DictReader((out/"assets.tsv").open(encoding="utf-8-sig"),delimiter="\t")
                 if r["status"]=="200" and r["mime"].startswith("image/")}
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(channel="chrome")
        ctx=await browser.new_context(viewport={"width":390,"height":844},is_mobile=True,service_workers="block")
        async def protect(r):
            if (r.request.method=="GET" and r.request.resource_type=="image" and
                urlsplit(r.request.url).netloc in image_hosts):
                await r.continue_()
            else:
                await safe_route(r)
        await ctx.route("**/*",protect)
        sem=asyncio.Semaphore(4)
        with (out/"image-display.jsonl").open("w",encoding="utf8") as f:
            async def inspect(url):
                async with sem:
                    page=await ctx.new_page()
                    try:
                        await page.goto(url,wait_until="domcontentloaded")
                        await page.wait_for_timeout(300)
                        row=await page.evaluate("""async()=>{
                          document.querySelectorAll('details').forEach(d=>d.open=true);
                          const images=[...document.images];
                          await Promise.all(images.map(async i=>{
                            i.loading='eager';
                            await Promise.race([i.decode().catch(()=>{}),new Promise(r=>setTimeout(r,4500))]);
                          }));
                          return {images:images.map(i=>[i.currentSrc||i.getAttribute('src')||'',i.naturalWidth,
                            !!i.getClientRects().length,i.complete]),final:location.href}
                        }""")
                    except Exception as e:
                        row={"error":str(e)[:600]}
                    finally:
                        await page.close()
                    f.write(json.dumps(dict(url=url,**row),ensure_ascii=False)+"\n")
            await asyncio.gather(*(inspect(u) for u in urls))
        await browser.close()


if __name__=="__main__":
    asyncio.run(run(Path(sys.argv[1])))
