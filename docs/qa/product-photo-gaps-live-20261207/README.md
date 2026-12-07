# ChatGPT引き継ぎ用報告　商品写真

RESULT **PARTIAL** ／ BASE `2d983baae68a59463b830ab15871d444acf78c6e` ／ 公開変更あり。PR #283を公開。Pagesのビルド済みコミットは `0b77156d0068b24bd54c7052732d0b22b4e2fb3a`。作業ブランチの先端は `6e0fac699cbd61d582b103c5cb9dfd852b85be3b`。

スマホ幅320pxと390pxで公開ページの取得・画像デコード・表示幅を検査した。両幅の件数は同じ。1商品に販売ボタンが2つあれば2行として数える。旧版の同じ6,625行では3,429行、今回は4,555行で写真が見える。うち21行は型番例、1行は運営者の実使用写真。個々の販売先で購入できる在庫数は今回の検査対象外。

| 検査 | 対象 | PASS | FAIL | 未確認 | 対象外 |
|---|---:|---:|---:|---:|---:|
| 入口URL（各幅） | 207 | 207 | 0 | 0 | 0 |
| 商品写真が1枚以上あるページ（各幅） | 204 | 146 | 1 | 0 | 57 |
| 全掲載位置に写真があるページ（各幅） | 204 | 2 | 145 | 0 | 57 |
| 商品の掲載位置（各幅） | 6,625 | 4,555 | 2,070 | 0 | 0 |
| 診断5ルートの準備可・不可（両幅合計） | 20 | 20 | 0 | 0 | 0 |
| 回答を引き継がない共有結果222 URL（両幅合計） | 444 | 444 | 0 | 0 | 0 |
| Amazon公式の写真参照先を確認したASIN | 200 | 0 | 0 | 200 | 0 |

57ページは初期画面に商品導線がない。共有結果は222件すべて実際に開き、保存済みの回答がない状態で購入導線が出ないことを確認。通常の診断では用品へ進める10ケースすべてで、最初のタップで実写が画面内に入った。条件不足の10ケースでは購入導線が出なかった。通常診断の全回答組合せや実機の試験件数には含めない。

## 写真のない場所

- 2,070行は実際の未表示。商品写真が1枚もない唯一の対象ページは、仮の商品名と販売ボタンが残る `species/_template-monetized.html`。検索結果やナビから外れていても、公開URLを直接取得できたので台帳に含めた。
- 商品IDによる集計ではカトルボーン286行、タートルバンクM 274行、Arcadia T5 HO 6% 180行など。タートルバンクは販売先がS/M共通で画像の選択仕様を確定できなかった。別の大きさ、まとめ売り、交換部品の写真は見送った。
- 追加で調べた楽天の検索語は197件と51件。後者を含めHTTP 400が計14件。検索結果があっても掲載品と突き合わせてから採用した。楽天の照合記録、Amazonの取得結果と署名試験は別ファイルに保管した。
- Amazonは最初の10 ASINへの公式商品照会が403。残り190 ASINへの送信を中止した。GitHub→Workerの実際の署名検証は成功。写真の取得に成功した本番更新は未確認。Amazonの管理画面では対象アプリの日本向け認証情報はバージョン3.3・ACTIVE。公式手順と一致する同じ認証経路でエラーの種類だけを1商品で確認したところ、GetItems は HTTP 403 / AccessDenied。対象外売上・タグ・資格等の個別理由は取得できなかった。[エラー分類の実行記録](https://github.com/gagalife04291225-lab/kame-life-guide-/actions/runs/47803882790)。次はAmazonアソシエイトの窓口に当該アプリのGetItems利用資格を照会する。
- マリーナ60cm水槽がフィルター付きに読めた案内を、水槽本体のみのメーカー仕様に修正。写真のある実際のカードはケージ比較の3番目。[公開カード](https://kamelifeguide.com/cage-best10.html#:~:text=MR600BKST-N) ・ [メーカー仕様](https://product.gex-fp.co.jp/fish/index.php?cid=319&id=2325&m=ProductListDetail)

## 保存先

[320px集計](summary-320.json) ・ [390px集計](summary-390.json) ・ [未表示の掲載名別一覧](gaps-390.jsonl) ・ [全行の台帳・390px](ledger-390.jsonl.gz) ・ [全行の台帳・320px](ledger-320.jsonl.gz) ・ [診断20操作](diagnosis-ledger.jsonl) ・ [共有結果444操作](shared-ledger.jsonl) ・ [楽天の全照会](rakuten-lookups.jsonl) ・ [公開SHA・検査ファイルのハッシュ](release.json)

[変更・再発検査・手順](https://github.com/gagalife04291225-lab/kame-life-guide-/tree/0b77156d0068b24bd54c7052732d0b22b4e2fb3a/docs/qa/product-photo-gaps-20261207) ・ [写真更新の8検査](https://github.com/gagalife04291225-lab/kame-life-guide-/blob/0b77156d0068b24bd54c7052732d0b22b4e2fb3a/tools/test-product-photo-feed.mjs) ・ [公開前CI](https://github.com/gagalife04291225-lab/kame-life-guide-/actions/runs/47802834475) ・ [Amazon照会](https://github.com/gagalife04291225-lab/kame-life-guide-/actions/runs/47799828098) ・ [実際の署名確認](https://github.com/gagalife04291225-lab/kame-life-guide-/actions/runs/47802401676)

火・金の次回は公開版の走査・集計に加え、`check-shared.py <公開版で使っているscan.pyのパス> shared-ledger.jsonl` で共有結果を検査する。日次処理と火・金監査の時刻変更はない。
