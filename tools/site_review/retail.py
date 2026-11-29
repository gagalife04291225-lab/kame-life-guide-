"""Read public product detail pages without affiliate redirects or transactions."""
import csv
import json
import re
import sys
from pathlib import Path
from urllib.parse import parse_qs, urlsplit
from bs4 import BeautifulSoup
from inventory import fetch, ORIGIN, digest, write_table


def detail(link):
    if not link:
        return ""
    u=urlsplit(link)
    if u.hostname=="hb.afl.rakuten.co.jp":
        return detail(parse_qs(u.query).get("pc",[""])[0])
    if u.hostname in ("www.amazon.co.jp","amazon.co.jp"):
        m=re.search(r"/(?:dp|gp/product)/([A-Z0-9]{10})",u.path)
        return "https://www.amazon.co.jp/dp/"+m[1] if m else ""
    if u.hostname=="item.rakuten.co.jp":
        return "https://item.rakuten.co.jp"+u.path
    return ""


def examine(url):
    status,final,body,mime,error=fetch(url)
    title=""
    restricted=status in (401,403,429,503)
    if "html" in mime and status==200:
        doc=BeautifulSoup(body,"lxml")
        title=doc.title.get_text(" ",strip=True) if doc.title else ""
        restricted=restricted or bool(re.search(r"captcha|robot check|アクセスが集中|ロボットではない|リクエストを処理できません",title+" "+doc.get_text(" ",strip=True)[:300],re.I))
    return dict(url=url,status=status,final=final,title=title,restricted=restricted,error=error,
                sha256=digest(body) if body else "")


if __name__=="__main__":
    out=Path(sys.argv[1])
    urls=set()
    status,final,body,mime,error=fetch(ORIGIN+"/data/products.js")
    if status!=200:
        raise RuntimeError((status,error))
    # Never execute JavaScript received from the network.
    from subprocess import check_output
    import hashlib
    src=Path("data/products.js").read_bytes()
    match=body.replace(b"\r\n",b"\n")==src.replace(b"\r\n",b"\n")
    products=json.loads(check_output(["node","-e","process.stdout.write(JSON.stringify(Object.values(require('./data/products.js').PRODUCTS)))"]).decode())
    for item in products:
        urls.update(detail(item.get(f)) for f in ("affiliateUrl","rakutenUrl"))
    for file in (out/"render.jsonl", *sorted(out.glob("diagnosis-*.jsonl"))):
        for line in file.read_text(encoding="utf8").splitlines():
            row=json.loads(line)
            urls.update(detail(u) for u in row.get("links",[]))
            for c in row.get("products",[]):
                urls.update(detail(u) for u in c["links"])
    stopped=set()
    rows=[]
    for url in sorted(urls-{""}):
        host=urlsplit(url).netloc
        if host in stopped:
            r=dict(url=url,status=0,final="",title="",restricted=True,error="同ホストの制限検知後に未取得",sha256="")
        else:
            r=examine(url)
            if r["restricted"]:
                stopped.add(host)
        rows.append(r)
    write_table(out/"retail.tsv",rows[0],rows)
    (out/"product-data.json").write_text(json.dumps(dict(public_sha256=digest(body),main_equal=match,products=products),ensure_ascii=False,indent=1),encoding="utf8")
