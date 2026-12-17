import assert from 'node:assert/strict';

// Only the reviewed label, counter, and completion copy may differ from the historical kit.
const COPY = [
  [
    "<span class=\"sk-card-check-text\">Amazon・楽天で確認済み</span>",
    "<span class=\"sk-card-check-text\">リストにチェック</span>"
  ],
  [
    "<span class=\"sk-progress-text\">購入確認：<span class=\"sk-progress-done\">0</span> / ",
    "<span class=\"sk-progress-text\">用品のチェック：<span class=\"sk-progress-done\">0</span> / "
  ],
  [
    "<span class=\"sk-progress-complete\" hidden>✓ 必要商品をすべて確認しました</span>",
    "<span class=\"sk-progress-complete\" hidden>✓ すべての用品にチェックが入りました</span>"
  ]
];

export function applyReviewedChecklistCopy(html) {
  for (const [before, after] of COPY) html = html.replaceAll(before, after);
  return html;
}

export function applyReviewedChecklistSource(source) {
  const comments = [
  [
    "  // Phase 36: 購入確認チェック行（「確認済み」であって「購入済み」ではない）",
    "  // 用品リストのチェック。販売先の在庫や購入の確認ではない。"
  ],
  [
    "  // Phase 36: 購入確認の進捗表示（初期0 / n商品）。JS側でチェック連動して更新。",
    "  // 用品リストのチェック数（初期0 / n商品）。"
  ],
  [
    "  // カードの確認済み表示を反映",
    "  // カードのチェック状態を反映"
  ],
  [
    "      // Phase 36: Amazon/楽天クリックで該当商品を自動「確認済み」に",
    "      // 販売先リンクを押したら、この用品にチェックを入れる。"
  ]
];
  for (const [before, after] of [...COPY, ...comments]) {
    assert.equal(source.split(before).length, 2, 'one reviewed checklist source replacement');
    source = source.replace(before, after);
  }
  return source;
}
