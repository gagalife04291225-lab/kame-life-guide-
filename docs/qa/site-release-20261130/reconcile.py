"""Rebuild the carry-over ledger from the original row IDs and the saved public observations."""
import csv
import gzip
import json
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit

HERE = Path(__file__).resolve().parent
OLD = HERE.parent / 'site-review-followup-20261130'
FIELDS = ['URL', '検査', '検査項目', '確認した箇所と条件', '結果', '根拠URLまたはファイルと行', '対応', '初回行']


def tsv(path):
    with path.open(encoding='utf-8-sig', newline='') as f:
        return list(csv.DictReader(f, delimiter='\t'))


def lines(name):
    opener = gzip.open if name.endswith('.gz') else open
    with opener(HERE / name, 'rt', encoding='utf-8-sig') as f:
        return [json.loads(line) for line in f]


def read(name):
    return json.loads((HERE / name).read_text(encoding='utf-8-sig'))


def save(name, fields, rows):
    with (HERE / name).open('w', encoding='utf-8-sig', newline='') as f:
        w = csv.DictWriter(f, fieldnames=fields, delimiter='\t', lineterminator='\n')
        w.writeheader()
        w.writerows(rows)


pages = lines('pages.jsonl.gz')
render = lines('render.jsonl')
shared = lines('shared-results.jsonl.gz')
missing = {r['url'] for r in pages if r['status'] == 404}
assert len(missing) == 4
assert len(render) == 214 and all(r['status'] == 200 and not r.get('error') for r in render)
assert len(shared) == 238 and all(r['status'] == 200 and not r['jump'] and not r['cards'] for r in shared)
assert all(r.get('base_match') for r in pages if r['status'] == 200)
for r in pages + render + shared:
    for link in r.get('links', []):
        assert link.split('#')[0].split('?')[0] not in missing
info = {'privacy.html', 'disclaimer.html', 'site-policy.html', 'photo-credits.html'}
for r in render:
    if urlsplit(r['url']).path.strip('/') in info:
        assert not r['cards']
        assert not any(any(shop in link for shop in ('amzn.', 'amazon.', 'rakuten.')) for link in r['links'])

maker = {r['name']: r for r in read('manufacturers.json')}
assert len(maker) == 7 and all(r['status'] == 200 and r['match_model'] and r['match_jan'] for r in maker.values())
tubes = {r['model']: r for r in read('zoo-med.json')}
assert len(tubes) == 2 and all('Size: 22″ Wattage: 24 w' in r['spec'] for r in tubes.values())
base = tsv(OLD / 'remaining.tsv')
assert len({r['初回行'] for r in base}) == len(base)
assert Counter(r['検査'] for r in base) == {'A': 30, 'B': 439, 'C': 439, 'D': 2842}
keys = ['PASS', 'FAIL', '未確認', '対象外']
results = []
actions = {
    'A': '幅別に未操作の回答列を回答画面から通し、最初のタップと表示位置を記録する。',
    'B': '同じ種・段階・条件の本文、表、注意、FAQ、検索回答、用品をテーマ別に読む。',
    'C': '種記事とガイド・準備・診断の主張を、条件と出典の該当箇所を添えて比較する。',
    'D': '掲載箇所と対象商品を特定し、この項目に対応するメーカー・販売元の根拠を記録する。',
}
product_tasks = {
    '在庫': '該当する販売先で、選択中の商品と在庫表示を同時刻に確認する。',
    '販売先の同一選択肢': '掲載名と、販売ページで実際に選択された型番・容量・個数を比較する。',
    '画像の同一性': '掲載画像と同じ型番・容量のメーカー画像を比較する。画像欠落は別記する。',
    '種・成長段階への適合': '種、段階、甲長、設置条件を明記し、用途・寸法・使用条件を照合する。',
    'Amazon詳細取得': '503後の取得中断を維持。販売先の確認が可能な回に、詳細URL単位で再開する。',
    '楽天詳細取得': '取得結果と選択SKU・在庫を分けて記録する。503後の未取得分は次回へ。',
}
for r in base:
    url, area, item, condition, ident = (r[k] for k in ['URL', '検査', '項目', '条件', '初回行'])
    status, evidence = '未確認', '初回台帳行 ' + ident + ' / 前回 remaining.tsv / ' + r['再開根拠']
    action = product_tasks.get(item, actions[area])
    path = urlsplit(url).path.strip('/')
    name = condition.split(' / 掲載')[0]
    model = next((key for key in tubes if '（' + key + '）' in name), None)
    if url in missing:
        status, evidence = '対象外', 'pages.jsonl.gz / render.jsonl / shared-results.jsonl.gz / templates.json / species-care.json / exclusions.json'
        action = '旧リンクの撤去を確認。URLは引き続き404。配信対象本文が存在せず、再掲されたら再開する。'
    elif area in ('B', 'C') and path == 'privacy.html':
        status, evidence, action = '対象外', 'pages.jsonl.gz /privacy.html・render.jsonl', '個人情報・広告等の方針。種や飼育条件に関する記述なし。'
    elif area == 'A':
        evidence += ' / answers-' + condition.split()[1].rstrip(':') + '.json'
        condition += '。今回の全列挙は回答判定と準備条件。画面を通した操作範囲は前回と同じ。'
    elif item.startswith('オリノコ'):
        evidence = 'care.json / orinoco.json / https://bfn.bsz-bw.de/files/1987/Schrift740.pdf#page=161'
        condition = '記事・診断の水温表示を確認。BfN資料に通年約26℃の記載があるが、安全な下限を示す記述なし。'
        action = 'この種の下限を裏付ける一次資料が得られるまで、限界値を案内しない。'
    elif item.startswith('皮膚吸収'):
        status, evidence, action = '対象外', 'water-dish.json / dish-best10.html / mobile.json', '公開記事から主な給水経路という断定を撤去。吸収の寄与率は確定していない。'
    elif area in ('B', 'C') and '共有結果' in item:
        evidence += ' / shared-articles.tsv / shared-results.jsonl.gz / shared-final.jsonl.gz'
        action = '公開結果とその種の資料を開き、学名以外の設備、温度、食性、法令などを条件別に照合する。'
    elif area == 'D' and path in info and '未列挙' in item:
        status, evidence, action = '対象外', 'pages.jsonl.gz / render.jsonl / ' + url, '本文と表示リンクを確認。商品掲載と販売導線がない。'
    elif area == 'D' and '設備要件・商品未選定' in name and item != '種・成長段階への適合':
        status, evidence = '対象外', 'data/products.js:2497 / uvb.json / 初回台帳行 ' + ident
        action = '甲長に合わせた水場の条件を示す欄。個別商品・販売先の設定なし。'
    elif name in maker and (item in ('商品名', '型番', 'JAN') or (item == '容量・入り数' and maker[name]['model'] in ('PT1855','PT1856'))):
        status, evidence = 'PASS', 'manufacturers.json / ' + maker[name]['url']
        action = 'メーカー単品と掲載データを照合。販売セット・画像・在庫はそれぞれ別行で追跡。'
    elif model and item in ('商品名', '型番', '寸法'):
        status, evidence = 'PASS', 'zoo-med.json / ' + tubes[model]['url'] + ' / docs/qa/commerce-identity-20261113.json'
        action = '交換管本体の型番・公称長22インチ・24Wを照合。灯具や販売セットは対象に含めていない。'
    results.append(dict(zip(FIELDS, [url, area, item, condition, status, evidence, action, ident])))

results.append(dict(zip(FIELDS, [
    'https://kamelifeguide.com/guides/turtle-not-eating.html', 'C', '食欲不振で受診を勧める時期',
    'ガイド2件・種別ページ等3件で本文、表、公開FAQ・検索回答に残った固定日数を照合。320px・390pxで表示確認。',
    'PASS', 'care.json / species-care.json / mobile.json / guides/turtle-not-eating.html:201 / https://vcahospitals.com/know-your-pet/turtles-aquatic-diseases',
    '公開済み。急な食欲低下は早めに相談、呼吸困難・ぐったりしている場合はすぐに連絡する案内に統一。', '追加C-受診'
])))
save('ledger.tsv', FIELDS, results)
save('remaining.tsv', FIELDS, [r for r in results if r['結果'] == '未確認'])
save('delta.tsv', FIELDS, [r for r in results if r['結果'] != '未確認'])
counts = []
for area in 'ABCD':
    rows = [r for r in results if r['検査'] == area]
    statuses = Counter(r['結果'] for r in rows)
    assert sum(statuses[k] for k in keys) == len(rows)
    counts.append({'検査': area, '対象': len(rows), **{k: statuses[k] for k in keys}})
save('counts.tsv', ['検査','対象',*keys], counts)
for c in counts:
    print(c)
queue = Counter((r['検査'], r['検査項目']) for r in results if r['結果'] == '未確認')
save('breakdown.tsv', ['検査','未確認の項目','件数'], [{'検査': a, '未確認の項目': i, '件数': n} for (a,i),n in sorted(queue.items())])
