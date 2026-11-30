# ドロガメの水温と脱走後の案内　2026年11月30日

RESULT **PARTIAL** ／ 開始時main `a7a3fb524980873430f38b49fd1b2530e419f2fa`。ここには修正前の公開記録と公開候補の検査を保存した。配信後の記録は[公開版の台帳](https://github.com/gagalife04291225-lab/kame-life-guide-/tree/audit/followup-coverage-20261130/docs/qa/north-mud-water-live-20261130)。

ミシシッピドロガメの脱走時のFAQで、動かない個体を25℃の湯に浸けて様子を見るよう案内していた。読者が開くFAQと検索用の回答を両方訂正した。脱走後に動かない、反応が乏しい、呼吸が苦しそうなときは、すぐに爬虫類を診る動物病院に連絡し、見つけたときの状態を伝える。[淡水ガメの救護・けがの評価（WILVOS）](https://wilvos.org.au/freshwater-turtles-how-to-rescue-and-assess-for-injury/)・[水棲ガメの病気（VCA）](https://vcahospitals.com/know-your-pet/turtles-aquatic-diseases)

対象はBfN資料の北米群4種に対応する5掲載ページ、および北米群と比較する熱帯群3ページ。通常URLで取得した記事・診断・共有データ等13ファイルは開始時mainとバイト一致。同時点の既存PRは7件。[公開元との照合](public-before.json)・[既存PR](open-pr-before.json)・[確定した訂正一覧](repairs.tsv)

## 調べた条件

北米群の飼育水温は20〜25℃、熱帯群は23〜28℃。出典は同じ表の別欄に繁殖時の休眠を載せている。亜種名も照合し、ミシシッピとトウブを別々に記録した。幼体の欄に載っているのは浅い水位と足場。家庭での越冬下限、幼体専用の水温、発症の境目は8ページについて各1行ずつ保留した。[BfN・飼育水温と繁殖条件（印刷304ページ）](https://bfn.bsz-bw.de/files/1987/Schrift740.pdf#page=306)・[亜種名（印刷293ページ）](https://bfn.bsz-bw.de/files/1987/Schrift740.pdf#page=295)

野外研究は生息地と測定対象を確認した。キイロドロガメの越冬観察は土中の温度と体温、トウブの亜成体の観察は陸上の越冬場所、ミスジの南フロリダの記録は移動と季節について扱っている。これらを家庭の水槽の最低温度に換算する根拠は得られなかった。[キイロの越冬調査](https://sicb.org/abstracts/thermal-ecology-of-yellow-mud-turtles-kinosternon-flavescens-during-hibernation/)・[トウブの野外調査](https://www.jstor.org/stable/4498621)・[ミスジの移動調査](https://chelonian.org/wp-content/uploads/file/CCB_Vol_4_Nos1-4%282001-2005%29/Meshaka_and_Blind_2001.pdf)

| 検査 | 対象 | PASS | FAIL | 未確認 | 対象外 |
|---|---:|---:|---:|---:|---:|
| 記事内の水温、表示FAQと検索回答、脱走時の案内 | 17 | 17 | 0 | 0 | 0 |
| 種群の比較、幼体・越冬・発症の根拠 | 27 | 3 | 0 | 24 | 0 |
| 共有結果の水温 | 222 | 30 | 0 | 150 | 42 |
| 共有結果の成体の広さ | 222 | 12 | 0 | 210 | 0 |

[記事・資料の44行](article-ledger.tsv)・[共有結果444行](ledger.tsv)・[共有結果の未確認360行](remaining.tsv)・[検査別集計](counts.tsv)

共有結果は前回の222結果を一件ずつ引き継いだ。今回確認した水温は8掲載種×2経路の16行。うちハーレラの2行は前回確認済み、新たに判定できたのは14行。水槽の広さは前回の判定を使用。共有URLで復元される画面は回答を順に入力する検査とは別に記録した。陸棲21種×2経路は常設水槽の水温の案内がないため対象外。[前回の公開証拠](https://github.com/gagalife04291225-lab/kame-life-guide-/tree/faeea9700ceb1306d440078564deb1a416fc0df6/docs/qa/shared-husbandry-live-20261130)・[今回の候補画面238件](local-390.jsonl.gz)

## 火・金の再検査

1. mainと公開ファイルを実測する。記事は水温カード・本文・注記・比較・折りたたみ・JSON-LDを読む。学名、季節、成長段階、水温と陸場の温度を記録し、数値を変えるときは一次資料の該当欄を開く。
2. 共有種データ・表示コード・FAQテンプレートが変わったら影響する全経路で確認する。前回と同じ238 URLは `docs/qa/shared-husbandry-20261130/collect.py` に経路一覧と出力先を渡して取得する。画面幅は320pxと390px。追加・削除された種や経路があれば、先に一覧を数え直す。
3. `python -m unittest discover -s tools -p test_north_mud_water.py` で記事・現旧の診断データ・FAQを検査する。公開後は `check_public_articles.py 出力.json` で実際にFAQを開く。水温の判定を引き継ぐには、出典、対象種、掲載条件、判定対象の表示が同じことを確かめる。価格・在庫は別途販売先で確認する。
4. `python docs/qa/north-mud-water-20261130/recheck.py 前回公開台帳のディレクトリ 出力先 320pxの記録.gz 390pxの記録.gz` をリポジトリのルートで実行する。各URLの表示先・種・全基本スペックを旧記録と突き合わせ、指定した改訂以外に差があれば停止する。掲載内容・出典が変わった場合は該当行を再判定する。[旧版での再現と修正後の結果](regression.json)・[総合検査の結果](offline.txt)・[再発検査](../../../tools/test_north_mud_water.py)

全テーマを扱う元の持ち越し台帳では未確認3,672行（A 10、B 434、C 433、D 2,795）。個別の水温項目を確認しても、ページ全体の行は精読が済むまで保留する。[元の持ち越し台帳](https://github.com/gagalife04291225-lab/kame-life-guide-/tree/faeea9700ceb1306d440078564deb1a416fc0df6/docs/qa/site-release-20261130)
