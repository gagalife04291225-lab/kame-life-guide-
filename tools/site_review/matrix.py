"""Cross-index public passages by named species and theme; generic advice stays separate."""
import csv
import gzip
import json
import sys
from collections import defaultdict
from pathlib import Path
from urllib.parse import urlsplit
from claims import TOPICS


def run(out):
    index=defaultdict(lambda:defaultdict(list))
    catalog=json.loads(Path("data/species-master.json").read_text(encoding="utf8"))["species"]
    names={s["wamei"]:s.get("page") for s in catalog}
    owners={v:k for k,v in names.items() if v}
    with gzip.open(out/"passages.tsv.gz","rt",encoding="utf-8-sig") as f:
        for i,r in enumerate(csv.DictReader(f,delimiter="\t"),2):
            file=urlsplit(r["url"]).path.lstrip("/")
            if not r["themes"]:
                continue
            named={name for name in names if name in r["text"]+r["context"]}
            if file in owners:
                named.add(owners[file])
            for name in named or {"（種を特定せず。適用範囲を個別に判断）"}:
                for topic in r["themes"].split("|"):
                    index[(name,topic)][file].append(i)
    with gzip.open(out/"species-states.jsonl.gz","rt",encoding="utf8") as f:
        for i,line in enumerate(f,1):
            r=json.loads(line)
            text=" ".join([r["condition"],*r["advice"]])
            for topic,pattern in TOPICS.items():
                if pattern.search(text):
                    index[(r["name"],topic)]["species-states.jsonl.gz"].append(i)
    with gzip.open(out/"comparison-index.tsv.gz","wt",encoding="utf-8-sig",newline="") as f:
        writer=csv.writer(f,delimiter="\t",lineterminator="\n")
        writer.writerow(["種または文脈候補","テーマ","比較元","passages.tsv.gzの行（診断のみspecies-statesの行）"])
        for (name,topic),files in sorted(index.items()):
            for file,refs in files.items():
                writer.writerow([name,topic,file,",".join(map(str,refs))])


if __name__=="__main__":
    run(Path(sys.argv[1]))
