# Amazon公式画像が取れない（403）— 所有者が管理画面で確認する項目

対象: `creatorsapi.amazon/catalog/v1/getItems` が `403 AccessDenied` を返し、
Amazon公式の商品画像が1枚も取得できていない件。

**本書はAPIを叩かない。** 確認はすべてAmazonアソシエイトの管理画面で行う。
認証情報の値（Credential ID / Secret）は本書にも、リポジトリのどこにも書かない。
画面に表示された値をそのまま誰かに送らないこと。

---

## 0. いま確定していること（再調査しない）

GitHub Actions の実行記録（[run 47803882790](https://github.com/gagalife04291225-lab/kame-life-guide-/actions/runs/47803882790)）から:

| 観測 | 意味 |
|---|---|
| `CATALOG_ERROR` が0件 | 保存されている Version は `3.3`。環境変数ゲートを通過した |
| `BATCH_HTTP 403 items=1` が出ている | トークン取得は**成功**し、`getItems` まで到達した |
| `OFFICIAL_STATUS 403` が1回 | その403は `getItems` のもの。トークン取得のものではない |

Amazon公式のエラー表（[Error Codes and Messages](https://affiliate.amazon.co.jp/creatorsapi/docs/en-us/troubleshooting/error-codes-and-messages)）
と突き合わせると、**HTTPステータスだけで候補が2つに絞れる。**

| 疑っていた原因 | Amazonが返すステータス | 403の説明になるか |
|---|---|---|
| 認証情報が無効・トークンが不正／期限切れ | **401** UnauthorizedException | **ならない**（除外） |
| パートナータグが資格情報に紐付いていない | **400** ValidationException（`InvalidPartnerTag` / `InvalidAssociate`） | **ならない**（除外） |
| アカウントが利用資格を満たしていない | **403** AccessDeniedException（`AssociateNotEligible`） | **なる** |
| 操作そのものの認可が通っていない | **403** AccessDeniedException（`AuthorizationFailed`） | **なる** |

→ **残る候補は「利用資格」と「アプリ／操作の認可」の2つ。**
どちらかは応答本文の `reason` フィールドで判別できるが、
今回のログ取得スクリプトは `reason` を出力していない（エラー本文に対する
正規表現4本しか見ていない）ため、保存済みの記録からは判別できない。

> 補足: 当時の `eligibility` フラグが false だったことは「資格が正常」の証明にならない。
> 正規表現が `not eligible|ineligible|qualifying sales|qualified sales|資格|eligible associate`
> であるのに対し、Amazonの資格エラーの実文は
> "Your account does not currently meet the eligibility requirements." で、**どれにも一致しない。**

---

## 1. 利用資格（Associate eligibility）

Amazonの明記: **「直近30日間に適格な発送済み注文が10件以上」** あるアソシエイトのみ
Creators API を利用できる。さらに登録には **アソシエイト・プログラムの最終審査通過（final acceptance）** が必要。

**操作手順**

1. https://affiliate.amazon.co.jp/ にサインインする（Creators API の登録・確認は**主アカウント所有者のみ**可能）。
2. 上部メニュー **「レポート」** を開く。
3. 期間を **直近30日** にする。
4. **「発送済み注文件数」** を見る。**「発送済み商品数」ではない。**
   1回の注文で5商品を購入しても **1注文** としてカウントされる（2026-12-08 Amazon担当者回答）。
5. 10件に満たなければ、原因はここで確定する。**API側の設定をいじっても解決しない。**

**判定**

- **発送済み注文**が10件以上 → 資格は満たしている。§2へ進む。
- 10件未満 → **これが403の原因。** 設定変更ではなく、売上が条件を満たすまで待つ。
- アソシエイト・アカウントが最終審査を通過していない（「審査中」「仮登録」等の表示）
  → **「お問い合わせ」フォーム**（https://affiliate.amazon.co.jp/home/contact）から
  最終審査と Creators API 利用の希望を伝える。Amazonはこの経路を公式に案内している。

---

## 2. アプリの承認・資格情報（Application & Credential）

**操作手順**

1. https://affiliate.amazon.co.jp/ にサインインする。
2. 上部メニュー **「ツール」 → 「Creators API」** を開く。
3. **Applications（アプリ）の一覧** を見る。
   - アプリが1つも無い → **「Create Application」** で作成する。これが未作成なら403になる。
   - アプリがある → その**状態表示**（有効／審査中／無効）を確認する。
4. そのアプリの **Credential（資格情報）** を見る。
   - 資格情報が0件 → **「Add New Credential」** で発行する。
   - 発行済みの資格情報の **Version** を確認する。
     サイト側が保存しているのは **3.3**。画面の Version がこれと違えば、**それが不一致**。
5. 資格情報が無効化・削除されていないかを見る（アプリあたり資格情報は最大2セット、ストアあたりアプリは最大2個）。

**判定**

- アプリが無い／資格情報が無い／Version が 3.3 と違う → ここが原因。所有者が画面で直す。
- すべて揃っていて Version も一致 → §3へ。

**やらないこと**

- 画面に表示された Credential ID / Secret を、本書・Issue・PR・チャットに貼らない。
- 既存の資格情報を「とりあえず」再発行しない。再発行すると旧キーが失効し、
  日次処理（`rakuten-sync` 等とは別系統のAmazon側処理）が止まる可能性がある。
  再発行するなら、GitHub の Secrets を同時に更新できる状態で行う。

---

## 3. パートナータグ（ストアID）の紐付け

サイトが使っているタグは `kamelife090e-22`。

**操作手順**

1. アソシエイト管理画面の右上、**アカウント名のメニュー → 「アカウントの管理」**（または「トラッキングID の管理」）を開く。
2. **トラッキングID の一覧**に `kamelife090e-22` があることを確認する。
3. §2で見た Creators API のアプリが、**どのストア（ストアID）に属しているか**を確認する。
   Creators API の資格情報はストア単位で発行される。`kamelife090e-22` を含むストアでなければ紐付いていない。

**判定**

- 紐付いていない → ただし、**この不一致だけなら Amazon は 400 を返す**（§0の表）。
  今回の症状は403なので、**単独の原因ではない。** 見つけたら直すが、403の説明にはならない。

---

## 4. 利用規約・プログラムの承認状態

**操作手順**

1. **「ヘルプ」→「Amazonアソシエイト・プログラム運営規約」** を開き、
   未同意の改定がないか（同意を促すバナーが出ていないか）を見る。
2. アソシエイト・アカウントのホーム画面に、停止・警告・審査中の通知が出ていないかを見る。

**判定**

- 停止・審査中の通知がある → それが解消されるまで Creators API は使えない。
  §1の「お問い合わせ」フォームから状況を確認する。

---

## 5. 確認後にサイト側で必要なこと

§1〜§4で原因が特定でき、Amazon側が解消したら、サイト側は**何も実装を変えずに**
既存の `scripts/refresh-approved-photos.mjs` を1回動かせばよい。
保存している Version（3.3）・パートナータグ（`kamelife090e-22`）・
スコープ（`creatorsapi::default`）はそのままで動く想定。

**次回の調査を楽にするための小改修（未実施・所有者の承認待ち）**

現在のログ取得は、エラー本文に正規表現を4本当てているだけで、
Amazonが返す `type` / `reason` を出力していない。
`reason` を1行出すだけで、`AssociateNotEligible` と `AuthorizationFailed` を
**管理画面を見る前に**切り分けられる。本フェーズでは
「Amazon側の実装変更をしない」「API再試行をしない」方針のため**変更していない。**

---

## 6. 本フェーズでやらなかったこと（意図的）

- APIの再試行・再送信（禁止事項）
- Amazon側の実装変更（禁止事項）
- 新規の有料サービス契約（禁止事項）
- 認証情報の値の出力（本書にも記録にも無い）

---

## 7. 403の `reason` を記録する診断（2026-12-07 追加・実APIは叩いていない）

これまで 403 の原因を特定できなかったのは、`scripts/refresh-approved-photos.mjs` の
`post()` が `HTTP 403` を投げる前に**応答本文を破棄していた**ため。
Amazon は原因を `reason` フィールドで返すので、その1語だけを読めば切り分けられる。

**追加したもの**

| ファイル | 役割 |
|---|---|
| `scripts/creators-api-error.mjs` | 応答の `type` / `reason` **だけ**を公式の列挙と突き合わせ、分類と対処を返す |
| `tools/test-creators-api-error.mjs` | 公式のサンプル payload 10種＋異常系8種のオフラインテスト（18 checks） |

**出力の安全性（テストで強制している）**

- 出力するのは **公式に定義された列挙値と固定英文だけ**。
- 応答本文・`message`・トークン・資格情報・パートナータグは**1文字も出力しない**
  （敵対的な payload に秘密文字列を混ぜたケースで、ログ行に現れないことを assert している）。
- 未知の `type` / `reason` は `unlisted` に潰す（将来のコード名でも本文を混入できない）。
- 分類器は `process.env` を読まない（ソースに対して assert している）。

**出力例**

```
CREATORS_API_ERROR status=403 type=AccessDeniedException reason=AssociateNotEligible category=eligibility :: ...
CREATORS_API_ERROR status=403 type=AccessDeniedException reason=AuthorizationFailed  category=authorization :: ...
```

`category` が `eligibility` なら §1、`authorization` なら §2、`partner_tag` なら §3 を見る。

## 8. 復旧後の再開計画（所有者のアカウント確認後に実行する）

**実APIの再試行は、§1〜§4で原因が解消したと所有者が確認してから。** それまでは叩かない。

Amazon の公式レート（[API Rates](https://affiliate.amazon.co.jp/creatorsapi/docs/en-us/concepts/api-rates)）:
資格情報の発行直後は **1 TPS / 8,640 TPD**。**`getItems` は ASIN を何件入れても1トランザクション**。
上限は出荷売上に応じて引き上げられる。

| 段階 | 対象 | 判定 | 次へ進む条件 |
|---:|---|---|---|
| 1 | **許可済みASIN 1件**のみで `getItems` を1回 | HTTP 200 か、§7の診断行が出るか | 200 が返り、画像URLと商品名が一致する |
| 2 | 10件 | 1トランザクション。失敗時は診断行で分類 | 10件すべて identity 照合を通る |
| 3 | 50件 | 同上 | 既存の `validPair` / `identity` 検証を全件通過 |
| 4 | 全ASIN（現在200件） | 1回あたり上限件数に注意して分割 | 日次処理に戻す |

- 各段階の間隔は**1日以上**空ける（TPDを消費しきらないため）。
- 失敗したら**その段階で止める**。次の段階へ進まない。
- どの段階でも、画像URLの保存期間（アソシエイト規約 (h) の24時間）の扱いは
  既存の実装（Workerが参照を保持し、画像そのものは保存しない）のまま変えない。

---

## 9. 403の原因が確定した（2026-12-08・診断を1回だけ実行）

所有者の承認を得て、許可済みASIN **1件**で `getItems` を**1回だけ**呼び、応答を分類した。
1トランザクションのみ（公式レートは 1 TPS / 8,640 TPD）。認証情報・トークン・応答本文は出力していない。

```
DIAG version_matches = true
DIAG credential_id_present = true / secret_present = true
DIAG token_http = 200
DIAG token_issued = true / token_type = bearer / expires_in = 3600 / scope = creatorsapi::default
DIAG getitems_http = 403 / asins = 1
DIAG CREATORS_API_ERROR status=403 type=AccessDeniedException reason=AssociateNotEligible category=eligibility
```

### 確定した結論

**原因は「アカウントの利用資格」ただ1つ。** Amazon が返した `reason` が
`AssociateNotEligible` だった。公式の定義は
「直近30日間に適格な発送済み**注文**が10件以上」。

**設定の問題ではないことが、同じ実行で確認できている。**

| 確認項目 | 実測 | 判定 |
|---|---|---|
| 認証情報のVersion | 保存値が 3.3 と一致 | **正常** |
| 認証情報の存在 | ID・Secret とも設定済み | **正常** |
| OAuthトークンの取得 | `http=200`・bearer・3600秒 | **正常** |
| 付与スコープ | `creatorsapi::default` | **正常** |
| APIエンドポイント／リクエスト形式 | `getItems` まで到達（403はAPI側の応答） | **正常** |
| パートナータグの紐付け | 不一致なら400になる。403だった | **正常** |
| アプリの承認状態 | 未承認なら `AuthorizationFailed`。`AssociateNotEligible` だった | **正常** |
| 利用資格 | `AssociateNotEligible` | **これが原因** |

→ **§1〜§4 の管理画面確認は不要になった。** 直すべき設定は無い。

### 所有者に必要な操作（これだけ）

**設定変更では解決しない。** 直近30日の**発送済み注文件数**が10件以上になるのを待つ。
進捗は https://affiliate.amazon.co.jp/ の **レポート → 直近30日 → 注文レポート**で
**注文件数**を数える（サマリーの「発送済み商品」個数とは別物）
（発注済みではなく**出荷済み**）。

条件を満たしたら、§8 の段階計画で許可済みASIN 1件から再開する。
再開の判定は、同じ診断行の `category` が `eligibility` から変わるかどうかで分かる。

### サイト側の扱い

Amazon公式画像は**当面使えない**。写真は楽天の正規画像のみで運用する。
日次処理（`rakuten-sync` の `amazon-photos` ジョブ）は 403 で停止するが、
**既存の写真を壊さない**（`refresh` を呼ばずに終了する）。
403の間はジョブのログに上記の分類行が1行出るだけで、副作用は無い。

---

## 10. Amazonからの正式回答（2026-12-08 受領・これが正本）

アソシエイト・プログラム担当者から Creators API の利用資格について回答を受領した。
**本書および関連資料の従来の記述を、この回答で置き換える。**

### 回答の内容

1. 有効なアソシエイトアカウントを保持していること。
2. **直近30日間で10件以上の適格な発送済み注文**があること。
3. **判定は「発送済み注文件数」で行う。「発送済み商品数」ではない。**
4. **1回の注文で5商品を購入しても、1注文としてカウントする。**
5. `AssociateNotEligible` は、**発送済み注文件数の不足**を意味する。

### これまでの記述の誤り

本書を含む資料は「直近30日に適格販売（＝発送済み**商品**）10件以上」と書いていた。
**これは誤り。** 判定単位は注文であって商品ではない。

### 現在の実績（2026-11-08〜2026-12-07・管理画面の実測値）

| 項目 | 値 |
|---|---|
| 発送済み**商品**数 | **19個** |
| 商品売上 | 37,377円 |
| 紹介料 | 1,767円 |
| クリック数 | 262回 |
| 返品 | 0件 |
| **発送済み注文件数** | **不明**（管理画面のサマリーには商品数しか出ない） |
| Creators API | 403 `AssociateNotEligible` |

**19商品が何件の注文に由来するかは確認できていない。**
API が `AssociateNotEligible` を返している以上、**注文件数は10件未満**である。
ただし**あと何件必要かは不明**で、推測しない。

### 注文件数の数え方（所有者作業）

https://affiliate.amazon.co.jp/ → **レポート** → 期間を直近30日 →
**注文レポート**（サマリーの「発送済み商品」個数ではなく、注文の行数）を見る。

### この件で今後やらないこと

- 認証情報・API実装の再調査（**すべて正常と実測確定済み**。§9）
- 管理画面の設定確認（§1〜§4。**直すべき設定は無い**）
- 利用資格を得るための自己購入・注文分割の依頼・報酬付き購入誘導（**規約違反**）
