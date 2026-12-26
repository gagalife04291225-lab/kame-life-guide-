"""Structural checks for the no-secret, standard-runner quality gate."""
import importlib.util
from pathlib import Path, PurePosixPath, PureWindowsPath
import unittest
from unittest import mock

ROOT = Path(__file__).parents[1]
SPEC = importlib.util.spec_from_file_location('offline_checks', ROOT / 'scripts/run-offline-checks.py')
mod = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(mod)


class OfflineGateTests(unittest.TestCase):
    def test_node_tests_discovered_without_fixed_count(self):
        actual = [cmd[1] for cmd in mod.commands() if cmd[:1] == ['node'] and cmd[1].startswith('tools/test-')]
        self.assertEqual(actual, [p.relative_to(ROOT).as_posix() for p in sorted((ROOT / 'tools').glob('test-*.mjs'))])

    def test_node_paths_normalized_for_windows_and_posix(self):
        for path_type, root_text in ((PureWindowsPath, 'C:/repo'), (PurePosixPath, '/repo')):
            root = path_type(root_text)
            # relative_to must receive the matching pure path, while glob is mocked.
            with mock.patch.object(mod, 'ROOT', root), mock.patch.object(
                    path_type, 'glob', return_value=[root / 'tools' / 'test-example.mjs'], create=True):
                commands = list(mod.commands())
            self.assertIn(['node', 'tools/test-example.mjs'], commands)

    def test_ci_cost_and_secret_boundaries(self):
        text = (ROOT / '.github/workflows/site-offline-checks.yml').read_text(encoding='utf-8')
        self.assertIn('runs-on: ubuntu-latest', text)
        self.assertIn('github.event.repository.private == false', text)
        self.assertIn('contents: read', text)
        self.assertIn('persist-credentials: false', text)
        self.assertIn('fetch-depth: 0', text)
        self.assertIn('timeout-minutes: 10', text)
        self.assertNotIn('secrets.', text)
        self.assertNotIn('upload-artifact', text)
        self.assertNotIn('actions/cache', text)
        self.assertNotIn('pull_request_target:', text)

    def test_rakuten_schedule_unchanged_and_races_not_cancelled(self):
        text = (ROOT / '.github/workflows/rakuten-sync.yml').read_text(encoding='utf-8')
        self.assertIn("cron: '0 18 * * *'", text)
        self.assertIn('group: rakuten-sync\n  cancel-in-progress: false', text)
        self.assertIn('python scripts/push-rakuten-update.py', text)
        self.assertNotIn('git push --force', text)
        self.assertIn("IDENTITY_PROMOTE: ${{ github.event.inputs.identity_promote == 'true' && 'true' || 'false' }}", text)

    def test_rakuten_cost_synchronizes_before_staging_only_in_write_mode(self):
        text = (ROOT / '.github/workflows/rakuten-sync.yml').read_text(encoding='utf-8')
        cost = text.split('- name: Synchronize and verify derived cost subtotals', 1)[1].split('- name: Check for changes', 1)[0]
        self.assertIn("github.event.inputs.audit_images != 'true'", cost)
        self.assertIn("github.event.inputs.identity_dryrun != 'true'", cost)
        self.assertIn("github.event.inputs.dry_run != 'true'", cost)
        self.assertIn('node scripts/sync-cost-figures.mjs\n          node scripts/sync-cost-figures.mjs --check', cost)
        self.assertLess(text.index('Run Rakuten sync'), text.index('Synchronize and verify derived cost subtotals'))
        self.assertLess(text.index('Check for changes'), text.index('Commit and push'))
        self.assertIn('git add data/products.js data/rakuten-diag.json data/cost-figures.json', text)
        self.assertIn("data/products.js data/rakuten-diag.json data/cost-figures.json '*.html'", text)
        self.assertNotIn('secrets.', cost)


if __name__ == '__main__':
    unittest.main()
