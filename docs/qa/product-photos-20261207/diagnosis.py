"""Exercise actual buttons with purchase and analytics traffic blocked."""
import argparse
import asyncio
import json
from pathlib import Path
from playwright.async_api import async_playwright
from scan import SITE, protect

async def test(browser, width, route, blocked, opts):
    ctx = await browser.new_context(viewport={'width': width, 'height': 844}, service_workers='block', reduced_motion='reduce')
    await protect(ctx, opts.local)
    p = await ctx.new_page()
    result = dict(width=width, route=route, preparation='不可' if blocked else '可', answers=[])
    try:
        await p.goto(SITE+'/shindan/')
        await p.locator('.route-card').nth(route).click()
        for step in range(18):
            choices=p.locator('.choice-btn:visible')
            if not await choices.count(): break
            labels=await choices.all_text_contents()
            preferred=('7万円以上','120cm以上または屋外','90cm以上','10万円以上、本格的に','ペット不可' if blocked else 'ペット可の住まい')
            index=next((i for i,label in enumerate(labels) if any(label.startswith(text) for text in preferred)),0)
            option=choices.nth(index)
            result['answers'].append(labels[index])
            await option.click()
            await p.wait_for_timeout(500)
        await p.wait_for_timeout(800)
        result['resultDisplayed']=await p.locator('#screen-result').is_visible()
        jump=p.locator('#result-kit-jump')
        result['offers']=await p.locator('#starter-kit-section .sk-card').count()
        result['jump']=await jump.is_visible()
        if result['jump']:
            await jump.click()
            await p.wait_for_timeout(850)
            result['firstTap']=await p.locator('#starter-kit-section .sk-card:visible').evaluate_all("""cards=>{const onScreen=e=>{const r=e.getBoundingClientRect();return r.width>0&&r.height>0&&r.bottom>0&&r.top<innerHeight&&r.right<=innerWidth+1};return {visibleCards:cards.filter(onScreen).length,previewPhotos:[...document.querySelectorAll('#result-equipment-list .diagnosis-product-photo img')].filter(i=>i.naturalWidth&&onScreen(i)).length,visiblePhotos:cards.flatMap(c=>[...c.querySelectorAll('.sk-card-media img,.product-photo img')]).filter(i=>i.naturalWidth&&onScreen(i)).length,totalCards:cards.length}}""")
        result['resultDisplayed']=result['resultDisplayed'] or await p.locator('#result-kit-jump').is_visible()
        result['guardPass']=result['resultDisplayed'] and ((not result['offers'] and not result['jump']) if blocked else bool(result['offers'] and result['jump']))
    except Exception as exc:
        result['error']=str(exc)[:240]
    finally: await ctx.close()
    return result

async def main(opts):
    async with async_playwright() as pw:
        browser=await pw.chromium.launch(channel='chrome')
        results=[]
        for width in (320,390):
            for blocked in (False,True):
                batch=await asyncio.gather(*(test(browser,width,route,blocked,opts) for route in range(5)))
                results.extend(batch)
        await browser.close()
    opts.output.write_text(json.dumps(results,ensure_ascii=False,indent=2),encoding='utf8')
    print('scenarios',len(results),'guard passed',sum(bool(r.get('guardPass')) for r in results))

if __name__=='__main__':
    parser=argparse.ArgumentParser()
    parser.add_argument('output',type=Path)
    parser.add_argument('--local',action='store_true')
    asyncio.run(main(parser.parse_args()))
