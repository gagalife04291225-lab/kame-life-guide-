"""Verify public observations against the exact revision and rebuild the remaining queue."""
import csv
import gzip
import json
from pathlib import Path
from collections import Counter

folder = Path(__file__).resolve().parent
def load_jsonl(p):
    with gzip.open(p, 'rt', encoding='utf8') as stream:
        return {r['url']:r for r in map(json.loads,stream)}
def table(p):
    with p.open(encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f, delimiter='\t'))
def write(p, fields, rows):
    with p.open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=fields,delimiter='\t',lineterminator='\n');w.writeheader();w.writerows(rows)
def check(candidate):
    base=load_jsonl(candidate)
    assert len(base)==238
    for width in (320,390):
        observed=load_jsonl(folder/f'shared-{width}.jsonl.gz')
        assert set(observed)==set(base)
        assert sum(r['screen']=='screen-result' for r in observed.values())==222
        for url,r in observed.items():
            expected=base[url]
            assert r['width']==width and r['status']==200 and r['cards']==0 and not r['jump'],url
            for k in ('name','screen','values'):
                assert r[k]==expected[k],(width,url,k)
    files=json.loads((folder/'public-files.json').read_text(encoding='utf8'))
    assert len(files)==27 and all(r['status']==200 and r['match'] for r in files)
    rs=table(folder/'ledger.tsv')
    assert len(rs)==444 and len({(r['URL'],r['検査項目']) for r in rs})==444
    live_urls=set(r['URL'] for r in rs)
    assert live_urls=={u for u,r in base.items() if r['screen']=='screen-result'}
    pending=[r for r in rs if r['結果']=='未確認']
    assert len(pending)==374
    write(folder/'remaining.tsv',rs[0].keys(),pending)
    counts=Counter()
    for r in pending:
        if r['種']=='ヒラタニオイガメ':reason='照合先の独立した種別記事なし'
        elif 'https://' in r['根拠URLまたはファイルと行']:reason='資料の該当節あり・今回の条件または数値の裏付けが不足'
        else:reason='該当する一次資料の箇所を確認できず'
        counts[r['検査項目'],reason]+=1
    write(folder/'breakdown.tsv',['項目','未確認の理由','件数'],[{'項目':k,'未確認の理由':why,'件数':n} for (k,why),n in sorted(counts.items())])
    print('27 public files; 476 UI restorations; 444 unique claims; 374 open')
if __name__=='__main__':
    import sys
    check(Path(sys.argv[1]))
