"""Index every observed seller link independently, including inline links outside cards."""
import csv
import gzip
import json
import re
import sys
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlsplit, urljoin
from bs4 import BeautifulSoup
from inventory import write_table
from retail import detail


def seller(url):
    if not isinstance(url,str):
        return False
    h=urlsplit(url).hostname or ""
    return any(h==host or h.endswith("."+host) for host in ("amazon.co.jp","amazon.com","amzn.to","amzn.asia","rakuten.co.jp","rakuten.ne.jp","r10.to"))


def run(out,cache):
    origins=defaultdict(set)
    def add(url,ref,kind,label):
        if seller(url):
            origins[url].add((ref,kind,label.strip()[:110]))
    with (out/"urls.tsv").open(encoding="utf-8-sig") as f:
        rows=list(csv.DictReader(f,delimiter="\t"))
    seen=set()
    for r in rows:
        if r["status"]!="200" or r["sha256"] in seen:
            continue
        seen.add(r["sha256"])
        doc=BeautifulSoup((cache/r["sha256"]).read_text(encoding="utf-8-sig"),"html.parser")
        for a in doc.select("a[href]"):
            u=urljoin(r["url"],a["href"])
            label=a.get_text(" ",strip=True) or a.get("aria-label","")
            add(u,r["url"]+" L"+str(a.sourceline),"公開HTML",label)
    with (out/"render.jsonl").open(encoding="utf8") as f:
        for i,l in enumerate(f,1):
            r=json.loads(l)
            for u in r.get("links",[]):
                add(u,r["key"],"描画DOM","render.jsonl:"+str(i))
    with gzip.open(out/"species-states.jsonl.gz","rt",encoding="utf8") as f:
        for i,l in enumerate(f,1):
            r=json.loads(l)
            for name,_,links,_ in r["cards"]:
                for u in links:
                    add(u,"species-states.jsonl.gz:"+str(i),"診断 "+r["name"],name)
    with gzip.open(out/"seller-occurrences.tsv.gz","wt",encoding="utf-8-sig",newline="") as f:
        w=csv.writer(f,delimiter="\t",lineterminator="\n")
        w.writerow(["販売リンク","掲載元","箇所","文言または根拠"])
        for url,refs in sorted(origins.items()):
            for ref in sorted(refs):
                w.writerow([url,*ref])
    result=[]
    for url,refs in sorted(origins.items()):
        direct=detail(url)
        h=urlsplit(url).hostname or ""
        kind="商品詳細" if direct else "商品検索" if ("search." in h or "/s?" in url) else "短縮・その他"
        result.append(dict(url=url,kind=kind,detail=direct,occurrences=len(refs),first=min(refs)[0]))
    write_table(out/"seller-links.tsv",["url","kind","detail","occurrences","first"],result)


if __name__=="__main__":
    run(*map(Path,sys.argv[1:]))
