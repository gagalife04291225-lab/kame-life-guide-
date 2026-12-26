import assert from 'node:assert/strict';
import { planSubtotals } from '../scripts/cost-subtotal-slots.mjs';

const models = { a: { label: 'A' }, b: { label: 'B' } };
const note = '（ほか2点は価格未確認）';
const amount = n => '¥' + n + note;
const text = n => n + '円' + note;
const want = (a, b) => ({ a: { subtotal: amount(a) }, b: { subtotal: amount(b) } });
const ctx = { a: ['Aは'], b: ['Bは'] };
const expected = { a: { 'index.html': [1, 1] }, b: { 'index.html': [1, 1] } };
const input = 'A ' + amount('13,288') + ' B ' + amount('46,549') +
  '\nAは' + text('13,288') + ' Bは' + text('46,549');
const plan = (src, a, b, counts = expected, contexts = ctx) =>
  planSubtotals(new Map([['index.html', src]]), models, want(a, b), counts, contexts);
const out = (src, a, b) => plan(src, a, b).changes.get('index.html')?.text ?? src;

let n = 0;
function test(name, run) { run(); n++; console.log('PASS ' + name); }

test('no-op leaves bytes alone', () => assert.equal(plan(input, '13,288', '46,549').changes.size, 0));
test('sequential value collision uses original ranges', () => {
  const p = out(input, '46,549', '46,649');
  assert.equal(p, 'A ' + amount('46,549') + ' B ' + amount('46,649') +
    '\nAは' + text('46,549') + ' Bは' + text('46,649'));
});
test('unrelated equal and larger yen values are not rewritten', () => {
  const extra = '\n無関係 ' + text('46,549') + ' および ' + text('146,549');
  assert.ok(out(input + extra, '13,288', '46,649').endsWith(extra));
});
test('two formerly equal values remain independent', () => {
  const equal = input.replaceAll('13,288', '46,549');
  const p = out(equal, '46,549', '46,649');
  assert.ok(p.includes('A ' + amount('46,549')) && p.includes('B ' + amount('46,649')));
});
test('HTML drift detected even if desired amounts did not change', () => {
  const stale = input.replace('Aは' + text('13,288'), 'Aは' + text('999'));
  assert.equal(plan(stale, '13,288', '46,549').changes.get('index.html').edits.length, 1);
  assert.equal(out(stale, '13,288', '46,549'), input);
});
test('electricity and non-cost amounts are untouched by subtotal planning', () => {
  const extra = '\n小型 約¥848 半水棲 約¥848 unrelated 1,848円';
  assert.ok(out(input + extra, '13,289', '46,549').endsWith(extra));
});
test('visible and JSON-LD copies are both corrected', () => {
  const source = input + '\n<script type="application/ld+json">{"text":"Aは' + text('13,288') + '"}</script>';
  const counts = { ...expected, a: { 'index.html': [1, 2] } };
  const p = plan(source, '13,289', '46,549', counts);
  assert.equal(p.changes.get('index.html').edits.length, 3);
});
test('missing and duplicated slots fail before creating a plan', () => {
  assert.throws(() => plan(input.replace('Aは', 'unknown '), '13,289', '46,549'), /掲載数/);
  assert.throws(() => plan(input + ' A ' + amount('13,288'), '13,289', '46,549'), /掲載数/);
});
test('missing entire page fails', () => {
  assert.throws(() => planSubtotals(new Map(), models, want('13,288', '46,549'), expected, ctx), /ページがありません/);
});
test('regex metacharacters in the context are literal', () => {
  const special = { a: ['A(小)は'], b: ctx.b };
  const p = plan(input.replace('Aは', 'A(小)は'), '13,289', '46,549', expected, special);
  assert.equal(p.changes.get('index.html').edits.length, 2);
});
console.log('Subtotal slot regression: ' + n + ' PASS');

// Exercise the actual CLI on an isolated copy, with real source pages and
// ledger, never touching the checkout or contacting retailers.
import { mkdtempSync, mkdirSync, copyFileSync, readFileSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join } from 'node:path';
import { execFileSync, spawnSync } from 'node:child_process';
const root = mkdtempSync(join(tmpdir(), 'klg-cost-slots-'));
const cli = (...args) => spawnSync(process.execPath, ['scripts/sync-cost-figures.mjs', ...args],
  { cwd: root, encoding: 'utf8' });
try {
  const html = execFileSync('git', ['ls-files', '*.html'], { encoding: 'utf8' }).trim().split('\n')
    .filter(f => !f.split('/').slice(0, -1).some(d => /^(\.|node_modules$|docs$|tools$|scripts$|tests$|images$|css$|js$|data$)/.test(d)));
  for (const f of [...html, 'data/products.js', 'data/cost-model.js', 'data/cost-figures.json',
      'scripts/sync-cost-figures.mjs', 'scripts/cost-subtotal-slots.mjs']) {
    mkdirSync(dirname(join(root, f)), { recursive: true });
    copyFileSync(f, join(root, f));
  }
  const ledgerPath = join(root, 'data/cost-figures.json');
  const ledgerBytes = readFileSync(ledgerPath, 'utf8');
  const ledger = JSON.parse(ledgerBytes);
  const indexPath = join(root, 'index.html');
  const index = readFileSync(indexPath, 'utf8');
  const oldSubtotal = ledger.models.aquatic_small.subtotal;
  const from = ledger.models.aquatic_small.label + ' ' + oldSubtotal;
  const modified = index.replace(from, ledger.models.aquatic_small.label + ' ¥999（ほか2点は価格未確認）');
  assert.notEqual(modified, index);
  test('real CLI checks HTML even when ledger matches, and repairs only the stale cell', () => {
    assert.equal(cli('--check').status, 0);
    writeFileSync(indexPath, modified);
    assert.equal(cli('--check').status, 1);
    assert.equal(readFileSync(indexPath, 'utf8'), modified);
    assert.equal(cli().status, 0);
    assert.equal(readFileSync(indexPath, 'utf8'), index);
    assert.equal(readFileSync(ledgerPath, 'utf8'), ledgerBytes);
    assert.equal(cli('--check').status, 0);
  });
  test('electricity drift aborts with no partial subtotal writes', () => {
    writeFileSync(indexPath, modified);
    ledger.models.aquatic_small.electricity = '約¥999';
    const changedLedger = JSON.stringify(ledger, null, 2) + '\n';
    writeFileSync(ledgerPath, changedLedger);
    assert.equal(cli().status, 1);
    assert.equal(readFileSync(indexPath, 'utf8'), modified);
    assert.equal(readFileSync(ledgerPath, 'utf8'), changedLedger);
    writeFileSync(indexPath, index);
    writeFileSync(ledgerPath, ledgerBytes);
    assert.equal(cli('--check').status, 0);
  });
} finally { rmSync(root, { recursive: true, force: true }); }
console.log('Subtotal slot regression total: ' + n + ' PASS');
