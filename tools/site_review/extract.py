"""Write thematic evidence for every fetched document and reusable review signals."""
import csv
import gzip
import json
import sys
from collections import Counter
from pathlib import Path
from claims import passages, candidates
from inventory import write_table


def extract(out,cache):
    rows=list(csv.DictReader((out/"urls.tsv").open(encoding="utf-8-sig"),delimiter="\t"))
    by_hash={}
    for r in rows:
        if r["status"]=="200" and "html" in r["mime"]:
            h=r["sha256"]
            if h not in by_hash or r["url"]==r["canonical"]:
                by_hash[h]=r
    signals=[]
    with gzip.open(out/"passages.tsv.gz","wt",encoding="utf-8-sig",newline="") as f:
        fields=["sha256","url","line","channel","context","themes","text"]
        table=csv.DictWriter(f,fields,delimiter="\t",lineterminator="\n")
        table.writeheader()
        for h,r in sorted(by_hash.items(),key=lambda x:x[1]["url"]):
            data=passages((cache/h).read_text(encoding="utf-8-sig"))
            for kind,a,b in candidates(data):
                signals.append(dict(url=r["url"],sha256=h,rule=kind,source_a=a["channel"],line_a=a["line"],text_a=a["text"],
                                    source_b=b["channel"],line_b=b["line"],text_b=b["text"]))
            for p in data:
                table.writerow(dict(sha256=h,url=r["url"],**{**p,"themes":"|".join(p["themes"])}))
    write_table(out/"candidates.tsv",["url","sha256","rule","source_a","line_a","text_a","source_b","line_b","text_b"],signals)
    print("documents",len(by_hash),"candidates",Counter(s["rule"] for s in signals))


if __name__=="__main__":
    extract(*map(Path,sys.argv[1:]))
