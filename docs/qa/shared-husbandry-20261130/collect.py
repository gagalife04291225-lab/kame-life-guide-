"""Open the recorded public share URLs with Chrome, blocking analytics and cross-site requests."""
import asyncio
import gzip
import json
import sys
import argparse
from pathlib import Path
from urllib.parse import urlsplit, unquote

from playwright.async_api import async_playwright

parser = argparse.ArgumentParser()
parser.add_argument('archive', type=Path)
parser.add_argument('output', type=Path)
parser.add_argument('local', nargs='?', type=Path)
parser.add_argument('--width', choices=(320, 390), type=int, default=390)
args = parser.parse_args()
archive, output = args.archive, args.output
local = args.local.resolve() if args.local else None


async def intercept(route):
    req = route.request
    u = urlsplit(req.url)
    if req.method != 'GET' or u.hostname != 'kamelifeguide.com' or u.path.startswith(('/g/collect', '/collect')):
        await route.abort()
    elif local:
        f = (local / unquote(u.path).lstrip('/')).resolve()
        if f.is_dir():
            f = f / 'index.html'
        if f.is_relative_to(local) and f.is_file():
            await route.fulfill(path=f)
        else:
            await route.abort()
    else:
        await route.continue_()


async def run():
    with gzip.open(archive, 'rt', encoding='utf8') as f:
        targets = [json.loads(line) for line in f]
    assert len({r['url'] for r in targets}) == 238
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(channel='chrome')
        ctx = await browser.new_context(viewport={'width':args.width,'height':844},is_mobile=True,service_workers='block')
        await ctx.route('**/*', intercept)
        sem = asyncio.Semaphore(5)
        async def inspect(row):
            async with sem:
                p = await ctx.new_page()
                try:
                    response = await p.goto(row['url'],wait_until='domcontentloaded')
                    await p.wait_for_function("""() => document.querySelector('#screen-result.active') ||
                      (!new URL(location.href).searchParams.has('s') && document.querySelector('#screen-start.active .route-card'))""")
                    data = await p.evaluate("""() => {
                        const root = document.querySelector('#screen-result');
                        const values = Array.from(root.querySelectorAll('#res-specs .spec-item'),
                           item => [item.querySelector('.spec-label').textContent, item.querySelector('.spec-value').textContent]);
                        return {screen:document.querySelector('.screen.active').id,
                           name:document.querySelector('#res-name').innerText, values:Object.fromEntries(values),
                           text:root.innerText, cards:root.querySelectorAll('.sk-card').length,
                           jump:!!document.querySelector('#result-kit-jump').getClientRects().length};
                    }""")
                    return {'url':row['url'],'width':args.width,'route':row['route'],'species':row['name'],'status':response.status,**data}
                except Exception as exc:
                    return {'url':row['url'],'error':str(exc)[:600]}
                finally:
                    await p.close()
        results = await asyncio.gather(*(inspect(row) for row in targets))
        await browser.close()
    with gzip.open(output,'wt',encoding='utf8') as f:
        for r in results:
            f.write(json.dumps(r,ensure_ascii=False)+'\n')
    assert all(r.get('status')==200 and not r['cards'] and not r['jump'] for r in results)
    assert sum(r['screen']=='screen-result' and r['species']==r['name'] for r in results)==222
    print(len(results), 'URLs; 222 named results, 16 starts; commerce blocked on all')

asyncio.run(run())
