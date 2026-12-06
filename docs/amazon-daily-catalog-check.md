# Amazon JP 掲載商品の日次照合

- GitHub Actions は日本時間 08:17 目安。スケジュールの実行遅延はあり得る。日本版の現行ソースから既存のASIN構造監査と同じ規則で抽出し、同じASINは1回だけ照会する。掲載名が採れる場合は同じASINに付いた複数の名称を別々に比較する。
- Amazon Creators APIに10件ずつ照会し、商品名、容量・個数・型番などの根拠、公式画像URLの返却、返却された販売オファーの在庫区分、購入先と紹介タグを点検する。厳密に確定できないものは要確認。本文の飼育効果、全出品者の在庫、購入者ごとの配達、画像のサイト表示を保証しない。
- レポートは GitHub Actions の `CATALOG_DAILY` 集計と `CATALOG_REVIEW` 行。自サイト掲載のASINと判定理由のみ。Amazonの返却タイトル・画像・URL・価格・生の返却値はGit、ログ、成果物に保存しない。
- `REVIEW` は要確認。商品が返らない場合は廃番、画像が返らない場合は公式写真なし、オファーが返らない場合は在庫切れ、と断定しない。選択規格とメタデータの不一致も区別する。`INCOMPLETE` は未完了としてジョブを失敗させる。認証失敗やレート制限で止まった場合はその後の対象を確認済みにしない。
- Amazon検索リンクは特定の商品への直リンクではない。ソースに記載された検索リンクは別途集計し、型番を確定するまでは照合済みに数えない。動的な検索候補の抽出やスマホ実機でのボタン検査は別工程。
- 自動でサイトを更新しない。公開ページ、価格、購入先、紹介タグ、商品画像、月・金の構造監査、火・金の全体点検はそのまま。今回Cloudflareは使わない。既存のGitHub ActionsのAmazon認証を利用し、認証情報を出力したり設定を上書きしたりしない。
- オフライン検査: `node scripts/audit-amazon-daily.mjs --test`。運用開始の根拠は、デフォルトブランチでの設定と実APIの結果。初回の実行と、自動時刻で実行された記録は区別する。

Amazon公式: [GetItems](https://affiliate.amazon.co.jp/creatorsapi/docs/en-us/api-reference/operations/get-items)、[OffersV2](https://affiliate.amazon.co.jp/creatorsapi/docs/en-us/api-reference/resources/offersV2)。
