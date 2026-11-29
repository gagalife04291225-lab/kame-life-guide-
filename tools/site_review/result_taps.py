"""Exercise each seedable native/all result at both widths; separate from quiz paths."""
import asyncio
import json
import sys
from pathlib import Path
from playwright.async_api import async_playwright
from browser import safe_route
from inventory import ORIGIN


async def collect(out):
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(channel="chrome")
        async def worker(width,route):
            ctx=await browser.new_context(viewport={"width":width,"height":844},has_touch=True,is_mobile=True,
                                          service_workers="block",reduced_motion="reduce")
            await ctx.route("**/*",safe_route)
            page=await ctx.new_page()
            page.set_default_timeout(5000)
            await page.goto(ORIGIN+"/shindan/")
            await page.evaluate("async()=>{await loadSpecies();await loadResultAssets()}")
            names=await page.evaluate("r=>SPECIES[r].map(s=>s.name)",route)
            rows=[]
            for i,name in enumerate(names):
                row={"width":width,"route":route,"index":i,"name":name}
                try:
                    meta=await page.evaluate("""([route,i])=>{
                       beginDiagnosisRun(); scores={};readinessAnswers=[];selectedRoute=ROUTES.find(r=>r.id===route);
                       const s=SPECIES[route][i];result=s;showResult(s,100,[]);window.scrollTo(0,0);
                       return {ref:s.commerceAllowed===false||s.availability==='reference_only',
                         jump:!!document.querySelector('#result-kit-jump').getClientRects().length,
                         cards:document.querySelectorAll('#starter-kit-section .sk-card').length,
                         sales:[...document.querySelectorAll('#screen-result a[href]')].filter(a=>a.getClientRects().length&&/amazon|rakuten|amzn/.test(a.href)).length}
                    }""",[route,i])
                    row.update(meta)
                    if meta["jump"]:
                        await page.locator("#result-kit-jump").tap()
                        await page.wait_for_timeout(550)
                        first=page.locator("#starter-kit-section .sk-card-name:visible").first
                        if await first.count():
                            box=await first.bounding_box()
                            row.update(y=round(box["y"]),height=round(box["height"]),extra_taps=0)
                            row["first_visible"]=box["y"]>=0 and box["y"]+box["height"]<=844
                            if not row["first_visible"]:
                                await first.scroll_into_view_if_needed()
                                row["scroll_revealed"]=await first.evaluate("""n=>{const b=n.getBoundingClientRect();
                                   const hit=document.elementFromPoint(b.left+b.width/2,b.top+b.height/2);
                                   return b.top>=0&&b.bottom<=innerHeight&&(hit===n||n.contains(hit));}""")
                        else:
                            row["extra_taps"]=None
                except Exception as ex:
                    row["error"]=str(ex)[:460]
                rows.append(row)
            await ctx.close()
            return rows
        with (out/"result-taps.jsonl").open("w",encoding="utf8") as f:
            for width in (320,390):
                for group in await asyncio.gather(*(worker(width,r) for r in ("land","aquatic","forest","exotic","all"))):
                    for x in group:
                        f.write(json.dumps(x,ensure_ascii=False)+"\n")
                f.flush()
        await browser.close()


if __name__=="__main__":
    asyncio.run(collect(Path(sys.argv[1])))
