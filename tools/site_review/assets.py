import csv
import json
import sys
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path
from urllib.parse import urljoin, urldefrag, urlsplit
from bs4 import BeautifulSoup
from inventory import fetch, write_table, internal, digest


def run(out,cache):
    urls={}
    def put(url,role):
        if url.startswith(("http://","https://")):
            urls.setdefault(urldefrag(url)[0],set()).add(role)
    def table(name):
        with (out/name).open(encoding="utf-8-sig") as f:
            return list(csv.DictReader(f,delimiter="\t"))
    sources=table("urls.tsv")
    for r in sources:
        if r["status"]!="200":
            continue
        doc=BeautifulSoup((cache/r["sha256"]).read_bytes(),"lxml",from_encoding="utf8")
        for img in doc.select("img[src],source[srcset],img[srcset]"):
            if img.get("src"):
                put(urljoin(r["final"],img["src"]),"img")
            for candidate in img.get("srcset","").split(","):
                if candidate.strip():
                    put(urljoin(r["final"],candidate.split()[0]),"srcset")
    for line in (out/"render.jsonl").read_text(encoding="utf8").splitlines():
        for url,_,_ in json.loads(line).get("images",[]):
            put(url,"DOM img")
    html={r["url"] for r in sources}
    for r in table("links.tsv"):
        dest=urldefrag(r["to"])[0]
        if dest not in html:
            put(dest,"内部リンク")
    def get(item):
        url,roles=item
        status,final,body,mime,error=fetch(url)
        return dict(url=url,roles="|".join(sorted(roles)),status=status,final=final,mime=mime,
                    bytes=len(body),sha256=digest(body) if body else "",error=error)
    # A GET is evidence about the image resource; display is checked separately.
    with ThreadPoolExecutor(max_workers=5) as pool:
        rows=list(pool.map(get, sorted(urls.items())))
    write_table(out/"assets.tsv",rows[0],rows)


if __name__=="__main__":
    run(*map(Path,sys.argv[1:]))
