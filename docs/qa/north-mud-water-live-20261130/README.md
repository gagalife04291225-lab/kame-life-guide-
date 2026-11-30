# ChatGPT引き継ぎ用報告　ドロガメの水温と受診案内

RESULT **PARTIAL** ／ BASE `a7a3fb524980873430f38b49fd1b2530e419f2fa` ／ 公開変更 **あり**
公開後のmain `c5e146fe80075ee285294e8f290559bf4be837b6`。PR #273のマージ後にGitHub Pagesとmainの検査が成功し、変更した13ファイルは通常URLでHTTP 200、公開コミットとバイト一致。[PR #273](https://github.com/gagalife04291225-lab/kame-life-guide-/pull/273)・[公開ファイルと実測時刻](public-files.json)・[GitHubの実行結果](workflows.json)・[raw照合](raw.json)

ミシシッピドロガメの記事には、脱走後に動かない個体を25℃の湯に浸けて様子を見るよう書かれていた。表示FAQ・検索回答を訂正し、反応が乏しいときは水に入れず、すぐに爬虫類を診る動物病院へ連絡するよう案内した。[公開FAQ](https://kamelifeguide.com/species/mississippi-mud-turtle.html)・[淡水ガメの救護手順](https://wilvos.org.au/freshwater-turtles-how-to-rescue-and-assess-for-injury/)

北米群5掲載種・亜種は活動期20〜25℃。ホオアカ・シロクチなどの熱帯群は23〜28℃が飼育資料の目安。表・FAQ・比較先・診断の前提をそろえた。特定の温度で食欲や活動が落ちる、あるいは健康だと判断できるとする記述を撤回した。[BfNの該当表（印刷304ページ）](https://bfn.bsz-bw.de/files/1987/Schrift740.pdf#page=306)・[修正前の問題と対応一覧](https://github.com/gagalife04291225-lab/kame-life-guide-/blob/c5e146fe80075ee285294e8f290559bf4be837b6/docs/qa/north-mud-water-20261130/repairs.tsv)

| 検査 | 対象 | PASS | FAIL | 未確認 | 対象外 |
|---|---:|---:|---:|---:|---:|
| A 公開共有URLと記事FAQの動作（画面幅別） | 492 | 492 | 0 | 0 | 0 |
| B 8記事の水温・FAQとミシシッピの脱走案内 | 17 | 17 | 0 | 0 | 0 |
| C 8記事の飼育根拠と3記事の種群比較 | 27 | 3 | 0 | 24 | 0 |
| C 共有結果の水温 | 222 | 30 | 0 | 150 | 42 |
| C 共有結果の成体の広さ | 222 | 12 | 0 | 210 | 0 |

スマホ幅はChromeの模擬。各幅238 URLで222の種別結果と16の入口を確認し、共有結果に用品カード・用品へのボタンは出なかった。各幅で8記事のFAQ計27問をタップし、公開の検索回答と全文一致。回答の組合せを最初から入力したルートは今回の件数に含めていない。[画面別の全492行](browser-ledger.tsv)・[記事で開いた質問と回答](articles.json)・[320px](shared-320.jsonl.gz)・[390px](shared-390.jsonl.gz)

共有結果の水温は新たに14行を確認し、未確認が164行から150行になった。成体の広さは前回の判定を引き継いだ。対象外42行は常設水域の案内がない陸棲種の結果。別の24行は、8掲載種×3条件（幼体専用の水温、家庭での越冬下限、発症の温度）。[共有結果444行](ledger.tsv)・[水温と広さの残り360行](remaining.tsv)・[8記事の台帳](https://github.com/gagalife04291225-lab/kame-life-guide-/blob/c5e146fe80075ee285294e8f290559bf4be837b6/docs/qa/north-mud-water-20261130/article-ledger.tsv)

元の持ち越し3,751行はA 30（PASS 0／FAIL 0／未確認10／対象外20）、B 439（0／0／434／5）、C 440（1／0／433／6）、D 2,842（29／0／2,795／18）。残るBは記事全体211、共有結果222、オリノコマタマタの水温下限1。Cはページ間全体211、共有結果222。追加された食欲不振時の受診日数の行は前回の公開確認でPASS。Dは画像・在庫・販売先で選ばれている商品・飼育段階への適合だけでも各244行ある。[持ち越し全件](../site-release-20261130/ledger.tsv)・[未確認の全内訳](../site-release-20261130/breakdown.tsv)

Python 203件を含む総合検査が通過。追加の3検査は修正後にすべて通過し、旧版では水温と救護の問題を検出。6月23日の実コミットを使う給水矛盾の回帰6件も今回再実行して通過した。[総合検査](https://github.com/gagalife04291225-lab/kame-life-guide-/blob/c5e146fe80075ee285294e8f290559bf4be837b6/docs/qa/north-mud-water-20261130/offline.txt)・[今回の回帰結果](https://github.com/gagalife04291225-lab/kame-life-guide-/blob/c5e146fe80075ee285294e8f290559bf4be837b6/docs/qa/north-mud-water-20261130/regression.json)・[給水の回帰結果](greek-regression.log)・[火・金の再検査手順](https://github.com/gagalife04291225-lab/kame-life-guide-/blob/c5e146fe80075ee285294e8f290559bf4be837b6/docs/qa/north-mud-water-20261130/README.md)

**次にやること**　同じ8記事のバスキング温度を、陸場の表面・周囲の気温・水温のどれを測った値か区別して照合する。
