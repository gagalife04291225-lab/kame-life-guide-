"""Fingerprint reviewed claims and build a conservative repeat-audit evidence queue."""
import argparse
import csv
import hashlib
import json
import re
from pathlib import Path
from urllib.parse import urldefrag, urlsplit
from inventory import fetch, digest, write_table, ORIGIN

OFFICIAL={"www.rvc.ac.uk","product.gex-fp.co.jp","www.torontozoo.com","iucn-tftsg.org",
          "www.env.go.jp","webapps.fhsu.edu","www.shinwasokutei.co.jp","vcahospitals.com"}


def tsv(path):
    with path.open(encoding="utf-8-sig") as f:
        return list(csv.DictReader(f,delimiter="\t"))


def build(out,previous=None):
    base=previous or out
    reviews=[]
    if (base/"review.json").exists():
        data=json.loads((base/"review.json").read_text(encoding="utf8"))
        reviews.extend((ORIGIN+"/"+p,*tail) for p,*tail in data["rows"])
    if (base/"field-review.tsv").exists():
        reviews.extend(tuple(row.values()) for row in tsv(base/"field-review.tsv"))
    if (base/"reused.tsv").exists():
        seen={tuple(r[:3]) for r in reviews}
        reviews.extend(tuple(r.values()) for r in tsv(base/"reused.tsv") if tuple(r.values())[:3] not in seen)
    from ledger import FIELDS
    urls={r["url"]:r for r in tsv(out/"urls.tsv")}
    before={r["key"]:r for r in tsv(previous/"review-fingerprints.tsv")} if previous else {}
    shared_changed=False
    if previous:
        import subprocess
        old=json.loads((previous/"run.json").read_text(encoding="utf8"))["base"]
        new=json.loads((out/"run.json").read_text(encoding="utf8"))["base"]
        changed=subprocess.check_output(["git","diff","--name-only",old,new],encoding="utf8").splitlines()
        shared_changed=any(p.startswith(("js/","data/","css/","shindan/","assets/","images/"))
                           or "template" in p.lower() or "faq" in p.lower() for p in changed)
    snapshot_file=out/"official-snapshots.tsv"
    external={r["url"]:{**r,"status":int(r["status"])} for r in tsv(snapshot_file)} if snapshot_file.exists() else {}
    records=[]
    retained=[]
    for values in reviews:
        u,a,item,scope,result,ev,action=values
        key=u+" "+a+" "+item
        refs=re.findall(r"https?://[^\s|]+",ev)
        paths=set(re.findall(r"(?<![\w/.-])([\w/-]+\.(?:html|js)):\d+",ev))
        paths.add(urlsplit(u).path.strip("/") or "index.html")
        parts=[]
        eligible=result in ("PASS","FAIL") and bool(paths) and not shared_changed
        for p in sorted(paths):
            measured=urls.get(ORIGIN+"/"+p,{})
            if measured.get("status")!="200" or measured.get("main_equal")!="True":
                eligible=False
            parts.append(p+"="+measured.get("sha256","未確認"))
        for ref in sorted(refs):
            if urlsplit(ref).hostname not in OFFICIAL:
                eligible=False
                continue
            ref=urldefrag(ref)[0]
            if ref not in external:
                status,final,body,_,error=fetch(ref)
                external[ref]=dict(url=ref,final=final,status=status,sha256=digest(body) if status==200 else "",error=error)
            src=external[ref]
            eligible=eligible and src["status"]==200
            parts.append(ref+"="+src["sha256"])
        if re.search("カード|購入|価格|在庫|販売先",scope) or a=="D":
            eligible=False
        h=digest("\n".join([key,scope,ev,*parts]).encode())
        decision="前回根拠を再利用" if eligible and key in before and before[key]["hash"]==h and before[key]["eligible"]=="True" else "再評価" if previous else "初回"
        records.append(dict(key=key,hash=h,eligible=eligible,decision=decision,dependencies=" | ".join(parts)))
        if decision=="前回根拠を再利用":
            retained.append(dict(zip(FIELDS,(u,a,item,scope,result,ev,"前回の確認範囲のみ。"+action))))
    write_table(out/"review-fingerprints.tsv",["key","hash","eligible","decision","dependencies"],records)
    write_table(out/"official-snapshots.tsv",["url","final","status","sha256","error"],external.values())
    if previous:
        write_table(out/"reused.tsv",FIELDS,retained)


if __name__=="__main__":
    ap=argparse.ArgumentParser()
    ap.add_argument("out",type=Path)
    ap.add_argument("--previous",type=Path)
    args=ap.parse_args()
    build(args.out,args.previous)
