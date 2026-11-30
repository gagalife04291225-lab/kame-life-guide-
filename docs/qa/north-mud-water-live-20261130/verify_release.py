"""Compare the bytes served at normal URLs to the chosen Git commit (run in its checkout)."""
import argparse
import concurrent.futures
import datetime
import hashlib
import json
import subprocess
import urllib.request
from pathlib import Path


def fetch(path, head):
    url = 'https://kamelifeguide.com/' + path
    if path.endswith('/index.html'):
        url = url[:-len('index.html')]
    expected = subprocess.check_output(['git', 'show', f'{head}:{path}'])
    with urllib.request.urlopen(url, timeout=25) as response:
        body = response.read()
        return {'url': url, 'path': path, 'status': response.status, 'final_url': response.url,
                'utc': datetime.datetime.now(datetime.timezone.utc).isoformat(),
                'sha256': hashlib.sha256(body).hexdigest(), 'expected_sha256': hashlib.sha256(expected).hexdigest(),
                'matches': body == expected}


if __name__ == '__main__':
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('base')
    parser.add_argument('head')
    parser.add_argument('output', type=Path)
    args = parser.parse_args()
    paths = subprocess.check_output(['git', 'diff', '--name-only', args.base, args.head], encoding='utf8').splitlines()
    public = [path for path in paths if not path.startswith(('docs/', 'tools/'))]
    with concurrent.futures.ThreadPoolExecutor(max_workers=4) as pool:
        rows = list(pool.map(lambda path: fetch(path, args.head), public))
    args.output.write_text(json.dumps({'base': args.base, 'published': args.head, 'files': rows},
                                      ensure_ascii=False, indent=2) + '\n', encoding='utf8')
    print(f"{sum(row['matches'] for row in rows)}/{len(rows)}")
    assert public and all(row['matches'] and row['status'] == 200 for row in rows)
