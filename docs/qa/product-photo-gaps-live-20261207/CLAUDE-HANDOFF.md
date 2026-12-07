# Claudeへの引き継ぎ｜KAME LIFE GUIDEの商品写真

**2026年12月7日　RESULT：PARTIAL ／ 写真追加前のBASE：`2d983baa` ／ 公開変更あり：PR #283**

読者がスマホで「Amazonで見る」「楽天で見る」を押す前に、商品の形や大きさを判断できるようにしたい。前回は商品を案内する147ページ中146ページで写真を確認した。**残りは「写真が1枚もないページが1つ」と「商品ごとの写真がない掲載箇所が2,070」の両方。優先するのは後者。** 通販先が違えば同じ商品でも掲載箇所を分けて数えている。

## 最初に着手する商品

公開台帳の `supplement_mineral_block`（カトルボーン）286か所を開く。同じ共通カードが多くの種別ページで使われている。掲載名、AmazonのASIN、楽天で選ぶ商品について、メーカー、内容量・個数、ホルダーの有無を突き合わせる。写真の利用条件と商品が確かめられたら共通データを1回直し、影響した全ページを再検査する。確定できなければ、確認した商品と見送った理由を残して次に進む。[掲載名別の不足一覧](gaps-390.jsonl)

次はタートルバンクM（274か所）、Arcadia T5 HO 6% UVB（180か所）。前者はS/M共通の販売ページで写真のサイズを確定できず、後者は管の長さ・ワット数・灯具同梱の有無まで照合が必要。検索リンクに具体的な商品を例示する場合は「写真の例」と型番を併記する。1枚も写真がない `species/_template-monetized.html` は仮の商品名を含む公開テンプレート。URLを直接開けるため初回台帳にも含めた。

## 作業の起点

対象は `gagalife04291225-lab/kame-life-guide-`、公開先は `https://kamelifeguide.com`。開始時に `AGENTS.md`、`CLAUDE.md`、`docs/AI-HANDOFF.md`、`docs/agent-rules/` を読み、`git ls-remote origin refs/heads/main` とPagesのビルドSHAを測り直す。実装は最新mainから別worktreeへ。監査ブランチには公開実測の台帳を置いている。

| 区分 | 引き継ぎ書作成時に確認した状態 |
|---|---|
| main・GitHub Pages | `0b77156d0068b24bd54c7052732d0b22b4e2fb3a`、Pagesは `built` |
| 公開済みの写真追加 | PR #283。比較元 `2d983baae68a59463b830ab15871d444acf78c6e` |
| 公開版の検査結果 | ブランチ `audit/followup-coverage-20261130`、記録コミット `7e291694848ed143ef8dfd7d9d85d4477a49487c`。この文書と同じフォルダ |
| 旧PR #262 | OPEN・Draft、先端 `e3bd13921dc5a90bec4324302d18b420afb01fd4`。過去の照合根拠を読む用途。公開版の実装は #283 |

## 公開版の実測

320px・390pxの模擬ブラウザーで同じ件数になった。ページ数と掲載箇所数は**各幅**の値。診断と共有結果は**両幅合計**。実機は未検査。

| 判定項目 | 対象 | PASS | FAIL | 未確認 | 対象外 |
|---|---:|---:|---:|---:|---:|
| 入口URLの取得 | 207 | 207 | 0 | 0 | 0 |
| 写真が1枚以上見えるページ | 204 | 146 | 1 | 0 | 57 |
| 全掲載箇所に写真が見えるページ | 204 | 2 | 145 | 0 | 57 |
| 商品の掲載箇所 | 6,625 | 4,555 | 2,070 | 0 | 0 |
| 診断5ルート・準備可否・2幅 | 20 | 20 | 0 | 0 | 0 |
| 回答を引き継がない共有結果222 URL・2幅 | 444 | 444 | 0 | 0 | 0 |
| Amazon公式からの写真取得 | 200商品 | 0 | 0 | 200 | 0 |

57ページは初期画面に商品導線がない。表示済み4,555行の内訳は商品写真4,533、型番例21、運営者撮影の使用例1。通常診断は購入条件を満たす10ケースすべてで「用品を見る」の最初のタップで写真が画面に入った。条件不足10ケースと共有結果222 URLでは販売導線が出なかった。[公開実測と根拠ファイル](README.md)・[公開カードの例](https://kamelifeguide.com/cage-best10.html#:~:text=MR600BKST-N)

## Amazonで分かっていること

対象アプリは `KameLifeGuide-ProductImages`。管理画面で日本向け認証情報v3.3は `ACTIVE`。公式 `GetItems` の最初の10 ASINで403、残り190は送信中止。同じ認証経路で1商品だけ照会し、`HTTP 403 / AccessDenied` を確認した。具体的な拒否理由は不明。Amazon窓口への問い合わせは未送信。送る場合は所有者に送信の承認を取る。問い合わせ文には「日本向けv3.3の認証情報はACTIVEで、トークン取得後のGetItemsが1商品でも403 AccessDeniedになる。このアプリの利用資格と必要な対応を確認したい」と書けば足りる。[実行記録](https://github.com/gagalife04291225-lab/kame-life-guide-/actions/runs/47803882790)

所有者が承認した実装は、楽天の日次処理成功後にGitHubで許可リスト5商品を照合し、署名付きの写真参照先をCloudflare Workerに送る方式。Amazonの秘密情報はGitHubに置き、Workerの参照先は取得後23時間59分で失効する。実際の署名は期限切れの空データで検証済み。実商品での取得・書込・公開画面への表示はアクセス回復後に確認する。認証情報、署名鍵、生のAmazon画像URLは台帳やログに記載しない。[署名の実行記録](https://github.com/gagalife04291225-lab/kame-life-guide-/actions/runs/47802401676)

## 実装と検査の場所

- 楽天の写真は `js/reviewed-product-photos.js`、型番例などは `js/category-photo-examples.js`、表示条件は `js/catalog-photos.js`。根拠は `docs/qa/product-photo-gaps-20261207/seller-review.jsonl`。仕入先の商品コード・写真・遷移先をセットで照合する。
- Amazonの取得は `scripts/refresh-approved-photos.mjs`、受信と期限管理は `workers/product-photo-feed/`、表示は `js/amazon-photo-fallback.js`。日次ジョブは `.github/workflows/rakuten-sync.yml`。火・金監査と日次処理の実行時刻は維持する。
- 既に公開済みの修正には、6030ケージ、LG水入れのASIN訂正、GEXマリーナ水槽を「フィルター別売」と明記した変更がある。[公開済みPR](https://github.com/gagalife04291225-lab/kame-life-guide-/pull/283)

PowerShellでの再検査例。実装用worktreeのルートで実行する。Python 3.12、Playwright、Chrome、Nodeが必要。出力先は今回の作業用フォルダを使い、前回の台帳を残す。

```powershell
$scan = 'docs/qa/product-photos-20261207/scan.py'
$sum = 'docs/qa/product-photo-gaps-20261207/summarize.py'
$out = Join-Path ([System.IO.Path]::GetTempPath()) ('klg-photos-' + (Get-Date -Format yyyyMMdd-HHmmss))
New-Item -ItemType Directory -Path $out | Out-Null
node tools/test-reviewed-product-photos.mjs
node tools/test-product-photo-feed.mjs
py -3.12 scripts/run-offline-checks.py
foreach ($width in 320,390) {
  py -3.12 $scan "$out/candidate-$width.jsonl.gz" --width $width --local
  py -3.12 $sum "$out/candidate-$width.jsonl.gz" "$out/candidate"
  py -3.12 $scan "$out/published-$width.jsonl.gz" --width $width
  py -3.12 $sum "$out/published-$width.jsonl.gz" "$out/published"
}
py -3.12 docs/qa/product-photos-20261207/diagnosis.py "$out/candidate-diagnosis.json" --local
py -3.12 docs/qa/product-photos-20261207/diagnosis.py "$out/published-diagnosis.json"
```

共有結果はこの文書と同じ場所の [check-shared.py](check-shared.py) を使う。実装用worktreeから `py -3.12 <check-shared.pyの実パス> $scan "$out/shared-ledger.jsonl"` を実行する。公開版を測るタイミングとSHAを記録し、公開後は実際の配信版で再測定する。購入・本番GA4への試験送信は行わない。各検査の対象数と4区分の合計を照合し、新しい台帳を監査ブランチに保存する。未確認が残れば報告はPARTIAL。

## 全サイト監査との関係

今回再測定したのは商品写真と関連する販売導線。以前の引き継ぎでの未確認はAが30行、Bが439行、Cが439行＋食欲不振時の受診日数1行、Dが2,842行。写真の表示だけで、飼育情報の正しさ、販売先の選択商品、JAN、在庫まで合格にすることはできない。全監査に戻る場合は元の行と後続の修正を突き合わせてから残数を更新する。[以前の検査台帳](../site-review-followup-20261130/README.md)
