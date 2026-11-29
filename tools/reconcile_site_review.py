"""Reconcile a follow-up ledger with the original and index restored diagnosis results."""
import argparse
from collections import Counter
import csv
import gzip
import hashlib
import json
from pathlib import Path

STATES = ('PASS', 'FAIL', '未確認', '対象外')


def read_table(path):
    with path.open(encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f, delimiter='\t'))


def save(path, fields, rows):
    with path.open('w', encoding='utf-8-sig', newline='') as f:
        writer = csv.writer(f, quoting=csv.QUOTE_ALL, delimiter='\t', lineterminator='\n')
        writer.writerow(fields)
        writer.writerows(rows)


def reconcile(initial, out):
    old = read_table(initial)
    rows = read_table(out / 'ledger.tsv')
    updates = {}
    counts = Counter()
    for r in rows:
        if r['結果'] not in STATES or r['検査'] not in ('A', 'B', 'C', 'D'):
            raise ValueError(f"Unknown check or status for {r['URL']}")
        counts[r['検査'], r['結果']] += 1
        if r['初回台帳行']:
            line = int(r['初回台帳行'])
            if line in updates or not 2 <= line <= len(old) + 1:
                raise ValueError(f'Invalid or repeated initial row {line}')
            if any(old[line-2][k] != r[k] for k in ('URL', '検査', '検査項目')):
                raise ValueError(f'Mismatched initial row {line}')
            updates[line] = r
    totals = []
    for group in 'ABCD':
        by_state = [counts[group, s] for s in STATES]
        totals.append([group, sum(by_state), *by_state])
    save(out / 'counts.tsv', ['検査', '対象', *STATES], totals)
    pending = []
    for line, r in enumerate(old, 2):
        current = updates.get(line, r)
        if r['結果'] == current['結果'] == '未確認':
            pending.append([line, r['URL'], r['検査'], r['検査項目'], r['確認した箇所と条件'], current['根拠URLまたはファイルと行']])
    save(out / 'remaining.tsv', ['初回行', 'URL', '検査', '項目', '条件', '再開根拠'], pending)


def index_shared(out):
    queue = []
    with gzip.open(out / 'shared-results.jsonl.gz', 'rt', encoding='utf8') as f:
        for i, line in enumerate(f, 1):
            r = json.loads(line)
            if r.get('screen') != 'screen-result':
                continue
            links = [u[len(r['url']):] if u.startswith(r['url']+'#') else u for u in r['links']]
            data = [r['name'], r['text'], r['availability'], r['legal'], links]
            digest = hashlib.sha256(json.dumps(data, ensure_ascii=False).encode()).hexdigest()
            queue.append([r['name'], digest, r['route'], r['url'], i])
    save(out / 'shared-review-queue.tsv', ['種', '本文・リンク等のSHA256', '経路', 'URL', '共有結果の根拠行'], queue)


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('initial_ledger', type=Path)
    parser.add_argument('output_directory', type=Path)
    args = parser.parse_args()
    reconcile(args.initial_ledger, args.output_directory)
    index_shared(args.output_directory)
