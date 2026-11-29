"""Reconcile expected observations, missing evidence, result counts and URL scope."""
import csv
import gzip
import json
import sys
from collections import Counter
from pathlib import Path
from urllib.parse import unquote, urldefrag
from inventory import html_url


def verify(out):
    def table(n):
        return list(csv.DictReader((out/n).open(encoding="utf-8-sig"),delimiter="\t"))
    def lines(n):
        return [json.loads(x) for x in (out/n).read_text(encoding="utf8").splitlines()]
    rows=table("ledger.tsv")
    counts=table("counts.tsv")
    urls=table("urls.tsv")
    groups={r["group"] for r in urls}
    states=("PASS","FAIL","未確認","対象外")
    for row in rows:
        assert all(row.values()) and row["結果"] in states,row
    for r in counts:
        tally=Counter(x["結果"] for x in rows if x["検査"]==r["検査"])
        assert sum(tally.values())==int(r["対象"])==sum(int(r[k]) for k in states)
        assert all(tally[k]==int(r[k]) for k in states)
    for group in groups:
        assert {r["検査"] for r in rows if r["URL"]==group}==set("ABCD"),group
    known={unquote(r["url"]) for r in urls}
    live=lines("render.jsonl")
    discovered={unquote(urldefrag(u)[0]) for r in live for u in r.get("links",[]) if html_url(u)}
    assert not discovered-known,sorted(discovered-known)
    with gzip.open(out/"species-states.jsonl.gz","rt",encoding="utf8") as f:
        targets={(r["route"],r["index"]) for l in f if (r:=json.loads(l))}
    shared=table("shared-urls.tsv")
    with gzip.open(out/"shared-results.jsonl.gz","rt",encoding="utf8") as f:
        extra={unquote(urldefrag(u)[0]) for l in f for u in json.loads(l).get("links",[]) if html_url(u)}
    assert extra<=known|{unquote(r["url"]) for r in shared},sorted(extra-known)[:10]
    assert len({r["url"] for r in shared})==len(targets)
    for r in shared:
        assert {x["検査"] for x in rows if x["URL"]==r["url"]}==set("ABCD")
    taps=lines("result-taps.jsonl")
    for width in (320,390):
        actual=[(r["route"],r["index"]) for r in taps if r["width"]==width]
        assert len(actual)==len(targets) and set(actual)==targets
        paths=lines(f"diagnosis-{width}.jsonl")
        routes={r.split("/")[0] for r in (p["key"] for p in paths)}
        assert routes=={r for r,_ in targets}
        for route in routes:
            rr=[r for r in paths if r["key"].startswith(route+"/")]
            assert len({r["key"] for r in rr})==len(rr)
            successful=[r for r in rr if "error" not in r]
            if successful:
                sizes=successful[0]["sizes"]
                for i,n in enumerate(sizes):
                    if {r["choices"][i] for r in successful}!=set(range(n)):
                        assert any(r["検査項目"]=="未操作の回答組合せ" and r["結果"]=="未確認" for r in rows)
    issues=table("fixes.tsv")
    assert issues==[r for r in rows if r["結果"]=="FAIL"]
    assert len(rows)==sum(int(r["対象"]) for r in counts)
    unanswered=Counter((r["検査"],r["検査項目"]) for r in rows if r["結果"]=="未確認")
    report={"RESULT":"PARTIAL" if unanswered else "FAIL" if issues else "PASS","rows":len(rows),
            "urls":len(urls),"groups":len(groups),"shared_urls":len(shared),"rendered_discovered_outside_inventory":0,
            "unverified":{k+" "+i:v for (k,i),v in sorted(unanswered.items())}}
    (out/"reconciliation.json").write_text(json.dumps(report,ensure_ascii=False,indent=2),encoding="utf8")
    print(report["RESULT"],"rows",len(rows),"check totals reconcile")


if __name__=="__main__":
    verify(Path(sys.argv[1]))
