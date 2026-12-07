"""Join observed Chrome screens to the previous 444-row audit. Run from the repository root."""
import argparse
import csv
import gzip
import json
from collections import Counter
from pathlib import Path

NORTH = dict(mississippi='ミシシッピドロガメ', eastern='トウブドロガメ', striped='ミスジドロガメ',
             yellow='キイロドロガメ', florida='フロリダドロガメ')
TROPICAL = {'red-cheeked': 'ホオアカドロガメ', 'white-lipped': 'シロクチドロガメ', 'herrera': 'ハーレラドロガメ'}
SOURCE = 'https://bfn.bsz-bw.de/files/1987/Schrift740.pdf#page=306'
STATES = ['PASS', 'FAIL', '未確認', '対象外']


def screens(path):
    with gzip.open(path, 'rt', encoding='utf8') as f:
        records = [json.loads(line) for line in f]
    keyed = {r['url']: r for r in records}
    assert len(records) == len(keyed) == 238
    assert all(r['status'] == 200 and not r['cards'] and not r['jump'] for r in records)
    assert sum(r['screen'] == 'screen-result' and r['species'] == r['name'] for r in records) == 222
    return keyed


def save(path, fields, rows):
    with path.open('w', encoding='utf-8-sig', newline='') as f:
        writer = csv.DictWriter(f, fields, delimiter='\t', lineterminator='\n')
        writer.writeheader()
        writer.writerows(rows)


def reconcile(previous, observed, output):
    output.mkdir(exist_ok=True)
    files = [screens(p) for p in observed]
    prior = screens(previous / 'shared-390.jsonl.gz')
    with (previous / 'ledger.tsv').open(encoding='utf-8-sig') as f:
        ledger = list(csv.DictReader(f, delimiter='\t'))
    assert len(ledger) == len({(r['URL'], r['検査項目']) for r in ledger}) == 444
    targets = {jp: slug for slug, jp in (NORTH | TROPICAL).items()}
    for batch in files:
        assert batch.keys() == prior.keys()
        for url, old in prior.items():
            now = batch[url]
            assert (old['name'], old['screen']) == (now['name'], now['screen'])
            expected = dict(old['values'])
            if old['name'] in targets:
                expected['温度帯'] = ('活動期の水温20〜25℃' if old['name'] in NORTH.values()
                                    else '水温23〜28℃（熱帯のドロガメの飼育資料）')
            assert expected == now['values'], url
    counts = Counter()
    for row in ledger:
        jp, url = row['種'], row['URL']
        if jp in targets and row['検査項目'] == '水温':
            slug = targets[jp]
            src = Path('species') / (slug + '-mud-turtle.html')
            lines = src.read_text(encoding='utf8').splitlines()
            line = next(i for i, text in enumerate(lines, 1) if SOURCE in text)
            value = files[0][url]['values']['温度帯']
            row['改訂前の診断'] = prior[url]['values']['温度帯']
            row['診断の表示'] = value
            row['記事の該当箇所'] = value.split('（')[0]
            row['照合時の注意'] = '通常の水温。幼体専用値、繁殖時の休眠、発症の温度は別条件。'
            row['資料の該当箇所と判断'] = '印刷304ページの種リストとHusbandry requirementsを照合。K. subrubrumの亜種名は印刷293ページ。'
            row['根拠URLまたはファイルと行'] = ' / '.join(p.name for p in observed) + f' | {src.as_posix()}:{line} | {SOURCE}'
            row['対応'] = '共有データ・種記事・飼育資料の改訂時に再照合。'
            row['結果'] = 'PASS'
            counts[jp] += 1
    assert counts == Counter({jp: 2 for jp in targets})
    save(output / 'ledger.tsv', ledger[0], ledger)
    save(output / 'remaining.tsv', ledger[0], [r for r in ledger if r['結果'] == '未確認'])
    totals = []
    for name in dict.fromkeys(r['検査項目'] for r in ledger):
        statuses = Counter(r['結果'] for r in ledger if r['検査項目'] == name)
        assert set(statuses) <= set(STATES)
        totals.append({'検査': name, '対象': sum(statuses.values()), **{s: statuses[s] for s in STATES}})
    save(output / 'counts.tsv', totals[0], totals)
    print(totals)


if __name__ == '__main__':
    args = argparse.ArgumentParser(description=__doc__)
    args.add_argument('previous', type=Path)
    args.add_argument('output', type=Path)
    args.add_argument('observed', type=Path, nargs='+')
    opts = args.parse_args()
    reconcile(opts.previous, opts.observed, opts.output)
