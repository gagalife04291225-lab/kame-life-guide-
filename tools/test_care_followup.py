"""Regression checks for advice that appeared in more than one reading surface."""
import json
from pathlib import Path
import re
import unittest

ROOT = Path(__file__).resolve().parents[1]


class CareFollowup(unittest.TestCase):
    def test_buoyancy_advice_in_table_and_search_answer(self):
        page = (ROOT / 'guides/turtle-trouble-guide.html').read_text(encoding='utf8')
        row = next(r for r in re.findall(r'<tr>.*?</tr>', page, re.S) if '体が傾く' in r or '片側に傾く' in r)
        scripts = re.findall(r'<script[^>]+type="application/ld\+json"[^>]*>(.*?)</script>', page, re.S)
        faq = next(s for s in map(json.loads, scripts) if s.get('@type') == 'FAQPage')
        answer = next(q['acceptedAnswer']['text'] for q in faq['mainEntity'] if '沈まない' in q['name'])
        for surface in (row, answer):
            with self.subTest(surface=surface):
                self.assertNotRegex(surface, r'浮[き]?袋の異常')
                self.assertIn('肺炎', surface)
                self.assertRegex(surface, r'動物病院|受診')

    def test_orinoco_water_temperature_is_attributed_in_both_places(self):
        page = (ROOT / 'species/amazon-matamata.html').read_text(encoding='utf8')
        note = next(s for s in re.findall(r'<div class="note-box">(.+?)</div>', page, re.S) if '飼育ポイント' in s)
        entry = re.search(r'水温</div><div class="env-value">([^<]+)', page).group(1)
        for surface in (note, entry):
            self.assertIn('約26℃', surface)
        self.assertIn('Schrift740.pdf', note)
        growth = re.search(r'10年後のサイズ感.*?</p>', page, re.S).group()
        for surface in (growth, note, entry):
            self.assertNotRegex(surface, r'(?:24|26)[〜～]30℃')

    def test_appendix_ii_result_distinguishes_domestic_trade(self):
        page = (ROOT / 'shindan/index.html').read_text(encoding='utf8')
        start = page.index("} else if (sp.legal === 'cites_ii' || sp.legal === 'cites_ii_cb_only')")
        warning = page[start:page.index('} else', start + 1)]
        self.assertIn('国境を越える取引', warning)
        self.assertIn('国内の取引規制', warning)
        self.assertNotIn('取引証明書が発行', warning)
