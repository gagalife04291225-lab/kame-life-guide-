"""Join complete FAQ question and answer text. No husbandry verdict is inferred."""
import csv
import gzip
import re
import sys
from collections import defaultdict
from pathlib import Path
from inventory import write_table


def normalize(s):
    return re.sub(r"\s+", "", s)


def question(s):
    return re.sub(r"^[QＱ][.．:：]?", "", normalize(s)).rstrip("?？")


def run(out):
    source=defaultdict(list)
    with gzip.open(out/"passages.tsv.gz","rt",encoding="utf-8-sig") as f:
        for row in csv.DictReader(f,delimiter="\t"):
            if row["channel"] in ("折りたたみ","表示Q&A","JSON-LD FAQ"):
                source[row["sha256"]].append(row)
    rows=[]
    for h,passages in source.items():
        for ans in (r for r in passages if r["channel"]=="JSON-LD FAQ"):
            display=[r for r in passages if r["channel"]!="JSON-LD FAQ" and question(r["context"])==question(ans["context"])]
            equal=bool(display) and all(normalize(r["text"])==normalize(ans["text"]) for r in display)
            rows.append(dict(url=ans["url"],sha256=h,question=ans["context"],ld_line=ans["line"],
                             visible_lines=",".join(str(r["line"]) for r in display),
                             status="全文一致" if equal else "文面差" if display else "質問対応未同定"))
    write_table(out/"faq-pairs.tsv",["url","sha256","question","ld_line","visible_lines","status"],rows)


if __name__=="__main__":
    run(Path(sys.argv[1]))
