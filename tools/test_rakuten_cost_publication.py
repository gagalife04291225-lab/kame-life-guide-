"""Exercise the real subtotal CLI, commit guard and push helper using local Git only."""
import json
from pathlib import Path
import re
import shutil
import subprocess
import sys
import tempfile
import unittest

ROOT = Path(__file__).resolve().parents[1]
LEDGER = 'data/cost-figures.json'


@unittest.skipUnless(shutil.which('git') and shutil.which('node'), 'Git and Node required')
class RakutenCostPublicationTests(unittest.TestCase):
    def setUp(self):
        self.tmp = tempfile.TemporaryDirectory()
        self.addCleanup(self.tmp.cleanup)
        temp = Path(self.tmp.name)
        self.remote, self.local, self.other = temp/'remote.git', temp/'local', temp/'other'
        self.cmd(temp, 'git', 'init', '--bare', '--initial-branch=main', str(self.remote))
        self.cmd(temp, 'git', 'clone', str(self.remote), str(self.local))
        for f in ('scripts/sync-cost-figures.mjs', 'scripts/cost-subtotal-slots.mjs',
                  'scripts/verify-rakuten-cost-ledger.mjs', 'scripts/update-asset-versions.mjs',
                  'scripts/push-rakuten-update.py', 'data/products.js', 'data/cost-model.js',
                  LEDGER, 'data/rakuten-diag.json', 'js/starter-kit.js', 'shindan/species.js',
                  'shindan/routes.js'):
            self.copy(f)
        slots = (ROOT/'scripts/cost-subtotal-slots.mjs').read_text(encoding='utf8')
        for f in set(re.findall(r"'([^']+\.html)'", slots)):
            self.copy(f)
        # The production helper runs the complete offline suite after a merge.
        # Here exercise the real cost and asset CLI in that step without needing
        # the rest of the repository or any credentials in the bare fixture.
        (self.local/'scripts/run-offline-checks.py').write_text(
            "import subprocess\n"
            "for script in ('sync-cost-figures.mjs','update-asset-versions.mjs'):\n"
            "    subprocess.run(['node','scripts/'+script,'--check'], check=True)\n", encoding='utf8')
        self.configure(self.local)
        self.base_ledger = self.ledger()
        self.cmd(self.local, 'node', 'scripts/sync-cost-figures.mjs', '--check')
        self.cmd(self.local, 'node', 'scripts/update-asset-versions.mjs')
        self.commit(self.local, 'base')
        self.base = self.git(self.local, 'rev-parse', 'HEAD')
        self.git(self.local, 'push', 'origin', 'main')
        self.cmd(temp, 'git', 'clone', str(self.remote), str(self.other))
        self.configure(self.other)

        # Select an available item from a known static model. The value is an
        # artificial increment only; never report it as a real retailer price.
        products = self.local/'data/products.js'
        source = products.read_text(encoding='utf8')
        for name, model in [('filter_canister_xl','aquatic_medium'), ('tank_60','aquatic_small'),
                            ('filter_small','aquatic_small'), ('tank_90','aquatic_medium'),
                            ('substrate_gex_terrarium_soil','tortoise_dry')]:
            block = re.search(r'^  '+name+r': \{.*?^  \},', source, re.M|re.S)
            if block and "rakutenStatus: 'available'" in block.group():
                current = re.search(r'rakutenPrice: (\d+),', block.group())
                if current:
                    break
        else:
            self.fail('No available test product in the reviewed static cost models')
        self.model = model
        value = int(current.group(1))
        updated = block.group()[:current.start(1)] + str(value + 100) + block.group()[current.end(1):]
        products.write_text(source[:block.start()] + updated + source[block.end():], encoding='utf8')

    def cmd(self, root, *args, ok=True):
        p = subprocess.run(args, cwd=root, text=True, stdout=subprocess.PIPE, stderr=subprocess.PIPE)
        if ok:
            self.assertEqual(p.returncode, 0, p.stdout + p.stderr)
        return p

    def git(self, root, *args):
        return self.cmd(root, 'git', *args).stdout.strip()

    def copy(self, file):
        dst = self.local/file
        dst.parent.mkdir(parents=True, exist_ok=True)
        shutil.copyfile(ROOT/file, dst)

    def configure(self, root):
        self.git(root, 'config', 'user.name', 'Offline fixture')
        self.git(root, 'config', 'user.email', 'test@example.invalid')

    def commit(self, root, title):
        self.git(root, 'add', '.')
        self.git(root, 'commit', '-m', title)

    def ledger(self, ref=None):
        if ref:
            return json.loads(self.git(self.remote, 'show', ref+':'+LEDGER))
        return json.loads((self.local/LEDGER).read_text(encoding='utf8'))

    def generate(self, synchronize=True):
        if synchronize:
            self.cmd(self.local, 'node', 'scripts/sync-cost-figures.mjs')
            self.cmd(self.local, 'node', 'scripts/sync-cost-figures.mjs', '--check')
        self.cmd(self.local, 'node', 'scripts/update-asset-versions.mjs')
        self.commit(self.local, 'generated')
        return self.git(self.local, 'rev-parse', 'HEAD')

    def push(self, ok=True):
        return self.cmd(self.local, sys.executable, 'scripts/push-rakuten-update.py', ok=ok)

    def test_atomically_publish_derived_subtotals(self):
        generated = self.generate()
        self.assertNotEqual(self.ledger()['models'][self.model]['subtotal'],
                            self.base_ledger['models'][self.model]['subtotal'])
        self.push()
        self.assertEqual(self.git(self.remote,'rev-parse','main'),generated)
        self.assertEqual(self.ledger('main'), self.ledger())
        for key, rec in self.ledger().get('models',{}).items():
            self.assertEqual(rec['electricity'], self.base_ledger['models'][key]['electricity'])
        # The existing bot event gate independently permits this exact derived
        # ledger path, rather than treating it as an unrestricted feed change.
        event_path = self.local.parent/'event.json'
        event_path.write_text(json.dumps({'repository':{'full_name':'gagalife04291225-lab/kame-life-guide-','default_branch':'main'},
            'ref':'refs/heads/main','before':self.base,'after':generated,
            'sender':{'login':'github-actions[bot]','type':'Bot'}}), encoding='utf8')
        self.git(self.local,'update-ref','refs/remotes/origin/main',generated)
        module_url = (ROOT/'tools/commerce-identity-baseline.mjs').as_uri()
        code = f"import {{resolveRakutenBaseline}} from {json.dumps(module_url)}; console.log(resolveRakutenBaseline(process.cwd(),{{GITHUB_ACTIONS:'true',GITHUB_REPOSITORY:'gagalife04291225-lab/kame-life-guide-',GITHUB_EVENT_PATH:{json.dumps(str(event_path))},GITHUB_EVENT_NAME:'push',GITHUB_SHA:{json.dumps(generated)},GITHUB_ACTOR:'github-actions[bot]'}}))"
        self.assertEqual(self.cmd(self.local,'node','--input-type=module','-e',code).stdout.strip(),generated)

    def test_feed_update_with_no_subtotal_change_passes(self):
        products = self.local/'data/products.js'
        base_text = self.git(self.local, 'show', self.base+':data/products.js')+'\n'
        text, count = re.subn(r"rakutenLastUpdated: '[0-9-]+'", "rakutenLastUpdated: '2000-01-01'", base_text, count=1)
        self.assertEqual(count, 1)
        products.write_text(text, encoding='utf8')
        generated = self.generate()
        self.assertEqual(self.ledger(), self.base_ledger)
        self.push()
        self.assertEqual(self.git(self.remote,'rev-parse','main'), generated)

    def test_price_update_without_subtotal_is_refused(self):
        self.generate(synchronize=False)
        p = self.push(ok=False)
        self.assertNotEqual(p.returncode, 0)
        self.assertEqual(self.git(self.remote,'rev-parse','main'), self.base)

    def test_ledger_metadata_change_is_refused(self):
        self.generate()
        ledger = self.ledger()
        ledger['models'][self.model]['label'] = 'unapproved'
        (self.local/LEDGER).write_text(json.dumps(ledger, ensure_ascii=False), encoding='utf8')
        self.git(self.local,'add',LEDGER)
        self.git(self.local,'commit','--amend','--no-edit')
        p = self.push(ok=False)
        self.assertNotEqual(p.returncode, 0)
        self.assertIn('only recalculated subtotals',p.stderr)
        self.assertEqual(self.git(self.remote,'rev-parse','main'), self.base)

    def test_disjoint_concurrent_update_kept(self):
        generated = self.generate()
        (self.other/'note.txt').write_text('unrelated owner edit',encoding='utf8')
        self.commit(self.other, 'owner')
        owner = self.git(self.other,'rev-parse','HEAD')
        self.git(self.other,'push','origin','main')
        self.push()
        for prior in [generated,owner]:
            self.git(self.local,'merge-base','--is-ancestor',prior,'HEAD')
        self.assertEqual(self.git(self.remote,'show','main:note.txt'),'unrelated owner edit')
        self.assertEqual(self.ledger('main'),self.ledger())

    def test_concurrent_new_unregistered_slot_refused(self):
        generated = self.generate()
        rec = self.base_ledger['models'][self.model]
        (self.other/'unexpected.html').write_text(rec['label']+' '+rec['subtotal'], encoding='utf8')
        self.commit(self.other,'owner new unregistered subtotal')
        owner = self.git(self.other,'rev-parse','HEAD')
        self.git(self.other,'push','origin','main')
        p = self.push(ok=False)
        self.assertNotEqual(p.returncode,0)
        self.assertEqual(self.git(self.remote,'rev-parse','main'),owner)
        self.git(self.local,'merge-base','--is-ancestor',generated,'HEAD')


if __name__ == '__main__':
    unittest.main()
