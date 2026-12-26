/** Only allow the deterministic subtotal delta in a generated Rakuten commit.
 * Read the formula and ledger from its trusted parent, not the candidate.
 * Nothing else in the ledger (including labels, tariff, electricity, notes,
 * or model membership) may change. This is not a price/identity override.
 */
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';
import path from 'node:path';
import vm from 'node:vm';

const LEDGER = 'data/cost-figures.json';

export function verifyRakutenCostLedger(root, base, generated) {
  for (const sha of [base, generated]) assert.match(sha, /^[0-9a-f]{40}$/);
  const at = (ref, file) => execFileSync('git', ['-C', root, 'show', ref + ':' + file],
    { encoding: 'utf8', maxBuffer: 10 * 1024 * 1024 });
  const previous = JSON.parse(at(base, LEDGER));
  const actual = JSON.parse(at(generated, LEDGER));
  const modelContext = { module: { exports: {} } };
  vm.runInNewContext(at(base, 'data/cost-model.js'), modelContext, { timeout: 5000 });
  const CM = modelContext.module.exports;
  const products = vm.runInNewContext(at(generated, 'data/products.js') + '\nPRODUCTS;', {}, { timeout: 5000 });
  const expected = JSON.parse(JSON.stringify(previous));
  assert.deepEqual(Object.keys(previous.models).sort(), Object.keys(CM.COST_MODELS).sort(),
    'Generated cost ledger must retain every reviewed model');
  for (const [key, rec] of Object.entries(expected.models)) {
    const result = CM.summarizeModel(key, products, previous.unitPriceYen);
    assert.ok(result && Number.isSafeInteger(result.verifiedSubtotalYen) && result.verifiedSubtotalYen >= 0,
      key + ': invalid subtotal from price feed');
    const unknown = result.unpricedItems.length;
    rec.subtotal = '¥' + result.verifiedSubtotalYen.toLocaleString('ja-JP') +
      (unknown ? `（ほか${unknown}点は価格未確認）` : '');
  }
  assert.deepEqual(actual, expected, 'Generated ledger must equal the original ledger with only recalculated subtotals');
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try {
    const args = process.argv.slice(2);
    if (args.length !== 2) throw Error('Usage: node scripts/verify-rakuten-cost-ledger.mjs BASE_SHA GENERATED_SHA');
    verifyRakutenCostLedger(process.cwd(), ...args);
    console.log('Generated cost ledger: PASS (only derived subtotals)');
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
