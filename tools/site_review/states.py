"""Observe client redirects, a local-only form and separately seeded diagnosis results."""
import asyncio
import csv
import gzip
import json
import sys
from pathlib import Path
from urllib.parse import unquote
from playwright.async_api import async_playwright
from browser import safe_route
from inventory import ORIGIN, write_table


async def run(out):
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(channel="chrome")
        ctx=await browser.new_context(viewport={"width":390,"height":844},has_touch=True,is_mobile=True,service_workers="block")
        await ctx.route("**/*",safe_route)
        page=await ctx.new_page()
        rows=list(csv.DictReader((out/"urls.tsv").open(encoding="utf-8-sig"),delimiter="\t"))
        errors={r["key"] for l in (out/"render.jsonl").read_text(encoding="utf8").splitlines() if "error" in (r:=json.loads(l))}
        redirects=[]
        for r in rows:
            if r["url"] in errors:
                await page.goto(r["url"],wait_until="commit")
                await page.wait_for_timeout(1200)
                redirects.append(dict(url=r["url"],final=unquote(page.url),heading=await page.locator("h1").first.text_content() if await page.locator("h1").count() else ""))
        write_table(out/"client-navigation.tsv",["url","final","heading"],redirects)
        await page.goto(ORIGIN+"/annainin/")
        field=page.locator("#an-input")
        prev=await page.locator("#an-history").inner_text()
        await field.fill("水槽サイズはどれくらい？")
        await page.locator("#an-send-btn").tap()
        await page.wait_for_timeout(1200)
        (out/"form.json").write_text(json.dumps(dict(url=page.url,before=prev,after=await page.locator("#an-history").inner_text()),ensure_ascii=False),encoding="utf8")
        await page.goto(ORIGIN+"/shindan/")
        await page.evaluate("async()=>{await loadSpecies();await loadResultAssets()}")
        states=await page.evaluate("()=>Object.keys(SPECIES).flatMap(k=>SPECIES[k].map((s,i)=>[k,i,s.name]))")
        with gzip.open(out/"species-states.jsonl.gz","wt",encoding="utf8") as f:
            for route,i,name in states:
                data=await page.evaluate("""([r,i])=>{
                  beginDiagnosisRun(); selectedRoute=ROUTES.find(x=>x.id===r); scores={};readinessAnswers=[];
                  const s=SPECIES[r][i]; result=s; showResult(s,100,[]);
                  const box=document.querySelector('#screen-result');
                  return {reference:s.commerceAllowed===false||s.availability==='reference_only',
                    slug:s.slug,condition:document.querySelector('#species-equipment-conditions').textContent,
                    advice:[...box.querySelectorAll('#res-specs,#res-reason,#important-notice,#husbandry-caution')].map(n=>n.textContent.trim()),
                    jump:!document.querySelector('#result-kit-jump').hidden,
                    cards:[...box.querySelectorAll('.sk-card')].map(n=>[n.querySelector('.sk-card-name')?.textContent,n.dataset,
                      [...n.querySelectorAll('a[href]')].map(a=>a.href),[...n.querySelectorAll('img')].map(i=>i.src)])}
                }""",[route,i])
                f.write(json.dumps(dict(route=route,index=i,name=name,**data),ensure_ascii=False)+"\n")
        await browser.close()


if __name__=="__main__":
    asyncio.run(run(Path(sys.argv[1])))
