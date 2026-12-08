import assert from 'node:assert/strict';
import { HEATER_SCENARIOS, heaterScenarioCost, waterVolumeL, summarizeModel } from '../data/cost-model.js';

const products = {
  heater_gex_heatnavi_160: { rakutenStatus: 'available', rakutenPrice: 3780 },
  heater_gex_navipack_300: { rakutenStatus: 'available', rakutenPrice: 6800 },
  heater_gex_replacement_300: { rakutenStatus: 'available', rakutenPrice: 4100 },
};
const example = heaterScenarioCost(HEATER_SCENARIOS[0], products, 0.5, 31, 200);
assert.deepEqual(example, {
  watts: 320, monthlyKwh: 115.2, monthlyYen: 3571.2000000000003,
  initialYen: 7560, yearlyReplacementYen: 7560, aboveSingleRating: false,
});
assert.equal(heaterScenarioCost(HEATER_SCENARIOS[0], products, 0, 31, null).monthlyYen, 0);
assert.equal(Math.round(heaterScenarioCost(HEATER_SCENARIOS[0], products, 1, 31, null).monthlyYen), 7142);
const large = HEATER_SCENARIOS[2];
assert.equal(heaterScenarioCost(large, products, 1, 31, 150).aboveSingleRating, false);
assert.equal(heaterScenarioCost(large, products, 1, 31, 150.01).aboveSingleRating, true);
assert.equal(heaterScenarioCost(large, products, 1, 31, 150).yearlyReplacementYen, 4100);
assert.equal(heaterScenarioCost(large, {}, 1, 31, 150).yearlyReplacementYen, null);
assert.equal(waterVolumeL(118, 43, 31, 5), 152.294);
assert.equal(waterVolumeL(118, 43, 31, 158), null);
assert.equal(waterVolumeL(118, 43, 31, -1), null);
assert.equal(waterVolumeL(null, 43, 31), null);
for (const key of ['aquatic_small', 'aquatic_medium', 'aquatic_large']) {
  const s = summarizeModel(key, products);
  assert.ok(s.unpricedItems.includes('水中ヒーター'));
  assert.ok(s.electricityUnknownItems.includes('水中ヒーター'));
  assert.equal(s.verifiedSubtotalYen, 0);
}
console.log('Heater cost and volume checks passed.');
