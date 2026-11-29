"""Build a reconciled ledger from measured observations and dated human review."""
import csv
import gzip
import json
import re
import sys
from collections import Counter, defaultdict
from pathlib import Path
from urllib.parse import urldefrag, unquote, urlsplit
from inventory import ORIGIN, html_url, internal, source_file, write_table
from retail import detail

PASS,FAIL,OPEN,NA="PASS","FAIL","未確認","対象外"
FIELDS=["URL","検査","検査項目","確認した箇所と条件","結果","根拠URLまたはファイルと行","対応"]


def run(out):
    def table(name):
        return list(csv.DictReader((out/name).open(encoding="utf-8-sig"),delimiter="\t"))
    def records(name):
        return [json.loads(l) for l in (out/name).read_text(encoding="utf8").splitlines()]
    ledger=[]
    def add(url,a,item,scope,status,evidence,action):
        assert status in (PASS,FAIL,OPEN,NA) and scope and evidence and action
        ledger.append(dict(zip(FIELDS,[url,a,item,scope,status,evidence,action])))
    urls=table("urls.tsv")
    by_url={unquote(r["url"]):r for r in urls}
    redirects={r["url"]:r["final"] for r in table("client-navigation.tsv") if r["final"] in by_url and r["url"]!=r["final"]}
    groups=defaultdict(list)
    for r in urls:
        u=unquote(r["url"])
        r["group"]=redirects.get(u,u if urlsplit(u).query else unquote(r["group"]))
        groups[r["group"]].append(r)
    write_table(out/"urls.tsv",urls[0],urls)
    rendered={unquote(r["key"]):r for r in records("render.jsonl")}
    images={unquote(r["url"]):r for r in records("image-display.jsonl")}
    assets={unquote(r["url"]):r for r in table("assets.tsv")}
    links=defaultdict(set)
    for r in table("links.tsv"):
        links[by_url[unquote(r["from"])]["group"]].add(unquote(r["to"]))
    checks=[]
    product_names=defaultdict(set)
    product_rows=[]
    def product(url,name,context,targets,imgs):
        if name:
            product_names[name].add(url)
            product_rows.append(dict(url=url,name=name,context=context,links=" | ".join(dict.fromkeys(targets)),images=" | ".join(dict.fromkeys(imgs))))
    for url,members in sorted(groups.items()):
        member=by_url.get(url,members[0])
        page=rendered.get(url,{})
        ok=member["status"]=="200"
        proof=member["url"]+" | urls.tsv SHA256="+member["sha256"]
        add(url,"A","公開ページの到達・見出し",f"HTTP {member['status']}、390px見出し {page.get('heading','未取得')}",PASS if ok and page.get("heading") else OPEN,proof,"確認済み" if ok and page.get("heading") else "取得・表示を再確認")
        details=page.get("details",[])
        add(url,"A","折りたたみ展開（DOM）",f"details {len(details)}件。全open属性を確認" if page.get("ids") else "描画証拠なし",
            (PASS if all(d[1] for d in details) else OPEN) if details else NA if page.get("ids") else OPEN,
            url+" | render.jsonl","summaryのタップ・可読性は別" if details else "該当detailsなし" if page.get("ids") else "描画を再確認")
        tested=set(links[url])
        tested.update(unquote(x) for x in page.get("links",[]) if internal(x))
        statuses=[]
        for l in sorted(tested):
            dest,fragment=urldefrag(l)
            target=by_url.get(dest,assets.get(dest,{}))
            code=target.get("status","未取得")
            state=PASS if code=="200" else FAIL if code in ("404","410") else OPEN
            reason="HTTP "+code
            if fragment and state==PASS:
                dom=rendered.get(target.get("group",dest),{})
                if not dom or fragment not in dom.get("ids",[]):
                    state=OPEN
                    reason+=" / 表示DOMにID未同定（遅延生成・特殊フラグメントを要操作）"
                else:
                    reason+=" / 表示DOMにIDあり"
            statuses.append(state)
            checks.append(dict(source=url,target=l,result=state,evidence=reason))
        state=FAIL if FAIL in statuses else OPEN if OPEN in statuses or not page.get("ids") else PASS if tested else NA
        add(url,"A","内部リンク・アンカー",f"{len(tested)}遷移先（公開静的＋描画DOM）。内訳 {dict(Counter(statuses))}",state,"link-results.tsv | "+url,
            "404・410のリンクを訂正" if state==FAIL else "未同定ターゲットを操作" if state==OPEN else "リンクなし" if state==NA else "取得・IDの存在を確認")
        im=images.get(url,{})
        ls=[i for i in im.get("images",[]) if i[0]]
        bad=[i[0] for i in ls if not i[1]]
        add(url,"A","画像取得・デコード",f"DOM srcあり {len(ls)}、読み込み未確認 {len(bad)}。画像なしは別分類。",OPEN if not im.get("final") or bad else PASS if ls else NA,
            "image-display.jsonl / assets.tsv | "+url,"画像URLと条件を再確認" if bad or not im.get("final") else "該当画像なし" if not ls else "naturalWidth確認。商品同一性はD")
        forms=page.get("forms",[])
        verified=False
        if forms and urlsplit(url).path.startswith("/annainin"):
            form=json.loads((out/"form.json").read_text(encoding="utf8"))
            verified="30〜150cm" in form["after"] and form["before"]!=form["after"]
        add(url,"A","フォームの到達・応答",f"DOMフォーム {len(forms)}件。"+("水槽サイズの質問を入力して回答と案内リンクを観察" if verified else "公開DOMを照合"),
            PASS if verified else OPEN if forms or not page.get("ids") else NA,"render.jsonl / form.json | "+url,
            "確認済み" if verified else "フォームなし" if not forms and page.get("ids") else "操作を再確認")
        for card in page.get("cards",[]):
            product(url,card.get("name"),"390px ページDOM",card["links"],card["images"])
        for a,item in (("B","記事全体・全テーマの意味照合"),("C","全ページ間の同条件比較"),("D","未列挙の用品表・リンクを含む全掲載箇所")):
            path=urlsplit(url).path
            utility=path in ("/404.html","/tiktok-connect.html") and bool(page.get("ids"))
            add(url,a,item,"記事・表・FAQ・検索説明・動的表示を含む残りの照合" if not utility else "エラー案内または本人確認用ページ。飼育案内・商品掲載なし",
                NA if utility else OPEN,"passages.tsv.gz / render.jsonl | "+url,
                "対象なし" if utility else "レビュー済み個別行以外を精読" if ok else "公開本文取得後に照合")
    write_table(out/"link-results.tsv",["source","target","result","evidence"],checks)
    sh=ORIGIN+"/shindan/"
    shared=[]
    with gzip.open(out/"shared-results.jsonl.gz","rt",encoding="utf8") as f:
        for i,line in enumerate(f,1):
            r=json.loads(line)
            u=r["url"]
            ev=f"shared-results.jsonl.gz:{i}"
            excluded=r.get("availability") in ("archive","redirect","exclude") or r.get("legal")=="unknown_hold"
            suppressed=excluded and r.get("screen")=="screen-start"
            ok=r.get("status")==200 and (suppressed or r.get("shown")==r["name"])
            sale=any(detail(link) or re.search(r"amazon\.co\.jp|rakuten\.co\.jp|amzn\.",link) for link in r.get("links",[]))
            blocked=ok and not (r["jump"] or r["cards"] or sale)
            scope=f"390px・結果保存URLを直接開く・{r['route']}・{r['name']}"+("・除外条件で入口へ復帰" if suppressed else "")
            add(u,"A","共有URLの種復元・購入抑止",scope,PASS if blocked else FAIL if ok else OPEN,ev,"共有画面の復元結果を記録")
            add(u,"B","共有結果の全案内の意味",scope,NA if suppressed else OPEN,ev,"種結果を表示しない" if suppressed else "表示本文の未レビュー部分を精読")
            add(u,"C","共有結果・種別記事との同条件照合",scope,NA if suppressed else OPEN,ev,"種結果を表示しない" if suppressed else "記事・準備・比較資料と照合")
            add(u,"D","共有画面の販売カード",scope+"・販売カード・表示販売リンクなし" if blocked else scope,NA if blocked else OPEN,ev,
                "準備状況不明の共有結果では販売案内を出さない" if blocked else "表示箇所を再確認")
            shared.append(dict(url=u,route=r["route"],species=r["name"],source="公開JSのsaveResultToUrl",status=r["status"],
                               final=r.get("final",""),screen=r.get("screen","未確認"),evidence=ev))
    write_table(out/"shared-urls.tsv",["url","route","species","source","status","final","screen","evidence"],shared)
    for width in (320,390):
        observations=records(f"diagnosis-{width}.jsonl")
        for r in observations:
            context=f"{width}×844 Chromeタッチ模擬 {r['key']}、"
            ev=f"diagnosis-{width}.jsonl key={r['key']}"
            if "error" in r:
                add(sh,"A","診断操作",context+r["error"],OPEN,ev,"再操作")
                continue
            context+=r["screen"]+" "+r["species"]+" "+r["verdict"]
            if r["jump"]:
                state=PASS if r["first_visible"] else FAIL
                msg=f" 最初のタップ後 商品名Y={r['first_name_y']}px、追加タップ={r['extra_taps']}、スクロール={r['scroll_needed']}"
            else:
                guarded=r["blocked"] or r["screen"]=="screen-gate-stop"
                state=(PASS if r["cards"]==0 and r["commerceLinks"]==0 else FAIL) if guarded else OPEN
                msg=f" 案内なし・カード{r['cards']}件・表示販売リンク{r['commerceLinks']}件"
            add(sh,"A","診断操作・用品の初回タップ／購入抑止",context+msg,state,ev,
                "初回タップの着地点を修正" if state==FAIL else "条件分岐の証跡を保持")
        for route in sorted({r["route"] for r in observations if "route" in r}):
            rs=[r for r in observations if r.get("route")==route]
            unique={tuple(r["choices"]) for r in rs}
            count=rs[0]["total_combinations"]
            add(sh,"A","未操作の回答組合せ",f"{width}px {route}: {count}通り中 {len(unique)}経路を操作。残り{count-len(unique)}通り",
                OPEN,f"diagnosis-{width}.jsonl / shindan/routes.js","未操作の組合せを別枠で継続")
    with gzip.open(out/"species-states.jsonl.gz","rt",encoding="utf8") as f:
        for i,line in enumerate(f,1):
            r=json.loads(line)
            ev=f"species-states.jsonl.gz:{i}"
            context=r["route"]+" / "+r["name"]+" / 390px・結果関数への入力・回答操作外"
            if r["reference"]:
                state=PASS if not r["cards"] and not r["jump"] else FAIL
                add(sh,"A","参考専用・販売不可の結果",context,state,ev,"参考専用の購入抑止を保持")
            for name,attrs,targets,imgs in r["cards"]:
                product(sh,name,context+" / "+str(attrs.get("skTier","")),targets,imgs)
    write_table(out/"card-occurrences.tsv",["url","name","context","links","images"],product_rows)
    for i,r in enumerate(records("result-taps.jsonl"),1):
        ev=f"result-taps.jsonl:{i}"
        scope=f"{r['width']}px {r['route']}/{r['name']}。回答経路外・種を結果へ直接入力。"
        if r.get("error"):
            state,reason=OPEN,r["error"]
        elif r["ref"]:
            state=PASS if not (r["jump"] or r["cards"] or r["sales"]) else FAIL
            reason="参考／販売不可、表示販売リンク="+str(r["sales"])
        elif r["jump"] and r.get("y") is not None:
            state=PASS if r["first_visible"] else FAIL
            reason=f"初回着地後商品名Y={r['y']}、追加タップ={r['extra_taps']}、スクロール後確認={r.get('scroll_revealed','不要')}"
        else:
            state,reason=OPEN,"表示条件又は追加タップの要否を要確認"
        add(sh,"A","種別結果・直接入力からの実タップ",scope+reason,state,ev,
            "着地点を修正" if state==FAIL and not r.get("ref") else "種別結果を照合")
    for i,r in enumerate(json.loads((out/"retries.json").read_text(encoding="utf8")),1):
        add(sh,"A","共有復元・失敗・再試行",f"{r['width']}px {r['case']}。通信失敗はブラウザ側で模擬。"+r.get("error",""),
            r["result"],f"retries.json 観察{i}","失敗時の表示・復帰時の状態を保持")
    retail={r["url"]:r for r in table("retail.tsv")}
    data=json.loads((out/"product-data.json").read_text(encoding="utf8"))
    for p in data["products"]:
        product_names[p["name"]].add(ORIGIN+"/data/products.js")
    by_name=defaultdict(list)
    for r in product_rows:
        by_name[r["name"]].append(r)
    for name,locations in sorted(product_names.items()):
        rs=by_name[name]
        master=[p for p in data["products"] if p["name"]==name]
        context=name+" / 掲載・データ元 "+str(len(locations))+" URL"
        loc=sorted(locations)[0]
        ev="card-occurrences.tsv 商品名="+name+" | product-data.json"
        for check in ("種・成長段階への適合","商品名","型番","JAN","容量・入り数","寸法","画像の同一性","販売先の同一選択肢","在庫"):
            add(loc,"D",check,context,OPEN,ev,"メーカー・当該種の条件を照合" if check=="種・成長段階への適合" else "当該バリエーションの証拠を確認")
        if rs:
            no=sum(not r["images"] or "placeholder" in r["images"] for r in rs)
            add(loc,"D","商品写真の有無",context+f" / 対象カード{len(rs)}件、画像なし又は代替画像{no}件",
                FAIL if no else PASS,ev,"写真未掲載の箇所を一覧で確認" if no else "画像あり。画像の同一性は別行")
        for shop in ("Amazon","楽天"):
            prefix="https://www.amazon.co.jp/" if shop=="Amazon" else "https://item.rakuten.co.jp/"
            targets={detail(u) for r in rs for u in r["links"].split(" | ")}
            targets.update(detail(p.get(f)) for p in master for f in ("affiliateUrl","rakutenUrl"))
            urls_shop=sorted(u for u in targets if u.startswith(prefix))
            fetched=[retail.get(u,{}) for u in urls_shop]
            complete=bool(fetched) and all(x.get("status")=="200" and x.get("restricted")=="False" for x in fetched)
            note=(" / ".join(f"{x.get('status','未取得')} {x.get('title','')[:70]}" for x in fetched) if fetched else "商品詳細URLなし・検索リンク／短縮URL／未設定を含む")
            add(loc,"D",shop+"詳細取得",context+" / "+note,PASS if complete else OPEN,ev+" | retail.tsv "+" ".join(urls_shop),
                "商品同一性は別行" if complete else "取得制限・未取得・検索導線を区別して再確認")
    faq_by_url=defaultdict(list)
    for r in table("faq-pairs.tsv"):
        faq_by_url[r["url"]].append(r)
    for url,answers in faq_by_url.items():
        statuses=Counter(a["status"] for a in answers)
        same=statuses["全文一致"]==len(answers)
        add(url,"B","表示FAQとJSON-LDの質問・回答の全文対応",f"質問ごとに空白を除いた回答全文を照合。{dict(statuses)}",
            PASS if same else OPEN,"faq-pairs.tsv | "+url,"二媒体の対応だけを確認" if same else "対応と文面差の意味を個別に照合")
    review_file=out/"review.json"
    if review_file.exists():
        manual=json.loads(review_file.read_text(encoding="utf8"))
        for file,a,item,scope,state,ev,action in manual["rows"]:
            add(ORIGIN+"/"+file,a,item,scope,state,ev,action)
    if (out/"field-review.tsv").exists():
        reviewed=table("field-review.tsv")
        keys={(r["URL"],r["検査"],r["検査項目"]) for r in reviewed}
        ledger=[r for r in ledger if (r["URL"],r["検査"],r["検査項目"]) not in keys]+reviewed
    if (out/"reused.tsv").exists():
        existing={(r["URL"],r["検査"],r["検査項目"]) for r in ledger}
        ledger.extend(r for r in table("reused.tsv") if (r["URL"],r["検査"],r["検査項目"]) not in existing)
    write_table(out/"ledger.tsv",FIELDS,ledger)
    counts={a:Counter(r["結果"] for r in ledger if r["検査"]==a) for a in "ABCD"}
    summary=[{"検査":a,"対象":sum(count.values()),**{k:count[k] for k in (PASS,FAIL,OPEN,NA)}} for a,count in counts.items()]
    assert sum(r["対象"] for r in summary)==len(ledger)
    write_table(out/"counts.tsv",summary[0],summary)
    write_table(out/"fixes.tsv",FIELDS,[r for r in ledger if r["結果"]==FAIL])
    print(summary)


if __name__=="__main__":
    run(Path(sys.argv[1]))
