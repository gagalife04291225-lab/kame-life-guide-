"""Select repeat-audit scope including consumers of shared and cross-page guidance."""
import argparse
import subprocess
from pathlib import Path
from inventory import write_table


def affected(old,new):
    def git(*args):
        return subprocess.check_output(["git",*args],encoding="utf8").splitlines()
    old_pages=set(git("ls-tree","-r","--name-only",old))
    new_pages=set(git("ls-tree","-r","--name-only",new))
    pages=sorted(p for p in new_pages|old_pages if p.endswith(".html"))
    changes=git("diff","--no-renames","--name-only",old,new)
    shared=[p for p in changes if p.startswith(("js/","data/","shindan/","css/","assets/","images/")) or
            "template" in p.lower() or "faq" in p.lower() or p in ("_redirects","sitemap.xml","CNAME")]
    content=[p for p in changes if p.endswith(".html")]
    rows=[]
    for p in pages:
        reasons=[]
        if p not in new_pages:
            reasons.append("削除・公開の実遷移を確認")
        if p in changes:
            reasons.append("直接変更")
        if shared:
            reasons.append("共有依存（動的依存を含む保守的な全ページ再検査）")
        if content:
            reasons.append("ページ間の同条件主張と旧リンクの参照元を再照合")
        rows.append(dict(file=p,action="再検査" if reasons else "証拠再利用候補",
                         reason=" / ".join(reasons) or "公開ハッシュ・外部一次資料・レビュー範囲・有効期限も照合する"))
    return rows


if __name__=="__main__":
    ap=argparse.ArgumentParser()
    ap.add_argument("old")
    ap.add_argument("new")
    ap.add_argument("output",type=Path)
    args=ap.parse_args()
    write_table(args.output,["file","action","reason"],affected(args.old,args.new))
