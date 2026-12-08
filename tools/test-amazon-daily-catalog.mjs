import { execFileSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('../', import.meta.url));
execFileSync(process.execPath, ['scripts/audit-amazon-daily.mjs', '--test'], {
  cwd: root,
  stdio: 'inherit',
});
