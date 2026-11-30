"""Open the audited public articles and expand each FAQ at both phone viewport widths."""
import argparse
import json
from pathlib import Path
from urllib.parse import urlsplit

from playwright.sync_api import sync_playwright
from recheck import NORTH, TROPICAL, SOURCE


def intercept(route):
    req = route.request
    url = urlsplit(req.url)
    if req.method == 'GET' and url.hostname == 'kamelifeguide.com' and url.path not in ('/collect', '/g/collect'):
        route.continue_()
    else:
        route.abort()


def inspect(output):
    results = []
    with sync_playwright() as pw:
        browser = pw.chromium.launch(channel='chrome')
        for width in (320, 390):
            ctx = browser.new_context(viewport={'width': width, 'height': 844}, is_mobile=True,
                                      has_touch=True, service_workers='block')
            ctx.route('**/*', intercept)
            for slug in NORTH | TROPICAL:
                page = ctx.new_page()
                url = f'https://kamelifeguide.com/species/{slug}-mud-turtle.html'
                response = page.goto(url, wait_until='domcontentloaded')
                questions = {}
                for detail in page.locator('details.faq').all():
                    label = detail.locator('summary')
                    question = label.evaluate("s => s.childNodes[0].textContent.trim()")
                    if not detail.evaluate('d => d.open'):
                        label.tap()
                    answer = detail.locator('.faq-body')
                    assert answer.is_visible()
                    questions[question] = ' '.join(answer.inner_text().split())
                schema = page.evaluate("""() => {
                    const q = {};
                    function visit(x) {
                        if (!x || typeof x !== 'object') return;
                        if (x['@type'] === 'Question') q[x.name] = x.acceptedAnswer.text;
                        Object.values(x).forEach(visit);
                    }
                    document.querySelectorAll('script[type="application/ld+json"]').forEach(el => visit(JSON.parse(el.textContent)));
                    return q;
                }""")
                match = questions == {q:' '.join(a.split()) for q, a in schema.items()}
                water = page.locator('.env-card').filter(has=page.locator('.env-label', has_text='水温')).first.inner_text()
                expected = '20〜25℃' if slug in NORTH else '23〜28℃'
                results.append(dict(url=url, width=width, status=response.status, water=water, answers=questions,
                                    search_answers_equal=match, source_links=page.locator(f'a[href="{SOURCE}"]').count()))
                assert response.status == 200 and match and questions and expected in water and results[-1]['source_links']
                page.close()
            ctx.close()
        browser.close()
    output.write_text(json.dumps(results, ensure_ascii=False, indent=2) + '\n', encoding='utf8')


if __name__ == '__main__':
    parser = argparse.ArgumentParser()
    parser.add_argument('output', type=Path)
    inspect(parser.parse_args().output)
