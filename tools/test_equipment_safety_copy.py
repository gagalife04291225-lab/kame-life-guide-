import re
import unittest
from pathlib import Path
from html.parser import HTMLParser

ROOT = Path(__file__).resolve().parents[1]


class Notices(HTMLParser):
    def __init__(self, body):
        super().__init__()
        self.notices, self.purchases = [], []
        self.feed(body)

    def handle_starttag(self, tag, attrs):
        attrs = dict(attrs)
        if tag == 'p' and 'equipment-safety' in attrs.get('class', '').split():
            self.notices.append(self.getpos()[0])
        if tag == 'a' and (
            attrs.get('data-asin') or 'amazon.co.jp/' in attrs.get('href', '')
        ):
            self.purchases.append(self.getpos()[0])


class EquipmentSafetyCopy(unittest.TestCase):
    def test_14_uvb_product_notices_are_immediately_before_purchase(self):
        body = (ROOT / 'uvb-light-best10.html').read_text()
        cards = re.split(r'<div class="rank-num" aria-label="掲載番号 (\d+)">', body)
        self.assertEqual(len(cards), 31)
        for idx in range(1, len(cards), 2):
            num, card = int(cards[idx]), cards[idx + 1]
            parsed = Notices(card)
            self.assertEqual(len(parsed.purchases), 1)
            if num == 10:  # UV test card, not a lamp.
                self.assertEqual(parsed.notices, [])
            else:
                self.assertEqual(len(parsed.notices), 1, num)
                self.assertLess(parsed.notices[0], parsed.purchases[0], num)
                self.assertLessEqual(parsed.purchases[0] - parsed.notices[0], 3, num)

    def test_unverified_temperature_combos_are_not_pushed_as_purchase_options(self):
        body = (ROOT / 'guides/temperature-guide.html').read_text()
        section = body.split('id="products-h">', 1)[1].split('</section>', 1)[0]
        self.assertIn('屋内の観賞魚用', section)
        self.assertNotIn('水量×1〜2W', body)
        self.assertIn('約18L以下', section)
        self.assertIn('20L以下', section)
        self.assertFalse(Notices(section).purchases)

    def test_verified_limits_and_notice_on_review_pages(self):
        uvb = (ROOT / 'uvb-light-review.html').read_text()
        self.assertIn('14cmは75Wまで', uvb)
        self.assertIn('80W・125Wには使えません', uvb)
        self.assertNotIn('多くは20〜30cm程度', uvb)
        cage = (ROOT / 'cage-review.html').read_text()
        self.assertIn('このケースに水を張らないでください', cage)
        self.assertIn('https://www.sanko-wild.com/e221/', cage)
