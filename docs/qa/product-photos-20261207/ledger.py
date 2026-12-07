"""Write a compact per-URL ledger and balanced counts from an actual browser scan."""
import collections
import gzip
import json
import sys
from pathlib import Path

def summarize(scan, output):
    totals = collections.defaultdict(collections.Counter)
    entries = []
    for line, raw in enumerate(gzip.open(scan, 'rt', encoding='utf8'), 1):
        page = json.loads(raw)
        evidence = scan.name + '#' + str(line)
        def add(check, condition, result, action):
            entries.append(dict(URL=page['url'], 検査項目=check, 確認した箇所と条件=condition, 結果=result, 根拠=evidence, 対応=action))
            totals[check][result] += 1
        ok = page.get('status') == 200 and 'error' not in page
        rows = page['rows']
        displayed = [a for a in rows if a.get('photo') and a['decoded'] and a['visible'] and a['fits']]
        add('ページ取得', page.get('final', page.get('error','')), 'PASS' if ok else '未確認', '取得済み' if ok else '公開URLから再取得')
        if not ok:
            for check in ('写真が1点以上見える','全掲載位置で写真が見える'):
                add(check, '取得失敗', '未確認', '再取得して表示を確認')
        elif not rows:
            for check in ('写真が1点以上見える','全掲載位置で写真が見える'):
                add(check,'初期画面に商品導線なし。診断回答後は別表。','対象外','新規の購入導線を設けない')
        else:
            add('写真が1点以上見える', f'ホームの写真または販売ボタン周辺。写真あり {len(displayed)} / {len(rows)} 行', 'PASS' if displayed else 'FAIL', '記録済み' if displayed else '掲載モデルまたは明示できる型番例を確認')
            add('全掲載位置で写真が見える',f'未表示 {len(rows)-len(displayed)} 行。販売先が2つあれば2行。', 'PASS' if len(rows)==len(displayed) else 'FAIL', '個別の位置・商品ID・販売先は根拠行のrows配列')
    output.write_text(''.join(json.dumps(e,ensure_ascii=False)+'\n' for e in entries), encoding='utf8')
    printable={c:{k:counts[k] for k in ('PASS','FAIL','未確認','対象外')} for c,counts in totals.items()}
    assert all(sum(c.values())==len(entries)//3 for c in printable.values())
    print(json.dumps(printable,ensure_ascii=False))
if __name__=='__main__':
    summarize(Path(sys.argv[1]),Path(sys.argv[2]))
