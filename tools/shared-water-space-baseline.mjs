import fs from 'node:fs';
import assert from 'node:assert/strict';

const entries = JSON.parse(fs.readFileSync(new URL('./fixtures/shared-water-space.json', import.meta.url), 'utf8'));
function identifierMatches(entry, species) {
  return entry.slug ? entry.slug === species.slug : entry.name === species.name;
}

export function applyReviewedWaterSpace(expected) {
  const entry = entries.find(row => identifierMatches(row, expected));
  if (!entry) return;
  for (const [key, [previous, revised]] of Object.entries(entry.fields)) {
    const group = key === 'temp' ? 'coreSpecs' : key === 'tankSize' ? 'extraSpecs' : 'specs';
    const field = key.replaceAll("'", '');
    assert.equal(expected[group][field], previous, entry.name + ' ' + key);
    expected[group] = {...expected[group], [field]: revised};
  }
}

export function applyReviewedWaterSpaceText(original) {
  return original.replace(/\{ name: '[^\n]+[\s\S]*?\n  \}/g, record => {
    const slug = record.match(/slug: '([^']+)'/)?.[1];
    const name = record.match(/name: '([^']+)'/)[1];
    const entry = entries.find(row => identifierMatches(row, {slug, name}));
    if (!entry) return record;
    for (const [key, [previous, revised]] of Object.entries(entry.fields)) {
      const from = key + ": '" + previous + "'";
      assert.ok(record.includes(from), name + ' ' + key);
      record = record.replace(from, key + ": '" + revised + "'");
    }
    return record;
  });
}
