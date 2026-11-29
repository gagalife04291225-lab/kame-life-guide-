"""Run the unscheduled, read-only audit. Each run gets a separate evidence directory."""
import argparse
import gzip
import json
import subprocess
import sys
from datetime import datetime, timezone
from pathlib import Path
from urllib.parse import urldefrag, unquote

from inventory import crawl, html_url
from reuse import tsv

HERE=Path(__file__).resolve().parent


def main():
    parser=argparse.ArgumentParser()
    parser.add_argument("out",type=Path)
    parser.add_argument("cache",type=Path)
    parser.add_argument("--previous",type=Path)
    args=parser.parse_args()
    out=args.out
    out.mkdir(parents=True,exist_ok=False)
    def command(*cmd):
        subprocess.run(cmd,check=True)
    def step(file,*arguments):
        command(sys.executable,"-X","utf8",str(HERE/(file+".py")),*map(str,arguments))
    def git(*arguments):
        return subprocess.check_output(["git",*arguments],encoding="utf8").strip()
    remote=git("ls-remote","origin","refs/heads/main").split()[0]
    if git("rev-parse","HEAD")!=remote:
        raise SystemExit("最新mainで作った隔離worktreeから実行してください")
    meta=dict(base=remote,branch=git("branch","--show-current"),started=datetime.now(timezone.utc).isoformat())
    if meta["branch"]=="main":
        raise SystemExit("隔離ブランチを使用してください")
    (out/"run.json").write_text(json.dumps(meta,indent=2),encoding="utf8")
    prs=subprocess.check_output(["gh","pr","list","--state","open","--limit","200","--json","number,title,headRefOid,headRefName,baseRefName,url"])
    (out/"open-pr.json").write_bytes(prs)
    step("test_regression")
    crawl(out,args.cache,None)
    step("shared",out)
    with gzip.open(out/"shared-results.jsonl.gz","rt",encoding="utf8") as f:
        share_states=[json.loads(line) for line in f]
    share_urls={unquote(r["url"]) for r in share_states}
    while True:
        step("browser",out,"pages")
        known={unquote(r["url"]) for r in tsv(out/"urls.tsv")}
        discovered=set()
        for line in (out/"render.jsonl").read_text(encoding="utf8").splitlines():
            discovered.update(unquote(urldefrag(u)[0]) for u in json.loads(line).get("links",[]) if html_url(u))
        discovered.update(unquote(urldefrag(u)[0]) for r in share_states for u in r.get("links",[]) if html_url(u))
        discovered-=share_urls
        if discovered<=known:
            break
        extra=out/"rendered-urls.txt"
        prior=set(extra.read_text(encoding="utf8").splitlines()) if extra.exists() else set()
        extra.write_text("\n".join(sorted(prior|discovered)),encoding="utf8")
        crawl(out,args.cache,extra)
    for script in ("assets","extract"):
        step(script,out,args.cache)
    for script in ("images","states","matrix","quantities","faq"):
        step(script,out)
    step("browser",out,"diagnosis")
    step("outlets",out,args.cache)
    for script in ("retries","result_taps","retail","offers"):
        step(script,out)
    if args.previous:
        previous=json.loads((args.previous/"run.json").read_text(encoding="utf8"))
        step("impact",previous["base"],remote,out/"impact.tsv")
        step("reuse",out,"--previous",args.previous)
    step("ledger",out)
    step("census",out)
    step("verify",out)


if __name__=="__main__":
    main()
