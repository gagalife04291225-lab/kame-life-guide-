"""Index measured quantities with their qualifiers; never turn differences into verdicts."""
import csv
import gzip
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlsplit
from inventory import write_table

LABELS={"水温":"水温","バスキング":"バスキング|ホットスポット","湿度":"湿度","水深":"水深",
        "飼育容器":"ケージ|水槽","体格":"甲長","UV照射":"UVI|UV指数|紫外線指数","換水頻度":"換水|水換え"}
NUM=re.compile(r"(\d+(?:\.\d+)?)(?:\s*[〜~–−～-]\s*(\d+(?:\.\d+)?))?\s*(°C|cm|mm|%|回|日|m²|m2)")
SCOPE=re.compile("幼体|子ガメ|成体|亜成体|孵化|メス|オス|冬|夏|夜間|夜|昼|水中|陸地|外寸|内寸|全長|最大|平均|目安|最低|通常|局所|全体|乾燥時|雨季")


def run(out):
    quantities=defaultdict(list)
    with gzip.open(out/"passages.tsv.gz","rt",encoding="utf-8-sig") as f:
        for line,r in enumerate(csv.DictReader(f,delimiter="\t"),2):
            for sentence in re.split(r"[。！？\n]",r["text"]):
                text=unicodedata.normalize("NFKC",sentence)
                labels=[k for k,pat in LABELS.items() if re.search(pat,text+r["context"])]
                for m in NUM.finditer(text):
                    relevant={"水温":["°C"],"バスキング":["°C"],"湿度":["%"],"水深":["cm","mm"],
                              "飼育容器":["cm","mm","m2","m²"],"体格":["cm","mm"],"UV照射":[],
                              "換水頻度":["回","日"]}
                    for label in labels:
                        unit=m[3]
                        if unit not in relevant[label]:
                            continue
                        low=float(m[1])
                        high=float(m[2] or m[1])
                        if unit=="mm":
                            low,high,unit=low/10,high/10,"cm"
                        qualifiers="|".join(sorted(set(SCOPE.findall(text+r["context"]))))
                        quantities[(r["url"],label,unit,qualifiers)].append((line,low,high,r["channel"],r["line"],sentence))
    with gzip.open(out/"quantities.tsv.gz","wt",encoding="utf-8-sig",newline="") as f:
        w=csv.writer(f,delimiter="\t",lineterminator="\n")
        w.writerow(["URL","テーマ候補","単位","前提語","passages行","下限","上限","箇所","公開ソース行","原文"])
        for key,items in sorted(quantities.items()):
            for item in items:
                w.writerow([*key,*item])
    rows=[]
    for (url,label,unit,q),items in quantities.items():
        if len({(i[1],i[2]) for i in items})<2 or len({i[3] for i in items})<2:
            continue
        rows.append(dict(url=url,label=label,unit=unit,qualifiers=q,passage_lines=",".join(str(v) for v in sorted({i[0] for i in items})),
                         values=" / ".join(sorted({f"{i[1]:g}–{i[2]:g}" for i in items}))))
    write_table(out/"quantity-candidates.tsv",["url","label","unit","qualifiers","passage_lines","values"],rows)


if __name__=="__main__":
    run(Path(sys.argv[1]))
