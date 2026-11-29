"""Capture rendered evidence and tap diagnosis choices in mobile Chrome emulation."""
import argparse
import asyncio
import csv
import itertools
import json
import math
from pathlib import Path
from urllib.parse import urlsplit

from playwright.async_api import async_playwright
from inventory import ORIGIN


async def safe_route(route):
    req = route.request
    u = urlsplit(req.url)
    if (req.method == "GET" and u.netloc == urlsplit(ORIGIN).netloc
            and not any(x in u.path for x in ("/collect", "/gtag", "/analytics/"))):
        await route.continue_()
    else:
        await route.abort()


SNAPSHOT = """() => {
    const cards = [...document.querySelectorAll('.sk-card,.item,.product-card,[data-product-id]')];
    return {
      title:document.title, heading:document.querySelector('h1')?.textContent.trim(),
      details:[...document.querySelectorAll('details')].map(d=>[d.querySelector('summary')?.textContent.trim(),d.open]),
      ids:[...document.querySelectorAll('[id],[name]')].map(n=>n.id||n.name),
      links:[...new Set([...document.links].map(a=>a.href))],
      images:[...document.images].map(i=>[i.currentSrc||i.src,i.naturalWidth,i.alt]),
      cards:cards.map(c=>({name:c.querySelector('.sk-card-name,h3,h4,.product-name')?.textContent.trim(),
        text:c.textContent.trim().replace(/\\s+/g,' '), links:[...c.querySelectorAll('a[href]')].map(a=>a.href),
        images:[...c.querySelectorAll('img')].map(i=>i.currentSrc||i.src)})),
      forms:[...document.forms].map(f=>[f.id,f.getBoundingClientRect().height,[...f.elements].map(e=>e.id||e.type)]),
      overflow:document.documentElement.scrollWidth-innerWidth
    };
}"""


async def visit(page, url):
    response = await page.goto(url, wait_until="domcontentloaded", timeout=25000)
    await page.evaluate("""async () => {
      for (const d of document.querySelectorAll('details')) d.open=true;
      for (const i of document.images) i.loading='eager';
      window.scrollTo(0,document.body.scrollHeight);
      await new Promise(r=>setTimeout(r,250));
      window.scrollTo(0,0);
    }""")
    await page.wait_for_timeout(250)
    res = await page.evaluate(SNAPSHOT)
    res.update(url=url, final=page.url, status=response.status if response else None)
    return res


async def diagnose(page, route, choices, sizes, case):
    url = ORIGIN + "/shindan/index.html"
    await page.goto(url, wait_until="domcontentloaded")
    await page.locator('.route-card[data-id="'+route+'"]').tap()
    history = []
    for i, idx in enumerate(choices):
        await page.wait_for_function("n=>document.querySelector('#progress-label').textContent.startsWith(n+' /')", arg=i+1)
        btn = page.locator(".choice-btn").nth(idx)
        history.append(await btn.inner_text())
        await btn.tap()
    await page.locator("#screen-result.active,#screen-gate-stop.active").wait_for(timeout=16000)
    await page.wait_for_timeout(350)
    res = await page.evaluate("""() => ({
      screen:document.querySelector('.screen.active').id, species:document.querySelector('#res-name').innerText,
      note:document.querySelector('#result-preparation-note').innerText,
      commerceLinks:[...document.querySelectorAll('.screen.active a[href]')].filter(a=>a.getClientRects().length && /amazon|rakuten|amzn/.test(a.href)).length,
      jump:!!document.querySelector('#result-kit-jump').getClientRects().length,
      cards:document.querySelectorAll('#starter-kit-section .sk-card').length,
      verdict:computeReadiness().verdict,blocked:result ? getResultPreparationGuard(result,false).blocksCommerce : null
    })""")
    res.update(route=route, case=case, choices=choices, labels=history, total_combinations=math.prod(sizes), sizes=sizes)
    if res["jump"]:
        jump = page.locator("#result-kit-jump")
        res["first_target"] = await jump.get_attribute("href")
        await jump.tap()
        await page.wait_for_timeout(950)
        coords = """() => [...document.querySelectorAll('#starter-kit-section .sk-card-name')].map(n=>n.getBoundingClientRect()).filter(r=>r.height&&r.right>0&&r.left<innerWidth).map(r=>Math.round(r.y))"""
        ys = await page.evaluate(coords)
        res["first_name_y"] = min((y for y in ys if y>=0),default=None)
        res["first_visible"] = any(0 <= y < page.viewport_size["height"]-15 for y in ys)
        res["scroll_needed"] = not res["first_visible"] and bool(ys)
        res["extra_taps"] = 0 if ys else None
        if not ys:
            toggle = page.locator("#starter-kit-section summary:visible").first
            if await toggle.count():
                await toggle.tap()
                after = await page.evaluate(coords)
                res["extra_taps"] = 1 if after else None
                res["scroll_needed"] = bool(after) and not any(0 <= y < page.viewport_size["height"]-15 for y in after)
        res["products"] = (await page.evaluate(SNAPSHOT))["cards"]
    return res


async def run(out, mode):
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel="chrome")
        semaphore = asyncio.Semaphore(4)
        async def collect(width, jobs, name):
            context = await browser.new_context(viewport={"width":width,"height":844}, has_touch=True,
                                                is_mobile=True,service_workers="block", reduced_motion="reduce")
            await context.route("**/*", safe_route)
            async def task(key, fn, args):
                async with semaphore:
                    p = await context.new_page()
                    try:
                        row = await fn(p,*args)
                    except Exception as e:
                        row = {"error":str(e)[:1000]}
                    finally:
                        await p.close()
                    row.update(key=key,width=width)
                    f.write(json.dumps(row,ensure_ascii=False)+"\n")
                    f.flush()
            with (out/name).open("w",encoding="utf8") as f:
                await asyncio.gather(*(task(*job) for job in jobs))
            await context.close()
        if mode == "pages":
            with (out/"urls.tsv").open(encoding="utf-8-sig") as f:
                rows=list(csv.DictReader(f,delimiter="\t"))
            urls=sorted(set(r["group"] if not urlsplit(r["url"]).query else r["url"] for r in rows if r["status"]=="200"))
            await collect(390, [(u,visit,[u]) for u in urls], "render.jsonl")
        else:
            ctx=await browser.new_context(service_workers="block")
            await ctx.route("**/*",safe_route)
            p=await ctx.new_page()
            await p.goto(ORIGIN+"/shindan/index.html")
            routes=await p.evaluate("() => ROUTES.map(r=>[r.id,[...r.questions,...READINESS_QUESTIONS].map(q=>q.choices.length)])")
            await ctx.close()
            jobs=[]
            for route,sizes in routes:
                # Cover each individual choice and every readiness pair with real taps.
                # Do not count these paths as all Cartesian answer combinations.
                for k,(housing,care) in enumerate(itertools.product(range(sizes[-2]),range(sizes[-1]))):
                    answers=[k % n for n in sizes[:-2]]+[housing,care]
                    if k==0:
                        answers=[n-1 for n in sizes[:-2]]+[0,0]
                    jobs.append((f"{route}/{k}",diagnose,[route,answers,sizes,k]))
            await asyncio.gather(*(collect(w,jobs,f"diagnosis-{w}.jsonl") for w in (320,390)))
        await browser.close()


if __name__ == "__main__":
    ap=argparse.ArgumentParser()
    ap.add_argument("out",type=Path)
    ap.add_argument("mode",choices=["pages","diagnosis"])
    a=ap.parse_args()
    asyncio.run(run(a.out,a.mode))
