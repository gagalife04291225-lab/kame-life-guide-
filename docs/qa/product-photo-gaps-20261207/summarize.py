"""Produce per-placement and per-URL evidence from the protected mobile browser scan."""
import collections
import gzip
import json
import sys
from pathlib import Path
from urllib.parse import urldefrag

STATES = ('PASS', 'FAIL', '未確認', '対象外')
def summarize(source, out):
    pages = [json.loads(s) for s in gzip.open(source, 'rt', encoding='utf8')]
    totals = collections.defaultdict(collections.Counter)
    gaps = collections.Counter()
    aliases = {}
    unique = {}
    kinds = collections.Counter()
    width = source.name.split('-')[-1].split('.')[0]
    out.mkdir(parents=True, exist_ok=True)
    with gzip.open(out / ('ledger-' + width + '.jsonl.gz'), 'wt', encoding='utf8') as ledger:
        def add(url, check, condition, state, ref, action):
            totals[check][state] += 1
            ledger.write(json.dumps(dict(URL=url, 検査項目=check, 確認した箇所と条件=condition, 結果=state, 根拠=ref, 対応=action), ensure_ascii=False)+'\n')
        for line, page in sorted(enumerate(pages, 1), key=lambda row: row[1].get('final') != row[1]['url']):
            url = page['url']
            final = urldefrag(page.get('final', url))[0]
            ref = source.name + '#L' + str(line)
            ok = 'error' not in page and page.get('status') == 200
            add(url,'入口URL取得',str(page.get('status',page.get('error','')))+' '+final,'PASS' if ok else '未確認',ref,'取得済み' if ok else '再取得')
            if ok and url != final:
                aliases[url] = final
            if ok and final in unique:
                continue
            unique[final] = True
            shown = 0
            for n, r in enumerate(page['rows']):
                ident = r.get('id') or r.get('asin') or r.get('title') or r['label']
                passed = all(r.get(k) for k in ('photo','decoded','visible','fits'))
                kind = r.get('kind') or ('item' if passed else 'missing')
                rowref = ref + '.rows['+str(n)+']'
                condition = f"{width}px / {r.get('title','')} / {ident} / {r['shop']} / {r.get('scope','ホーム')} / {kind}"
                if passed:
                    shown += 1
                    kinds[kind] += 1
                else:
                    why = '写真の読込または表示寸法を確認' if r.get('photo') else '型番・販売単位と掲載許可のある写真を照合'
                    if r.get('lookup'): why='検索リンク。写真にする商品のサイズ・販売単位を特定'
                    if '_template-monetized' in url: why='ダミー商品名と販売リンクがある公開テンプレート。配信対象を見直す'
                    gaps[(ident,r.get('title',''),why)] += 1
                add(url,'販売先・写真の掲載位置',condition,'PASS' if passed else 'FAIL',rowref,'確認済み' if passed else why)
            for check, passed in [('写真が1点以上見える',shown>0),('全掲載位置で写真が見える',shown==len(page['rows']))]:
                state = '未確認' if not ok else '対象外' if not page['rows'] else 'PASS' if passed else 'FAIL'
                action = {'未確認':'再取得','対象外':'初期表示に商品導線なし。回答後の診断は別記','FAIL':'不足一覧で掲載位置を確認','PASS':'確認済み'}[state]
                add(url,check,f"{width}px / 写真あり {shown} / {len(page['rows'])} 行",state,ref,action)
    results = {k:{s:v[s] for s in STATES} for k,v in totals.items()}
    assert sum(results['入口URL取得'].values()) == len(pages)
    for check in ('写真が1点以上見える','全掲載位置で写真が見える'):
        assert sum(results[check].values()) == len(unique)
    assert sum(gaps.values()) == results.get('販売先・写真の掲載位置',{}).get('FAIL',0)
    # 配信対象外テンプレートは商品写真の実装対象ではないので、件数を分けて持つ。
    excluded = sum(v for k, v in gaps.items() if k[2].startswith('ダミー商品名'))
    failed = results.get('販売先・写真の掲載位置', {}).get('FAIL', 0)
    report=dict(width=width, entries=len(pages), destinations=len(unique), aliases=aliases, totals=results,
                shownTypes=kinds, templateExcluded=excluded, implementationTarget=failed - excluded)
    (out/('summary-'+width+'.json')).write_text(json.dumps(report, ensure_ascii=False, indent=2),encoding='utf8')
    (out/('gaps-'+width+'.jsonl')).write_text(''.join(json.dumps(dict(商品=k[0],掲載名=k[1],対応=k[2],件数=v),ensure_ascii=False)+'\n' for k,v in gaps.most_common()),encoding='utf8')
    print(json.dumps(report,ensure_ascii=False))
if __name__=='__main__':
    summarize(Path(sys.argv[1]),Path(sys.argv[2]))
