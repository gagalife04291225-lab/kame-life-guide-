"""Regressions for reviewed water temperatures, search answers and rescue guidance."""
import html
import json
import re
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
NORTH = ('mississippi', 'eastern', 'striped', 'yellow', 'florida')
TROPICAL = ('red-cheeked', 'white-lipped', 'herrera')
SOURCE = 'https://bfn.bsz-bw.de/files/1987/Schrift740.pdf#page=306'


def article(prefix):
    return (ROOT / 'species' / (prefix + '-mud-turtle.html')).read_text(encoding='utf8')


def plain(markup):
    return ' '.join(html.unescape(re.sub('<[^>]+>', '', markup)).split())


def search_questions(value):
    if isinstance(value, dict):
        if value.get('@type') == 'Question':
            yield value['name'], value['acceptedAnswer']['text']
        for item in value.values():
            yield from search_questions(item)
    if isinstance(value, list):
        for item in value:
            yield from search_questions(item)


class MudTurtleWater(unittest.TestCase):
    def test_activity_water_in_article_and_diagnosis(self):
        raw = (ROOT / 'shindan/species.js').read_text(encoding='utf8')
        for prefix in NORTH + TROPICAL:
            with self.subTest(prefix=prefix):
                page = article(prefix)
                record = next(r for r in raw.split('{ name: ') if f"slug: '{prefix}-mud-turtle'" in r)
                expected = '活動期の水温20〜25℃' if prefix in NORTH else '23〜28℃'
                self.assertIn(SOURCE, page)
                water = re.search(r'env-label">水温</div>\s*<div class="env-value">([^<]+)', page)
                self.assertIn(expected, water[1])
                for field in ("temp", "'水温'"):
                    self.assertIn(expected, re.search(re.escape(field) + r": '([^']+)'", record)[1])
                if prefix in NORTH:
                    self.assertIn('幼体専用の水温', page)
                    self.assertIn('休眠は繁殖', page)

    def test_search_and_reader_see_the_same_answers(self):
        for prefix in NORTH + TROPICAL:
            with self.subTest(prefix=prefix):
                page = article(prefix)
                visible = {}
                for q, a in re.findall(r'<details class="faq">\s*<summary>(.*?)</summary>\s*<div class="faq-body">(.*?)</div>', page, re.S):
                    visible[plain(q.split('<span')[0])] = plain(a)
                schema = {}
                for block in re.findall(r'<script[^>]*type="application/ld\+json"[^>]*>(.*?)</script>', page, re.S):
                    schema.update(search_questions(json.loads(block)))
                self.assertTrue(visible)
                self.assertEqual({q: plain(a) for q, a in schema.items()}, visible)

    def test_retired_thresholds_and_rescue_instruction(self):
        for prefix in NORTH + TROPICAL:
            with self.subTest(prefix=prefix):
                page = article(prefix)
                self.assertNotRegex(page, r'(?:15|20|22|23|25|28)℃(?:以上あり食欲が正常|未満になると活動|以下になると活動|以下では消化|以下は危険|超は危険)')
                if prefix == 'mississippi':
                    self.assertNotIn('浸けて様子を見て', page)
                    self.assertIn('反応が乏しい個体を水やお湯に入れず', page)
                    self.assertIn('すぐに爬虫類を診る動物病院に連絡', page)
                if prefix in ('red-cheeked', 'white-lipped'):
                    self.assertNotRegex(page, r'26〜30℃|水温24℃以上')
