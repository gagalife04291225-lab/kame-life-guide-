import unittest,re,json
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1]
PAGES=list(ROOT.glob('*-best10.html'))
class CommerceGuidanceTest(unittest.TestCase):
 def test_comparison_not_unsupported_ranking(self):
  for p in PAGES:
   s=p.read_text(encoding='utf-8')
   with self.subTest(page=p.name):
    self.assertNotRegex(s,'売れ筋|ベスト10|Best 10|以下のランキング')
    self.assertIn('番号は掲載順です。売上や性能の順位ではありません。',s)
    nums=[int(x) for x in re.findall(r'<div class="rank-num"[^>]*>(\d+)</div>',s)]
    self.assertEqual(nums,list(range(1,len(nums)+1)))
 def test_rakuten_card_container(self):
  for p in PAGES:
   s=p.read_text(encoding='utf-8')
   self.assertIn('document.querySelectorAll(".item, .diy")',s,p.name)
   self.assertNotIn('document.querySelectorAll(".item-body, .diy")',s,p.name)
   self.assertIn('楽天で商品名を検索',s)
 def test_exact_product_mapping_only(self):
  expected={'cage-best10.html':['tank_90'],'shelter-best10.html':['shelter_medium'],'water-filter-best10.html':['filter_small','filter_canister_xl']}
  for p in PAGES:
   s=p.read_text(encoding='utf-8')
   self.assertEqual(re.findall(r'data-product-id="([^"]+)"',s),expected.get(p.name,[]))
   if p.name in expected:
    self.assertIn('product.asin === productLink.getAttribute("data-asin")',s)
    self.assertIn('product.rakutenStatus === "available"',s)
 def test_no_duplicate_asins_in_comparison_cards(self):
  for name in ['cage-best10.html','food-best10.html','substrate-best10.html']:
   s=(ROOT/name).read_text(encoding='utf-8')
   asins=re.findall(r'data-asin="([^"]+)"',s)
   self.assertEqual(len(asins),len(set(asins)),name)
 def test_no_unverified_personal_use_claims(self):
  for name in ['food-best10.html','dish-best10.html','shelter-best10.html']:
   s=(ROOT/name).read_text(encoding='utf-8')
   self.assertNotRegex(s,'筆者も使用中|筆者実使用品|筆者も実際に使っています|筆者が.*実際に使っています|筆者自身|実際にムオヒラセガメ')
 def test_water_dish_drinking_use_and_official_exterior_dimensions(self):
  s=(ROOT/'dish-best10.html').read_text(encoding='utf-8')
  self.assertIn('まずは水を飲みやすい皿を選ぶ',s)
  self.assertNotRegex(s,r'水分を皮膚から直接吸収|甲長40cm以上|水場不要|深さ(?:3|5|6\.5)cm')
  for code,dims in {'PT2809':'6×D5.5×H3','PT2801':'9×D7.9×H3','PT2802':'12.4×D9.5×H3.5','PT2803':'21.4×D17.5×H5.1','PT2804':'28×D23.2×H7.1'}.items():
   with self.subTest(code=code):
    card=s.split(code,1)[1].split('class="btn-area"',1)[0]
    self.assertIn('W'+dims+'cm',card)
    self.assertIn('<span>水飲み皿</span>',card)
  descriptions=re.findall(r'<meta (?:name="description"|property="og:description") content="([^"]+)"',s)
  self.assertEqual(len(descriptions),2)
  self.assertEqual(descriptions[0],descriptions[1])
  self.assertIn(json.dumps(descriptions[0],ensure_ascii=False),s)
 def test_suisaku_turtle_filter_plus_s_fit(self):
  # Manufacturer model JAN 4974105030407, not adjacent Space Power Fit Plus M.
  s=(ROOT/'water-filter-best10.html').read_text(encoding='utf-8')
  cards=re.split(r'<div class="rank-num" aria-label="掲載番号 (\d+)">',s)
  card=dict(zip(cards[1::2],cards[2::2]))['2']
  self.assertIn('タートルフィルタープラス S',card)
  self.assertIn('30〜40cm水槽',card)
  self.assertIn('23L以下',card)
  self.assertIn('本体が完全に水没',card)
  self.assertIn('本体と砂の間を2cm以上',card)
  self.assertNotRegex(card,r'45〜60cm|55L')
  self.assertIn('data-photo-asin="B00XA2MG8Y"',card)
  self.assertIn('data-asin="B00XA2MG8Y"',card)
 def test_jsonld_valid(self):
  for p in PAGES:
   for raw in re.findall(r'<script type="application/ld\+json">(.*?)</script>',p.read_text(encoding='utf-8'),re.S):json.loads(raw)
if __name__=='__main__':unittest.main()
