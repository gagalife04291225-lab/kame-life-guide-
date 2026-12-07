import json, re, unittest
from html import unescape
from pathlib import Path
from urllib.parse import urlsplit

ROOT=Path(__file__).resolve().parents[1]

class CareAuditRegressions(unittest.TestCase):
 def read(self,path):
  return (ROOT/path).read_text(encoding='utf-8')

 def test_greek_drinking_water_faq_matches_search_answer(self):
  s=self.read('species/greek-tortoise.html')
  question='水を飲むところを見かけません。水入れは必要ですか？'
  faq=re.search(r'<summary>'+re.escape(question)+r'</summary>\s*<div class="faq-body">\s*([^<]+?)\s*</div>',s)
  self.assertIsNotNone(faq)
  answers=[
   v['acceptedAnswer']['text']
   for raw in re.findall(r'<script type="application/ld\+json">(.*?)</script>',s,re.S)
   for doc in [json.loads(raw)]
   for obj in (doc if isinstance(doc,list) else doc.get('@graph',[doc]))
   if obj.get('@type')=='FAQPage'
   for v in obj['mainEntity'] if v['name']==question
  ]
  self.assertEqual(answers,[faq.group(1)])
  self.assertIn('毎日取り替えて',answers[0])
  self.assertNotIn('水入れを置かず',s)

 def test_uvb_rating_is_not_uv_index(self):
  for p in ('species/greek-tortoise.html','species/russian-tortoise.html'):
   with self.subTest(page=p):
    s=self.read(p)
    self.assertIn('甲羅の高さで確認',s)
    self.assertNotRegex(s,r'UVB指数|UVB150[^<]*が適切')
  for p in ('guide-dry.html','guide-moist.html'):
   with self.subTest(page=p):
    s=self.read(p)
    self.assertNotRegex(s,r'UVI [\d〜]+（UVB[^）]+相当')
    self.assertRegex(s,r'UVIを示す数字では(?:ありません|ない)')

 def test_template_navigation(self):
  s=self.read('species/_template-monetized.html')
  self.assertNotRegex(s,r'href="[^"]*SLUG[234]\.html"')
  self.assertIn('【比較種A】',s)
  s=self.read('species/three-toed-box-template.html')
  self.assertNotIn('guide-forest.html',s)
  self.assertEqual(s.count('href="../guide-moist.html"'),2)
  self.assertTrue((ROOT/'guide-moist.html').is_file())

if __name__=='__main__':
 unittest.main()
