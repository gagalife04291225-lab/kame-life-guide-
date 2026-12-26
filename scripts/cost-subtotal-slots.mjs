/**
 * Reviewed static subtotal locations. Dynamic simulator/diagnosis amounts
 * come from cost-model.js; large aquatic and humid tortoise have no static
 * subtotal slots at the baseline. Counts are a guard, not a search by value.
 * When editing an article, keep the matching model context and counts in sync.
 */
const counts = {
  aquatic_small: {
    'compare/index.html': [2, 0], 'compare/musk-vs-razorback.html': [2, 0],
    'guide-beginner.html': [2, 2], 'guides/beginner-best-turtles.html': [1, 1],
    'guides/beginner-top10-turtles.html': [4, 1], 'guides/low-odor-top10-turtles.html': [3, 0],
    'guides/low-odor-turtles.html': [2, 1], 'guides/small-turtle-top10.html': [4, 0],
    'index.html': [1, 0], 'ranking-beginner-top10.html': [4, 2],
  },
  aquatic_medium: {
    'compare/index.html': [2, 0], 'compare/reeves-vs-japanese-pond.html': [2, 0],
    'guide-beginner.html': [2, 0], 'guides/beginner-best-turtles.html': [1, 1],
    'guides/beginner-top10-turtles.html': [2, 1], 'guides/low-odor-top10-turtles.html': [3, 0],
    'guides/small-turtle-top10.html': [4, 0], 'ranking-beginner-top10.html': [3, 0],
    'species/red-eared-slider.html': [1, 0],
  },
  aquatic_large: {},
  semi_aquatic: {
    'guide-beginner.html': [0, 2], 'guides/beginner-top10-turtles.html': [2, 0],
    'guides/low-odor-top10-turtles.html': [2, 0], 'guides/small-turtle-top10.html': [2, 0],
    'index.html': [1, 0],
  },
  tortoise_dry: {
    'compare/hermann-vs-greek.html': [2, 0], 'compare/hermann-vs-russian.html': [2, 0],
    'compare/index.html': [2, 0], 'guide-beginner.html': [2, 3],
    'guides/beginner-best-turtles.html': [1, 1], 'guides/beginner-top10-turtles.html': [2, 1],
    'guides/low-odor-top10-turtles.html': [2, 0], 'guides/low-odor-turtles.html': [1, 1],
    'index.html': [1, 0], 'ranking-beginner-top10.html': [4, 2],
    'species/hermann-tortoise.html': [1, 0], 'species/russian-tortoise.html': [1, 0],
  },
  tortoise_humid: {},
};

const prose = {
  aquatic_small: ['小型水棲ガメは', '小型水棲ガメ（ミシシッピニオイガメなど）は',
    '小型水棲ガメの一式で', 'ミシシッピニオイガメ（小型水棲ガメ）は', '小型水棲ガメで'],
  aquatic_medium: ['クサガメ（中型水棲ガメ）は', '中型水棲ガメで'],
  aquatic_large: [],
  semi_aquatic: ['半水棲ガメ・ハコガメは'],
  tortoise_dry: ['乾燥系リクガメは', '商品でそろえると', '乾燥系リクガメ（ロシアリクガメなど）は',
    '乾燥系リクガメの一式で', 'ヘルマンリクガメ（乾燥系リクガメ）は', '乾燥系リクガメで'],
  tortoise_humid: [],
};
const escape = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const amount = '[0-9][0-9,]*';
const note = '(?:（ほか[0-9]+点は価格未確認）)?';
const plain = s => s.replace(/¥([\d,]+)/, '$1円');

/** Build ranges against the ORIGINAL text; no chained or partial replacement. */
export function planSubtotals(files, models, wanted, expected = counts, contexts = prose) {
  const errors = [], changes = new Map(), locations = new Map();
  for (const [key, model] of Object.entries(models)) {
    if (!(key in expected) || !(key in contexts)) throw Error('未登録の費用モデル: ' + key);
    locations.set(key, 0);
    for (const p of Object.keys(expected[key])) if (!files.has(p)) errors.push(p + ': 費用掲載ページがありません');
  }
  for (const [path, text] of files) {
    const edits = [];
    for (const [key, model] of Object.entries(models)) {
      const specs = [
        { prefix: [model.label + ' '], body: '¥' + amount + note, target: wanted[key].subtotal },
        { prefix: contexts[key], body: amount + '円' + note, target: plain(wanted[key].subtotal) },
      ];
      const wantCounts = expected[key][path] || [0, 0];
      for (const [i, spec] of specs.entries()) {
        if (!spec.prefix.length) continue;
        // The plain-format exceptional phrase occurs only in the beginner guide.
        const prefixes = spec.prefix.filter(p => p !== '商品でそろえると' || path === 'guide-beginner.html');
        if (!prefixes.length) continue;
        const re = new RegExp('(' + prefixes.map(escape).join('|') + ')(' + spec.body + ')(?![0-9,])', 'g');
        const hits = [...text.matchAll(re)];
        if (hits.length !== wantCounts[i]) {
          errors.push(path + ' ' + key + '/' + i + ': 掲載数 ' + hits.length + '/' + wantCounts[i]);
          continue;
        }
        locations.set(key, locations.get(key) + hits.length);
        for (const hit of hits) {
          const start = hit.index + hit[1].length;
          edits.push({ start, end: start + hit[2].length, from: hit[2], to: spec.target, key });
        }
      }
    }
    edits.sort((a, b) => a.start - b.start);
    let result = '', cursor = 0;
    for (const e of edits) {
      if (e.start < cursor) { errors.push(path + ': 置換箇所が重複'); break; }
      result += text.slice(cursor, e.start) + e.to;
      cursor = e.end;
    }
    result += text.slice(cursor);
    if (result !== text) changes.set(path, { text: result, edits: edits.filter(e => e.from !== e.to) });
  }
  if (errors.length) throw Error(errors.join('\n'));
  return { changes, locations };
}
