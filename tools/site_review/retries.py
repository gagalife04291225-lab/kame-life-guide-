"""Exercise restore, back, restart, failed assets and retry using actual taps."""
import asyncio
import json
import sys
from pathlib import Path
from urllib.parse import quote
from playwright.async_api import async_playwright
from browser import safe_route
from inventory import ORIGIN


async def test(ctx,width,case):
    page=await ctx.new_page()
    page.set_default_timeout(8000)
    blocked=case
    async def intercept(r):
        if blocked=="products" and "/data/products.js?" in r.request.url or blocked=="species" and "/shindan/species.js?" in r.request.url:
            await r.abort()
        else:
            await safe_route(r)
    await page.route("**/*",intercept)
    proof=[]
    async def state():
        return await page.evaluate("""()=>({screen:document.querySelector('.screen.active').id,
          cards:document.querySelectorAll('#starter-kit-section .sk-card').length,
          jump:!!document.querySelector('#result-kit-jump').getClientRects().length,
          sale:[...document.querySelectorAll('.screen.active a[href]')].some(a=>a.getClientRects().length&&/amazon|rakuten|amzn/.test(a.href)),
          retry:[...document.querySelectorAll('.screen.active button[id*=load]')].filter(b=>b.getClientRects().length).map(b=>b.id),
          note:document.querySelector('#result-preparation-note').innerText})""")
    try:
        if case in ("restored","species"):
            await page.goto(ORIGIN+"/shindan/?r=all&s="+quote("ギリシャリクガメ"))
            if case=="species":
                await page.locator("#btn-restore-load").wait_for()
                proof.append(await state())
                blocked=""
                await page.locator("#btn-restore-load").tap()
            await page.locator("#screen-result.active").wait_for()
            proof.append(await state())
            ok=not any(s["cards"] or s["jump"] or s["sale"] for s in proof) and "未確認" in proof[-1]["note"]
        else:
            await page.goto(ORIGIN+"/shindan/")
            await page.locator('.route-card[data-id="land"]').tap()
            await page.locator(".choice-btn").last.tap()
            await page.wait_for_function("document.querySelector('#progress-label').textContent.startsWith('2 /')")
            await page.locator("#btn-back").tap()
            await page.locator("#modal-cancel").tap()
            await page.locator("#btn-back").tap()
            await page.locator("#modal-ok").tap()
            await page.locator('.route-card[data-id="land"]').tap()
            for i in range(9):
                await page.wait_for_function("n=>document.querySelector('#progress-label').textContent.startsWith(n+' /')",arg=i+1)
                options=page.locator(".choice-btn")
                await (options.last if i<7 else options.first).tap()
            await page.locator("#btn-kit-load").wait_for()
            proof.append(await state())
            blocked=""
            await page.locator("#btn-kit-load").tap()
            await page.locator("#result-kit-jump").wait_for()
            proof.append(await state())
            await page.locator("#btn-retry").tap()
            await page.locator("#screen-start.active").wait_for()
            proof.append(await state())
            ok=not proof[0]["jump"] and not proof[0]["sale"] and proof[1]["cards"]>0 and not proof[-1]["jump"] and not proof[-1]["cards"]
        return dict(width=width,case=case,result="PASS" if ok else "FAIL",states=proof)
    except Exception as e:
        return dict(width=width,case=case,result="未確認",states=proof,error=str(e)[:500])
    finally:
        await page.close()


async def run(out):
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(channel="chrome")
        rows=[]
        for w in (320,390):
            ctx=await browser.new_context(viewport={"width":w,"height":844},has_touch=True,is_mobile=True,service_workers="block")
            rows.extend(await asyncio.gather(*(test(ctx,w,case) for case in ("restored","species","products"))))
            await ctx.close()
        (out/"retries.json").write_text(json.dumps(rows,ensure_ascii=False,indent=1),encoding="utf8")
        await browser.close()


if __name__=="__main__":
    asyncio.run(run(Path(sys.argv[1])))
