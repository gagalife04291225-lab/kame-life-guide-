"""Separate homepage reachability from mere publication, sitemap and repository membership."""
import csv
import json
import subprocess
import sys
from collections import defaultdict, deque
from pathlib import Path
from urllib.parse import unquote, urldefrag
from inventory import ORIGIN, digest, write_table


def run(out):
    def tsv(file):
        return list(csv.DictReader((out/file).open(encoding="utf-8-sig"),delimiter="\t"))
    urls=tsv("urls.tsv")
    alias={unquote(r["url"]):r["group"] for r in urls}
    edges=defaultdict(set)
    def add(a,b):
        dest=unquote(urldefrag(b)[0])
        if a in alias and dest in alias:
            edges[alias[a]].add(alias[dest])
    for r in tsv("links.tsv"):
        add(unquote(r["from"]),r["to"])
    for line in (out/"render.jsonl").read_text(encoding="utf8").splitlines():
        r=json.loads(line)
        for target in r.get("links",[]):
            add(r["key"],target)
    seen=set()
    queue=deque([alias[ORIGIN+"/"]])
    while queue:
        node=queue.popleft()
        if node not in seen:
            seen.add(node)
            queue.extend(edges[node]-seen)
    records=[]
    for group in sorted(set(alias.values())):
        variants=[r for r in urls if r["group"]==group]
        records.append(dict(url=group,http=",".join(sorted({r["status"] for r in variants})),
              homepage_reachable=group in seen,public_sitemap=any("sitemap:public" in r["sources"] for r in variants),
              main_html=" | ".join(sorted({r["file"] for r in variants if r["file"]})),
              aliases=" | ".join(r["url"] for r in variants if r["url"]!=group),
              scope="全件登録。取得失敗は未確認" if any(r["status"]!="200" for r in variants) else "公開取得済み・監査対象"))
    write_table(out/"census.tsv",records[0],records)
    files=[]
    base=json.loads((out/"run.json").read_text(encoding="utf8"))["base"]
    for r in urls:
        if "main" not in r["sources"].split(","):
            continue
        file=r["file"]
        body=subprocess.check_output(["git","show",base+":"+file])
        files.append(dict(file=file,base=base,sha256=digest(body),public=r["url"],public_sha256=r["sha256"],
                          public_status=r["status"],byte_equal=r["status"]=="200" and r["sha256"]==digest(body)))
    write_table(out/"main-files.tsv",files[0],files)


if __name__=="__main__":
    run(Path(sys.argv[1]))
