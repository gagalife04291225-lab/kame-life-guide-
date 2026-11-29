# KAME LIFE GUIDE 火・金監査の実行手順

この手順は監査台帳を作成する。公開、購入、計測送信、スケジュール更新は行わない。初回の台帳・観察値・判定は `docs/qa/site-review-20261130/` にある。

## 開始と棚卸し

1. AGENTS.md、docs/AI-HANDOFF.md の CURRENT_BASE／UNRESOLVED／NEXT と docs/agent-rules/ を読む。`git ls-remote origin refs/heads/main` で開始SHAを実測し、fetch後の同一SHAから新しい監査ブランチ・worktreeを作る。作業中PRは番号とhead SHAを別ファイルに保存する。
2. Python 3.12、Node、Git、GitHub CLI、Chromeを用意し、このディレクトリの requirements.txt を作業環境に入れる。リポジトリのルートから下記を実行する。監査コードが未マージなら tools/site_review の**実体のパス**を指定し、読取元のカレントディレクトリは最新mainの隔離worktreeにする。OUTは新しいディレクトリ、CACHEはリポジトリ外の作業用保管先。
3. 下記の一行を既存の火・金作業から呼べる。初回は `--previous` を省く。途中停止したら、既存OUTとCACHEを使い run.py 内の最初の未完了工程から再開する。エラーや欠測は未確認のまま残す。

```text
python tools/site_review/run.py OUT CACHE --previous PREVIOUS_OUT
```

最初に公開・mainのサイトマップ、Git追跡HTML、公開a/area/iframeを再帰集計する。ページを描画して増えたURLも収束まで追う。クエリによる絞り込みは別状態。HTTP遷移、ブラウザのmeta refresh遷移、同一canonicalかつ同じ公開バイト列の別名を区別し、元URLを urls.tsv に残す。404、テンプレート、noindexも登録する。公開失敗とmainローカルの内容は別証拠。サイトマップ取得失敗時は sitemaps.tsv の失敗を報告する。

## 検査と意味の判定

| 検査 | 実施・証拠 | 判定するときに読むもの |
|---|---|---|
| A 動作 | links.tsv / link-results.tsv、画像HTTPとデコード、公開フォームの入力・応答、detailsのDOM展開。タッチ模擬はChromeの320×844・390×844 | 回答操作（diagnosis-*.jsonl）、種を与えた結果操作（result-taps.jsonl）、通信失敗を模擬した再試行（retries.json）を別々に数える。用品リンクの最初のタップ後に商品名が画面に入るか、追加操作を要するかを確認。非表示は停止・予算・飼育場所・参考専用・共有復元の各条件で調べる。 |
| B 記事内 | passages.tsv.gz は公開HTMLから本文、表、注意、FAQ、構造化データ、商品文面を行番号と一緒に抽出。描画カードは render.jsonl と card-occurrences.tsv | URLとテーマで集め、質問・回答・例外・話者・種・段階・測定位置・単位を読む。candidates.tsv と quantity-candidates.tsv は候補。空でも本文の正しさを認定しない。 |
| C ページ間 | comparison-index.tsv.gz で同種・テーマの箇所、診断結果、種を特定しない一般論を探す。数字は quantities.tsv.gz で原文へ戻る | 種別ページ、ガイド、準備、Kids、診断、比較を突合。給水、水深、換水、餌、環境、寸法、成長、多頭、健康、法令を扱う。照合できる一次資料の節・表・適用範囲を記載する。一次資料不足や派生入力しかないものは未確認。 |
| D 商品 | product-data.json、seller-links.tsv、seller-occurrences.tsv.gz、card-occurrences.tsv、retail.tsv と offers.jsonl | 表示名を識別の手掛かりにして、型番、JAN、内容量／セット数、寸法、画像、選択中の販売SKU、種・体格への適合、観測時点の在庫を別々に評価。検索結果やタイトル一致は選択SKU・在庫の証拠にしない。単なる外寸を内寸や水深に読み替えない。 |

商品名集計は同一SKUの認定ではない。カード内の関連消耗品リンクは seller-occurrences のラベルを確かめる。HTTP画像・DOMのnaturalWidth・商品写真の有無・製品の同一性は別項目。通信制限を検知した販売ホストは後続の取得を止めて記録する。実機、購入、外部サービスへのフォーム送信は模擬結果に含まれない。

## 再発テストと人による確認

```text
python tools/site_review/test_regression.py
python tools/site_review/ledger.py OUT
python tools/site_review/verify.py OUT
```

回帰は実コミット4cf34949の本文対FAQ、構造化データを持つ保存版で表示だけを修正した場合、両方の修正、言い換え、対象や成長段階・輸送条件の違いを検査する。ページパス・固定の一文を検出ルールに使わない。候補の存在と意味の確定は別。新しい見落としでは、本文・FAQ・構造化データのどこが古いままでも止まる失敗例と、正当な例外を残す。

判断を field-review.tsv に台帳と同じ7列で記入する。URL、検査、項目、限定した条件、判定、資料の箇所、対応を記載する。全件精読したら、該当URL全体の未確認行も、範囲・根拠・残件を確認して更新する。個別行のPASSをページ全体へ繰り上げない。サイトや商品を直す作業は別に管理する。

## 再検査と引き継ぎ

- impact.py は2つの実測SHA間の変更と削除を数える。共有CSS・テンプレート・FAQ・商品データ・画像・診断の変更は、動的な利用先も含め全ページを再検査する。HTML本文の変更でも関連する他ページの条件と内部リンクを調べる。影響範囲が確定できない場合も範囲を狭めない。
- reuse.py は、以前に確認した**限定された主張**の本文・関連ページと一次資料の取得結果を指紋に記録する。完全一致が取れた限定行だけを再利用し、変更、取得失敗、商品選択、在庫は再評価する。外部のHTML全体が変わったときは以前の該当節を読み直す。前回資料の日時を保持する。今回新しい人手判定を追加したら `python tools/site_review/reuse.py OUT` で指紋を更新する。
- 台帳 ledger.tsv から counts.tsv、全FAILの fixes.tsv、未確認内訳 reconciliation.json を再生成する。各検査の対象数がPASS＋FAIL＋未確認＋理由付き対象外と一致し、収集URLが全て台帳にあることを verify.py で照合する。操作不能、未着手、時間切れ、資料取得不能は未確認。1行でもあればPARTIAL。fixes.tsv の掲載行を原因別にまとめ、重大な飼育案内は先に共有する。
- 実機と模擬、公開版とmainと未マージPRを区別し、BASE・公開変更、各区分件数、根拠、再開位置、次の1工程を docs/AI-HANDOFF.md と報告に記す。
