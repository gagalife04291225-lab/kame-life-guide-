"""Enumerate answer sequences with the deployed scoring and readiness functions in offline Chrome."""
import json
import sys
from pathlib import Path
from urllib.parse import urlsplit, unquote
from playwright.sync_api import sync_playwright

root, out = map(lambda arg: Path(arg).resolve(), sys.argv[1:])
origin = 'https://kamelifeguide.com'

def serve(route):
    u = urlsplit(route.request.url)
    p = (root / unquote(u.path).lstrip('/')).resolve()
    if p.is_dir():
        p = p / 'index.html'
    if route.request.method == 'GET' and u.netloc == 'kamelifeguide.com' and p.is_relative_to(root) and p.is_file():
        route.fulfill(path=p)
    else:
        route.abort()

evaluate = """routeId => {
    selectedRoute = ROUTES.find(r => r.id === routeId);
    const questions = selectedRoute.questions;
    const totals = {}, examples = new Map();
    let branches = 0, admissions = 0, guardMismatches = 0, missingResult = 0, fallbackErrors = 0;
    let matched;
    console.warn = (...args) => { if (String(args[0]).includes('fallback]')) fallbackErrors++; };
    showResult = sp => { matched = sp; };
    saveResultToUrl = () => {};
    window.ga4Event = () => {};
    function classify(list, base) {
        scores = {...base};
        readinessAnswers = [];
        matched = null;
        calcResult();
        branches++;
        if (!matched) { missingResult++; return; }
        function gate(i, answerList) {
            if (i < READINESS_QUESTIONS.length) {
                const q = READINESS_QUESTIONS[i];
                q.choices.forEach((c,j) => {
                    readinessAnswers.push({q:q.id,kind:c.kind||'ok',label:c.label});
                    gate(i+1,[...answerList,j]);
                    readinessAnswers.pop();
                });
                return;
            }
            admissions++;
            const rv = computeReadiness();
            const g = getResultPreparationGuard(matched,false);
            const n = readinessAnswers.filter(a=>a.kind==='blocker').length;
            if ((rv.verdict==='C') !== (n===2) || (n>0 && !g.blocksCommerce)) guardMismatches++;
            const kind = rv.verdict==='C' ? 'stop' : (g.blocksCommerce ? 'preparation' :
                matched.commerceAllowed===false || matched.availability==='reference_only' ? 'reference' : 'eligible');
            totals[kind]=(totals[kind]||0)+1;
            const key=[matched.name,rv.verdict,kind].join('/');
            if(!examples.has(key)) examples.set(key,[...list,...answerList]);
        }
        gate(0,[]);
    }
    function walk(i, path, tags) {
        if(i===questions.length) {classify(path,tags);return;}
        questions[i].choices.forEach((c,j) => {
            const next={...tags};
            for(const [k,v] of Object.entries(c.scores)) next[k]=(next[k]||0)+v;
            walk(i+1,[...path,j],next);
        });
    }
    walk(0,[],{});
    const expected=[...questions,...READINESS_QUESTIONS].reduce((n,q)=>n*q.choices.length,1);
    return {routeId,expected,branches,admissions,totals,guardMismatches,missingResult,fallbackErrors,examples:Object.fromEntries(examples)};
}"""
with sync_playwright() as pw:
    browser = pw.chromium.launch(channel='chrome')
    context = browser.new_context(service_workers='block')
    context.route('**/*', serve)
    p = context.new_page()
    p.goto(origin+'/shindan/')
    p.evaluate('async()=>{await loadSpecies();await loadResultAssets()}')
    for route_id in p.evaluate('ROUTES.map(r=>r.id)'):
        row = p.evaluate(evaluate, route_id)
        (out / ('answers-'+route_id+'.json')).write_text(json.dumps(row,ensure_ascii=False,indent=2)+'\n', encoding='utf8')
        print(route_id,row['admissions'],row['guardMismatches'],row['missingResult'],row['fallbackErrors'],flush=True)
        assert row['expected']==row['admissions'] and not any(row[k] for k in ('guardMismatches','missingResult','fallbackErrors'))
    browser.close()
