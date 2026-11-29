"""Put each public shared result beside the environment table in its byte-verified species article."""
import csv
import gzip
import hashlib
import json
from pathlib import Path
import sys

from bs4 import BeautifulSoup

site = Path(sys.argv[1]).resolve()
out = Path(__file__).resolve().parent


def entries(name):
    with gzip.open(out / name, 'rt', encoding='utf8') as stream:
        return [json.loads(line) for line in stream]


pages = {r['url']: r['sha256'] for r in entries('pages.jsonl.gz') if r['status'] == 200}
for name in ('species-care.json', 'orinoco.json'):
    for r in json.loads((out / name).read_text(encoding='utf8')):
        assert r['match']
        pages[r['url']] = r['sha256']
with (out / 'shared-articles.tsv').open(encoding='utf-8-sig') as stream:
    articles = {r['URL']: r['種記事'] for r in csv.DictReader(stream, delimiter='\t')}

cols = ['結果URL','種','診断画面の基本スペック','記事URL','記事の飼育環境表（項目・値・行）','照合の進み具合']
with (out / 'care-pairs.tsv').open('w', encoding='utf-8-sig', newline='') as stream:
    writer = csv.writer(stream, delimiter='\t', lineterminator='\n')
    writer.writerow(cols)
    for result in entries('shared-final.jsonl.gz'):
        if result['screen'] != 'screen-result':
            continue
        text = result['text'].split('基本スペック', 1)
        specs = text[-1].split('\n\n', 1)[0].strip() if len(text) == 2 else ''
        article = articles[result['url']]
        url, values = '', []
        if article and (site / article).is_file():
            url = 'https://kamelifeguide.com/' + article
            content = (site / article).read_bytes()
            # A Windows checkout may have CRLF where the delivered Git blob uses LF.
            if hashlib.sha256(content).hexdigest() != pages[url]:
                content = content.replace(b'\r\n', b'\n')
            assert hashlib.sha256(content).hexdigest() == pages[url], article
            dom = BeautifulSoup(content.decode(), 'html.parser')
            for label in dom.select('.env-label'):
                value = label.find_next_sibling(class_='env-value')
                if value:
                    values.append(f'{label.get_text(" ",strip=True)} = {value.get_text(" ",strip=True)} ({article}:{label.sourceline})')
        note = '水温の目安と水槽の条件を公開後に確認。安全下限は未確認。' if result['name'] == 'オリノコマタマタ' else '個別の種・段階・昼夜・水温／気温を照合する。'
        writer.writerow([result['url'], result['name'], specs, url, '\n'.join(values), note])
