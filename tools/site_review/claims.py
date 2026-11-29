"""Extract comparable passages. Suggestions always require semantic review."""
import json
import re
from collections import defaultdict
from itertools import combinations
from functools import lru_cache
from pathlib import Path

from bs4 import BeautifulSoup, Tag

THEMES = {
    "水入れ・水深・換水": r"水入れ|水皿|飲み水|水場|水深|水換え|換水|水替え|温浴|水分|水質",
    "餌": r"エサ|えさ|フード|餌|主食|野菜|野草|肉食|草食|果物|給餌",
    "温度・湿度・UVB": r"温度|湿度|保温|℃|湿ら|UV[AB]|UVI|紫外線|バスキング",
    "設備・寸法": r"ケージ|水槽|設備|床材|シェルター|ライト|フィルター|ヒーター",
    "甲長・成長段階": r"甲長|成体|幼体|子ガメ|仔ガメ|ベビー|孵化|成長",
    "多頭": r"多頭|同居|単独|複数飼|混泳",
    "健康": r"受診|獣医|病気|皮膚|脱水|体重|感染|サルモネラ|症状",
    "法令": r"法令|規制|許可|外来生物|放流|CITES|譲渡|販売禁止|種の保存",
}
UNITS = "p,li,td,th,dt,dd,summary,h2,h3,h4,caption,figcaption,blockquote,.faq-body,.env-card,.care-first-note,.stat-item,.spec,.who,.sg-row"
BLOCK = {"div","section","article","p","tr","li","td","th","dt","dd","summary","aside","h1","h2","h3","h4","span","figcaption"}
TOPICS = {k: re.compile(v, re.I) for k,v in THEMES.items()}


def compact(s):
    return re.sub(r"\s+", " ", s).strip()


def objects(value):
    if isinstance(value,dict):
        yield value
        for child in value.values():
            yield from objects(child)
    elif isinstance(value,list):
        for child in value:
            yield from objects(child)


def passages(source):
    soup=BeautifulSoup(source,"html.parser")
    rows=[]
    def add(channel,line,text,context=""):
        text=compact(text)
        if text:
            rows.append(dict(channel=channel,line=line,text=text,context=compact(context),
                             themes=[k for k,p in TOPICS.items() if p.search(context+" "+text)]))
    for node in soup.select('script[type="application/ld+json"]'):
        try:
            data=json.loads(node.string or "")
        except ValueError:
            add("JSON-LD解析失敗",node.sourceline,"JSON syntax")
            continue
        for obj in objects(data):
            if obj.get("@type")=="Question":
                ans=obj.get("acceptedAnswer",{})
                for a in ans if isinstance(ans,list) else [ans]:
                    if isinstance(a,dict):
                        text=BeautifulSoup(str(a.get("text","")),"html.parser").get_text(" ",strip=True)
                        add("JSON-LD FAQ",node.sourceline,text,str(obj.get("name","")))
            if isinstance(obj.get("description"),str):
                add("JSON-LD説明",node.sourceline,obj["description"])
    for n in soup.select('meta[name="description"]'):
        add("検索説明",n.sourceline,n.get("content",""))
    for node in soup.select("script,style,nav,footer,template,summary .faq-tag"):
        node.decompose()
    root=soup.body or soup
    for question in root.select(".faq-q,dt,h2,h3,h4"):
        q=question.get_text(" ",strip=True)
        section=question.find_previous("h2")
        in_faq=question.name in ("h3","h4") and section and "よくある質問" in section.get_text(strip=True)
        if question.find_parent("details") or not (in_faq or "?" in q or "？" in q or "faq-q" in question.get("class",[])):
            continue
        answer=question.find_next_sibling()
        if answer and (answer.name in ("p","dd") or "faq-a" in answer.get("class",[])):
            add("表示Q&A",answer.sourceline,answer.get_text(" ",strip=True),q)
    seen=set()
    for txt in root.find_all(string=True):
        if type(txt).__name__!="NavigableString" or not txt.strip():
            continue
        node=next((p for p in txt.parents if p.name in BLOCK),txt.parent)
        faq=node.find_parent("details") or (node if node.name=="details" else None)
        card=node.find_parent(class_=re.compile(r"^(sk-card|item|product-card)$"))
        table=node.find_parent("tr")
        if faq and faq.find("summary") and txt.find_parent("summary") is None:
            node=faq
            text=" ".join(s.strip() for s in node.stripped_strings if s not in node.summary.stripped_strings)
            kind="折りたたみ"
            context=node.summary.get_text(" ",strip=True)
        elif table:
            node=table
            kind="表"
            text=node.get_text(" ",strip=True)
            context=""
        else:
            box=next((p for p in [node,*node.parents] if isinstance(p,Tag) and
                      set(p.get("class",[])) & {"env-card","care-first-note","stat-item","sg-row","spec","who","faq-body"}),None)
            node=box or node
            kind="商品カード" if card else "注意" if "note" in " ".join(node.get("class",[])) else "本文"
            text=node.get_text(" ",strip=True)
            context=card.h3.get_text(" ",strip=True) if card and card.h3 else ""
        key=(id(node),kind)
        if key not in seen:
            seen.add(key)
            add(kind,node.sourceline,text,context)
    return rows


# Only compare statements about the same resource and overlapping explicit scopes.
RESOURCE=r"(?:水入れ|飲み水用の皿|水飲み皿|水皿|給水容器)"
REQUIRE=re.compile(RESOURCE+r"(?:を|は|が)(?:いつでも|常に|常時)?(?:常設|設置する|置いておく|用意する|必要です)")
OMIT=re.compile(RESOURCE+r"(?:を|は|が)(?:置かず|置かない|設置しない|設けない|不要)")
AXES=[(r"幼体|子ガメ|幼龜",r"成体|親ガメ"),(r"水棲",r"陸棲"),
      (r"ケージ内|飼育容器内",r"輸送中|移動中"),(r"オス|雄のみ",r"メス|雌のみ")]


def incompatible_scope(a,b):
    names_a={name for name in species_names() if name in a}
    names_b={name for name in species_names() if name in b}
    if names_a and names_b and names_a.isdisjoint(names_b):
        return True
    temporary=r"(?:清掃|掃除|洗浄|水替え|換水)(?:の間|中)(?:だけ|に限り)"
    if bool(re.search(temporary,a))!=bool(re.search(temporary,b)):
        return True
    for left,right in AXES:
        if (re.search(left,a) and re.search(right,b) and not re.search(right,a) and not re.search(left,b)
            or re.search(right,a) and re.search(left,b) and not re.search(left,a) and not re.search(right,b)):
            return True
    return False


@lru_cache(maxsize=1)
def species_names():
    file=Path("data/species-master.json")
    return tuple(s["wamei"] for s in json.loads(file.read_text(encoding="utf8"))["species"])


def candidates(rows):
    out=[]
    positives=[r for r in rows if REQUIRE.search(r["text"])]
    negatives=[r for r in rows if OMIT.search(r["text"])]
    for a in positives:
        for b in negatives:
            if a is not b and not incompatible_scope(a["context"]+a["text"],b["context"]+b["text"]):
                out.append(("給水容器の要否",a,b))
    group=defaultdict(list)
    for r in rows:
        if r["channel"] in ("折りたたみ","表示Q&A","JSON-LD FAQ"):
            q=re.sub(r"^[QＱ][.．：:\s]*|[\s？?]","",r["context"])
            group[q].append(r)
    for rs in group.values():
        for a,b in combinations(rs,2):
            if "JSON-LD FAQ" in (a["channel"],b["channel"]) and a["channel"]!=b["channel"] and re.sub(r"\s","",a["text"])!=re.sub(r"\s","",b["text"]):
                out.append(("FAQ表示／検索説明の文面差",a,b))
    return out
