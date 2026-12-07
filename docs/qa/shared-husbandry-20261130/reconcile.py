"""Reconcile the two reviewed claims for every actual result. Run from a checkout of the audited revision."""
import csv
import gzip
import json
import re
import sys
from collections import Counter
from pathlib import Path
from urllib.parse import urlsplit
from bs4 import BeautifulSoup

prior, runfile, out = map(Path, sys.argv[1:4])
root = Path.cwd()
bfn = 'https://bfn.bsz-bw.de/files/1987/Schrift740.pdf#page='
nsw = 'https://education.nsw.gov.au/teaching-and-learning/animals-in-schools/animals-in-schools-species/australian-native-animals/eastern-snake-necked-turtle/eastern-snake-necked-turtle-enclosure'
rspca = 'https://www.rspca.org.uk/documents/1494939/0/Slider%2BTerrapin%2BCare%2BSheet%2B%28PDF%2B326KB%29.pdf/99f27eac-901c-76b8-bf7f-4664f842f452#page=2'
aus = 'https://kb.rspca.org.au/categories/companion-animals/other-pets/reptiles/how-should-i-care-for-my-turtles'
rvc = 'https://www.rvc.ac.uk/Media/Default/Beaumont%20Sainsbury%20Animal%20Hospital/documents/caring-for-your-mediterranean-tortoise.pdf#page=1'
headers = ['URL','種','経路','検査項目','確認した箇所と条件','診断の表示','改訂前の診断','照合時の注意','記事の該当箇所','記事の終生欄','結果','資料の該当箇所と判断','根拠URLまたはファイルと行','対応']


def read_table(p):
    with p.open(encoding='utf-8-sig',newline='') as f:
        return list(csv.DictReader(f, delimiter='\t'))


def save(file, fields, rows):
    with (out/file).open('w',encoding='utf-8-sig',newline='') as f:
        w=csv.DictWriter(f,fieldnames=fields,delimiter='\t',lineterminator='\n')
        w.writeheader()
        w.writerows(rows)


with gzip.open(runfile,'rt',encoding='utf8') as f:
    results=[r for r in map(json.loads,f) if r.get('screen')=='screen-result']
articles={r['URL']:r for r in read_table(prior/'shared-articles.tsv')}
with gzip.open(prior/'shared-final.jsonl.gz','rt',encoding='utf8') as f:
    before={r['url']:r for r in map(json.loads,f)}
routes={r['species']:r['route'] for r in results if r['route']!='all'}
master={s['slug']:s for s in json.loads((root/'data/species-master.json').read_text(encoding='utf8'))['species']}
public={r['path']:r for r in json.loads((out/'public-base.json').read_text())}
assert len(results)==222 and len(routes)==111 and set(articles)=={r['url'] for r in results}
taxon_notes={
    'Sternotherus':(352,'活動期の水温と幼体飼育の水温を別に記載。季節を問わず水温計を同じ値に設定する根拠にはできない。','属の飼育例に底面50×30cmからと記載。単独・複数、種、隠れ場所の条件まで見る必要がある。'),
    'Staurotypus':(335,'同属2種の成体で26〜28℃。幼体と耐えられる下限は別の項目。','大型になる種のほうが広い水槽を要する。国内の規格水槽で足りる長さは示されていない。'),
    'Kinosternon':(306,'飼育欄は北米群20〜25℃、熱帯群23〜28℃。群のリストと学名・亜種の扱いを照合し、産地名だけで当てはめない。','単独飼育や相性への配慮を記すが、掲載されている規格水槽の長さを支持する寸法はこの節にない。'),
    'Rhinoclemmys':(256,'保温が必要な地域と季節を記す。各種の年間水温の絶対値はこの節にない。','種によって陸と水の面積配分が異なる。配分から水槽の長さを逆算できない。'),
    'Apalone':(373,'夏の日中の水温25〜30℃。夜は下げる飼育例。卵の孵化温度を除外。','成体メスの水槽長150〜200cm。A. mutica と A. spinifera の小さいオスは区別。'),
    'Chelus':(161,'マタマタ属2種共通の飼育欄は通年約26℃。耐えられる下限や孵化温度とは異なる。','成体の体格と移動に応じて広い底面を確保し、特注も必要。共通の最小寸法は示していない。'),
}
allrows=[]
for actual in results:
    name,url=actual['name'],actual['url']
    a=articles[url]; latin=a['診断の学名']; genus=latin.split()[0]; path=a['種記事']
    slug=Path(path).stem if path else ''
    html=(root/path).read_text(encoding='utf8') if path else ''
    dom=BeautifulSoup(html,'html.parser')
    if path: assert public[path]['match']
    lead=dom.select_one('.ls-lead'); stage=lead.get_text(' ',strip=True) if lead else ''
    values=[]
    for label in dom.select('.env-label'):
        value=label.find_next_sibling(class_='env-value')
        if value:values.append((label.get_text(' ',strip=True),value.get_text(' ',strip=True),f'{path}:{label.sourceline}'))
    for field in ['水温','成体の水槽・ケージ寸法']:
        water=field=='水温'
        selected=[(k,v,loc) for k,v,loc in values if ('水温' in k if water else bool(re.search('ケージ|水槽|必要環境|飼育スペース',k)))]
        v=actual['values'].get('温度帯' if water else '水槽サイズ','')
        subject='常設の水域。活動期・昼夜・通年・幼体を区別。' if water else '成体の飼育場所。幼体の開始時、雌雄、単独と複数、長さと床面積を区別。'
        note='同じ種・成長段階の水温を示す一次資料の該当節まで確認できていない。' if water else '掲載寸法を成体で検証できる一次資料が不足。サイト内の一致だけでは確定できない。'
        status='未確認';source=''
        if genus in taxon_notes:
            page,tw,sw=taxon_notes[genus];source=bfn+str(page);note=tw if water else sw
        if genus=='Trachemys':
            source=rspca;note='RSPCAの目安は幼体約25℃・成体22℃。' if water else 'RSPCAは遊泳スペースと乾いた陸場を示す。規格長だけでは照合できない。'
            if slug=='red-eared-slider':
                source+=' | https://vcahospitals.com/know-your-pet/turtles-aquatic-housing'
                note+=' VCAのアカミミガメの案内は水温24〜29℃。' if water else ' VCAの遊泳長の目安は甲長の4〜6倍。外寸は有効遊泳長と異なる。'
        if slug=='alabama-map-turtle':
            source=bfn+'214';note='この節は大型頭部の5種が対象。広い水槽と産卵場所が必要。種別記事の規格寸法・通年水温を直接裏付けていない。'
        if slug=='indochinese-box-turtle':
            source=bfn+'237';note='単独、湿ったテラリウムと浅い水場。正確な水槽長や水温はこの節に提示されていない。'
        if slug=='eastern-long-necked-turtle':
            source=aus if water else nsw;note='水中と水面の上で温度を測り、場所による差を設ける。水温の一律の数値は取り下げ。' if water else '室内の成体は4フィートが目安。最大個体の甲長に応じた水域、全身を乾かせる陸場が条件。'
            if not water and '約120cm' in v and '約120cm' in stage and source in html:status='PASS'
        if genus=='Testudo' and not water:
            source=rvc;note='RVCの具体的な寸法例は小さい幼体用。成体の寸法や亜種固有の最低値には転用できない。'
        if water and routes[name]=='land' and not selected:
            status='対象外';note='陸棲の飼育案内。診断の温度帯は気温・保温で、記事に常設水槽の水温指定なし。飲み水や温浴は別条件。';source=''
        if genus=='Apalone' and source in html:
            target='25〜30℃' if water else '150〜200cm'
            assert target in v and any(target in x[1] for x in selected)
            assert ('夏の日中' if water else '成体メス') in v
            status='PASS'
        if genus=='Chelus' and source in html:
            assert ('約26℃' in v and any('約26℃' in x[1] for x in selected)) if water else ('向き' in v and '特注' in stage)
            status='PASS'
        if water and (slug=='herrera-mud-turtle' or genus=='Staurotypus'):
            target='23〜28℃' if slug=='herrera-mud-turtle' else '26〜28℃'
            assert target in v and any(target in x[1] for x in selected) and source in html
            status='PASS'
        if not water and slug=='herrera-mud-turtle':
            note+=' 診断から45cmを撤回。成体の寸法を確かめる根拠は未取得。'
        if not path:note+=' 個別の種記事がないため、結果画面と種別記事の照合は未確認。'
        if not water and not v:note+=' 基本スペックには数値欄がなく、結果本文の記述と記事を区別。'
        observed=v or '独立した水槽寸法欄なし'
        oldfield='温度帯' if water else '水槽サイズ'
        oldtext=before[url]['text'].splitlines()
        old=oldtext[oldtext.index(oldfield)+1] if oldfield in oldtext else '独立した水槽寸法欄なし'
        if water:
            if status=='対象外':
                comparison='陸上の加温と水槽の水温を分けた。'
            elif not selected:
                comparison='記事に同じ測定箇所の欄がない。'
            elif any(old in text or text in old for _,text,_ in selected):
                comparison='元の表示と共通する値がある。対象時期と測定位置、出典を別に確認。'
            else:
                comparison='元の表示と記事の水温欄に違いがある。活動期・昼夜・幼体・設定値かどうかを確認。'
        elif not v:
            comparison='専用欄がないため基本スペックからは成体寸法を確定できない。'
        elif old!=v:
            comparison='元の表示を訂正。右欄の長さが外寸か、必要な底面の内寸かを区別。'
        else:
            comparison='開始時と終生、性別、単独・複数の条件を区別。幅だけで十分な広さとは判断しない。'
        article=' ／ '.join(k+' '+val for k,val,_ in selected) or '同じ項目名の環境表なし'
        loc=' | '.join(r[2] for r in selected)
        link=' | '.join(filter(None,[runfile.name+' / '+name,path+':'+str(lead.sourceline) if lead and not water else '',loc,source]))
        follow={'未確認':'条件をそろえた一次資料と記事の本文・FAQを照合。','PASS':'該当する設定値または寸法の案内だけ確認。','対象外':'常設水域の案内が加われば再検査。'}[status]
        allrows.append(dict(zip(headers,[url,name,actual['route'],field,subject,observed,old,comparison,article,stage if not water else '',status,note,link,follow])))
assert len({(r['URL'],r['検査項目']) for r in allrows})==444
save('ledger.tsv',headers,allrows)
summary=[]
for field in ('水温','成体の水槽・ケージ寸法'):
    c=Counter(r['結果'] for r in allrows if r['検査項目']==field)
    assert sum(c.values())==222
    summary.append({'項目':field,'対象':222,**{k:c[k] for k in ('PASS','FAIL','未確認','対象外')}})
save('counts.tsv',list(summary[0]),summary)
print(summary)
