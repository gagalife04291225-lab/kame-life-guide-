"""Cross-check the article, adult enclosure record and both diagnosis schemas."""
import json
import re
import unittest
from html.parser import HTMLParser
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
SOFTSHELL = ('spiny-softshell-turtle', 'smooth-softshell-turtle', 'florida-softshell-turtle')
MATAMATA = ('matamata', 'amazon-matamata')


class Text(HTMLParser):
    def __init__(self, html):
        super().__init__()
        self.parts = []
        self.feed(html)

    def handle_data(self, data):
        self.parts.append(data)


class SharedCare(unittest.TestCase):
    def test_source_and_conditions_appear_in_all_three_surfaces(self):
        raw = (ROOT / 'shindan/species.js').read_text(encoding='utf8')
        master = json.loads((ROOT / 'data/species-master.json').read_text(encoding='utf8'))
        records = {s['slug']: s['care'].get('enclosure_jp', {}) for s in master['species'] if 'care' in s}
        for slug in (*SOFTSHELL, *MATAMATA, 'eastern-long-necked-turtle'):
            with self.subTest(slug=slug):
                html = (ROOT / 'species' / (slug + '.html')).read_text(encoding='utf8')
                articles = ''.join(Text(html).parts)
                record = next(b for b in raw.split("{ name: ") if "slug: '" + slug + "'" in b)
                enclosure = records[slug]
                self.assertIn(enclosure['sources'][0], html)
                self.assertIn(enclosure['value'], articles)
                for field, legacy in [('temp', '水温'), ('tankSize', '水槽サイズ')]:
                    current = re.search(re.escape(field) + r": '([^']+)'", record)[1]
                    self.assertIn("'" + legacy + "': '" + current + "'", record)
                    if slug in SOFTSHELL:
                        self.assertIn('夏の日中' if field == 'temp' else '成体メス', current)
                        self.assertIn('25〜30℃' if field == 'temp' else '150〜200cm', current)
                        self.assertIn(current, articles)
                    elif slug in MATAMATA and field == 'temp':
                        self.assertIn('約26℃', current)
                        self.assertIn('約26℃', articles)
        guide = (ROOT / 'guide-softshell.html').read_text(encoding='utf8')
        card = guide.split('class="sp-name">フロリダスッポン', 1)[1].split('class="sp-card"', 1)[0]
        self.assertIn('150〜200cm', card)
        self.assertNotIn('120cm', card)
