"""Inspect public seller-published structured offers on successfully reached Rakuten pages."""
import csv
import json
import sys
from pathlib import Path
from bs4 import BeautifulSoup
from claims import objects
from inventory import fetch, digest
from urllib.parse import urlsplit


def run(out):
    stopped=False
    with (out/"offers.jsonl").open("w",encoding="utf8") as f:
        for r in csv.DictReader((out/"retail.tsv").open(encoding="utf-8-sig"),delimiter="\t"):
            if urlsplit(r["url"]).netloc!="item.rakuten.co.jp" or r["status"]!="200" or r["restricted"]!="False":
                continue
            if stopped:
                row=dict(error="制限後は未取得")
            else:
                status,final,body,mime,error=fetch(r["url"])
                soup=BeautifulSoup(body,"lxml")
                stopped=status in (401,403,429,503) or bool(soup.select_one("input[name=captcha]"))
                items=[]
                for s in soup.select('script[type="application/ld+json"]'):
                    try:
                        data=json.loads(s.string or "")
                    except ValueError:
                        continue
                    for o in objects(data):
                        if o.get("@type") in ("Product","ProductGroup"):
                            # Retain identification and offer evidence, not reviews or descriptions.
                            items.append({k:v for k,v in o.items() if k in ("name","sku","mpn","gtin","gtin13","gtin12","image","brand","offers")})
                row=dict(status=status,final=final,sha256=digest(body),products=items,error=error)
            f.write(json.dumps(dict(url=r["url"],**row),ensure_ascii=False)+"\n")
            f.flush()


if __name__=="__main__":
    run(Path(sys.argv[1]))
