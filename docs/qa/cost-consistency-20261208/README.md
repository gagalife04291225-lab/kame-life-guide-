# 公開ページの飼育費用の不整合 — 全数棚卸し（2026-12-08）

PR #292 の作業中に発見した。**2026-12-08 に是正完了。**
電力料金の目安単価の一次情報が入手できたため、`data/cost-model.js` を費用の正本として新設し、
公開22ページの金額をそこから引いた値に統一した。生体価格の掲載はすべて削除した。
`tools/test-ranking-integrity.mjs` [8] が、出典のない費用の金額を公開ページ全体で検出する。
以下は是正前の記録として残す。

## 取得方法

`*.html` / `guides/` / `shindan/` / `compare/` / `kids/` / `annainin/` を走査し、
「月額・毎月・月々・ランニング・初期費用・電気代・個体価格・年間」の文脈にある
金額表記を全件抽出した（再現コマンドは本文書末尾）。

## 同一種で食い違っている例（最も深刻）

### ミシシッピニオイガメ — 初期費用

| ページ | 記載 |
|---|---|
| `ranking-beginner-top10.html` | ¥15,000〜 |
| `guides/beginner-best-turtles.html` | ¥15,000〜 |
| `compare/musk-vs-razorback.html` | ¥15,000〜¥30,000 |
| `guides/small-turtle-top10.html` | 3〜5万円 |
| `guides/low-odor-top10-turtles.html` | 3〜5万円 |
| `guides/beginner-top10-turtles.html` | 3〜7万円 |
| `index.html`（小型水棲ガメ群） | ¥12,000〜¥60,000 |

最小 ¥15,000 と最大 ¥70,000 で **約4.7倍**の開き。

### ミシシッピニオイガメ — 月額

| ページ | 記載 |
|---|---|
| `guides/beginner-top10-turtles.html` | ¥500〜1,500 |
| `guide-beginner.html` | 電気代500〜1,500＋餌床材500〜1,000（＝1,000〜2,500） |
| `ranking-beginner-top10.html` FAQ | ¥1,000〜¥3,000 |
| `shindan/index.html` `MONTHLY_COST_MAP.semi_aquatic_small` | ¥1,000〜2,500 |
| `compare/musk-vs-razorback.html` | ¥2,000〜¥5,000 |
| `index.html`（小型水棲ガメ群） | ¥2,000〜¥5,000 |
| `guides/small-turtle-top10.html` | 3,000〜5,000円 |
| `guides/low-odor-top10-turtles.html` | 3,000〜5,000円 |

最小 ¥500 と最大 ¥5,000 で **10倍**の開き。

### ヘルマンリクガメ — 初期費用

| ページ | 記載 |
|---|---|
| `ranking-beginner-top10.html` | ¥50,000〜 |
| `guides/beginner-best-turtles.html` | ¥40,000〜 |
| `guides/low-odor-turtles.html` | ¥40,000〜 |
| `compare/hermann-vs-greek.html` | ¥40,000〜¥80,000 |
| `guides/beginner-top10-turtles.html` | 6〜15万円 |
| `guides/low-odor-top10-turtles.html` | 6〜12万円 |

## 出典の状況

- `shindan/index.html` の `MONTHLY_COST_MAP` は `Phase 16 Sprint1`（CTR最適化フェーズ）由来。
  `docs/` に出典の記録がない。
- 他ページの金額も、出典の記載が見当たらない。
- 生体価格（個体価格）は `data/species_scores.json` の `notes` に断片的にあるが、
  こちらも出典がない。

## 是正に必要で、現時点で入手できていないもの

1. **電力量料金の目安単価**（電気代の算出に必須）。
   一次情報の取得を2経路試みたが、いずれもこのセッションの権限で拒否された。
   `www.eftc.or.jp` / `eftc.or.jp` はネットワーク許可に追加済みだが、取得自体が未完了。
   **推測値は保存していない。**
2. **機材の消費電力と交換頻度の確定値**。`data/products.js` の商品名にワット数はあるが、
   実価格が確定しているのは142件中34件のみ（`filter_media` / `fixture` / `water_dish` /
   `water_test` は0件）。
3. **生体価格**。店舗・時期・血統で変動し、確認手段がない。

## 是正方針（Owner の判断が必要）

金額は3通りの扱いが考えられる。どれを採るかは運営方針の判断。

- **A: 1か所に集約する。** 費用の正本データを1つ作り、各ページはそれを参照する。
  数値そのものの正しさは別途確定が要る。
- **B: 金額を外し、算出条件を書く。** 電気代は「消費電力(W)×点灯時間×日数÷1000 ＝ kWh」
  まで示し、単価は読者の検針票を使ってもらう。生体価格は扱わない。
  `ranking-cost-top10.html` はこの方針で作ってある。
- **C: 現状維持。** 不整合を残す。推奨しない。

## 再現コマンド

```
python3 - <<'PY'
import re,glob
pat=re.compile(r'[¥￥]\s?[\d,]{3,}[^。<]{0,24}|[\d,]{3,}\s?円[^。<]{0,24}')
for f in sorted(glob.glob('*.html')+glob.glob('guides/*.html')+glob.glob('shindan/*.html')
                +glob.glob('compare/*.html')+glob.glob('kids/*.html')+glob.glob('annainin/*.html')):
    x=re.sub(r'\s+',' ',re.sub(r'<[^>]+>',' ',open(f,encoding='utf-8').read()))
    for c in re.finditer(r'(月額|毎月|月々|ランニング|初期費用|電気代|個体価格|年間)[^。]{0,90}',x):
        if pat.search(c.group(0)): print(f,'|',c.group(0).strip()[:100])
PY
```
