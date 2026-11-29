# 確定した修正候補

2026-11-30 JST。対象は公開版と開始main `f1fb5148009e30e0edf4370539e461215b963e31`。以下は原因別の一覧。各観察のURL・検査項目・結果・根拠は [FAIL台帳](fixes.tsv)、掲載カードごとの展開は [カード台帳](card-occurrences.tsv) にある。

| 優先 | 対象・条件 | 実測と修正候補 |
|---|---|---|
| 最優先 | ギリシャリクガメの飲水 | 本文416行・注意418行は水入れを置く。FAQ495行・JSON-LD137行は飲む姿が見えなければ撤去して餌で補う選択肢を示す。乾燥系ガイド425行とも矛盾。RVC「Mediterranean tortoise care」p.2のDietは常時アクセスと毎日の交換を求め、温浴を別に扱う。FAQとJSON-LDを一緒に訂正する。[公開記事](https://kamelifeguide.com/species/greek-tortoise.html)・[RVC](https://www.rvc.ac.uk/Media/Default/Beaumont%20Sainsbury%20Animal%20Hospital/EXOTICS/Animal%20Care%20Factsheets/Mediterranean%20tortoise%20care%202024%20jh.pdf#page=2) |
| 高 | 水皿の体格適合 | dish-best10.html 222・274・305–306・321–323行。Sは成体ミツユビにも余裕があるとするが、外寸9×7.9cmに対し通常甲長11.3〜15cm。Lで成体アカアシ・フチゾリが浸かれるとの一般化も支持できない。XL外寸28×23.2cmの水平対角線は約36.4cmで、「甲長40cm以上でも全身」は成立しない。選び方の表と各カードの両方で、飲水／入浴と実際の体格・内寸を区別する。[メーカー寸法表](https://product.gex-fp.co.jp/exoterra/index.php?cid=413&id=996&m=ProductListDetail)・[Kansas Atlas](https://webapps.fhsu.edu/cnah/kansas/species/terrapene-triunguis)・[Toronto Zoo](https://www.torontozoo.com/animals/Red-footed%20Tortoise)・[フチゾリの種別資料](https://iucn-tftsg.org/cbftt/species-accounts/testudo-marginata-122/) |
| 高 | UVBの機材適合 | ギリシャ404行・ロシア387行はUVB150等を適切と明記。同じページ後半（ギリシャ448行・ロシア460行）は製品ごとの照度と設置条件を要確認としている。特定器具の適合を保証する導入を修正する。ランプの具体的な可否・推奨距離は未確定。[ギリシャ](https://kamelifeguide.com/species/greek-tortoise.html)・[ロシア](https://kamelifeguide.com/species/russian-tortoise.html)・[GEX製品仕様](https://product.gex-fp.co.jp/exoterra/?cid=402&id=959&m=ProductListDetail) |
| 商品 | 水皿の外寸・高さ | dish-best10.html 273・321行。Sの記載8×6×3cmは公式9×7.9×3cm、XLの27.5×23×6.5cmは公式28×23.2×7.1cmに訂正する。外側の高さから有効水深を決めない。[メーカー寸法表](https://product.gex-fp.co.jp/exoterra/index.php?cid=413&id=996&m=ProductListDetail) |
| 商品 | 乾燥川エビの入り数 | data/products.js 2801行は12g×3個。楽天の掲載先は12gと記載しており、3個組として価格・画像を横並びにできる根拠がない。販売先ごとに数量を分けて表示する。[楽天の該当商品](https://item.rakuten.co.jp/chanet/14730/) |
| 操作 | 診断の用品リンク | 公開の回答操作で両幅とも、用品が出た22/22経路は注意事項に着地。さらに結果を直接入力した232/232状態ずつで、スクロールすると追加タップなしで商品名が見えた。既存のPR #263に重なる。別リンクで注意事項を維持し、用品の着地点を再検査する。[公開診断](https://kamelifeguide.com/shindan/)・[未マージPR #263](https://github.com/gagalife04291225-lab/kame-life-guide-/pull/263) |
| 導線 | サイトマップ外のテンプレート2件 | species/_template-monetized.html の SLUG2/3/4、species/three-toed-box-template.html の guide-forest が公開404。編集用テンプレートを配信対象から外すか、公開する場合はリンクを置換する。[公開テンプレート1](https://kamelifeguide.com/species/_template-monetized.html)・[公開テンプレート2](https://kamelifeguide.com/species/three-toed-box-template.html) |
| 写真 | 写真のない商品表示 | カードの延べ9,271掲載（記事と直接生成した診断結果）中5,297掲載は写真なし／代替画像。表示名139種類に少なくとも1箇所該当。写真がある別の掲載も混じるので商品全体の欠落にはしない。使用可能な同一商品の写真と掲載箇所を照合する。別件のPR #262は公開実績に含めない。[未マージPR #262](https://github.com/gagalife04291225-lab/kame-life-guide-/pull/262) |

## 判定を保留した例

- オリノコマタマタの水温24〜30℃と26〜30℃は常用域・許容域の区別が不明。どちらかに統一する前に種別根拠を照合する。
- 水皿比較の「皮膚からの吸収が野生での主な水補給」という機序は未確認。入浴行動や他種の研究からは断定できない。
- 数値が違うだけの候補は数量索引に残した。エロンガータ記事の30〜40%と60〜80%は比較する種が異なり、ゴールデンギリシャの昼間気温とバスキング直下温度は測定場所が異なる。
