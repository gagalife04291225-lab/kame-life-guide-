import json
import subprocess
import unittest
from bs4 import BeautifulSoup
from claims import candidates, passages


def signals(html):
    return [(k,a["channel"],b["channel"]) for k,a,b in candidates(passages(html))]


class Regression(unittest.TestCase):
    def test_visible_only_edit_on_archived_structured_article(self):
        archived=subprocess.check_output(["git","show","f1fb5148:species/greek-tortoise.html"]).decode()
        doc=BeautifulSoup(archived,"html.parser")
        old=next(n for n in doc.select("details .faq-body") if "置かず" in n.get_text())
        correction="飲む姿を見かけないときも、浅い水入れを常設して毎日水を替えます。"
        old.string=correction
        after_visible=signals(str(doc))
        self.assertIn(("給水容器の要否","本文","JSON-LD FAQ"),after_visible)
        self.assertNotIn(("給水容器の要否","本文","折りたたみ"),after_visible)
        for script in doc.select('script[type="application/ld+json"]'):
            data=json.loads(script.string)
            from claims import objects
            for obj in objects(data):
                if obj.get("@type")=="Answer" and "置かず" in obj.get("text",""):
                    obj["text"]=correction
            script.string=json.dumps(data,ensure_ascii=False)
        self.assertFalse(signals(str(doc)))

    def test_historical_snapshot(self):
        old=subprocess.check_output(["git","show","4cf34949:species/greek-tortoise.html"]).decode()
        self.assertIn(("給水容器の要否","本文","折りたたみ"),signals(old))

    def test_stale_search_answer(self):
        body="<p>飼育容器内に水皿を用意する。</p>"
        faq="<details><summary>給水は？</summary><p>水皿を常設する。</p></details>"
        data={"@graph":[{"@type":"Question","name":"給水は？","acceptedAnswer":{"text":"水皿は不要です。"}}]}
        html=body+faq+'<script type="application/ld+json">'+json.dumps(data,ensure_ascii=False)+'</script>'
        self.assertIn(("給水容器の要否","本文","JSON-LD FAQ"),signals(html))
        self.assertTrue(any(k.startswith("FAQ表示") for k,_,_ in signals(html)))
        self.assertEqual(signals(html.replace("水皿は不要です。","水皿を常設する。")),[])

    def test_scope(self):
        for a,b in [("幼体","成体"),("水棲種","陸棲種"),("ケージ内","輸送中")]:
            with self.subTest(a=a):
                self.assertFalse(signals(f"<p>{a}は水入れを常設する。</p><p>{b}は水入れを置かない。</p>"))

    def test_synonyms_table(self):
        self.assertTrue(signals("<table><tr><td>水飲み皿を設置する。</td></tr></table><p>水飲み皿を設けない。</p>"))

    def test_explicit_taxa_and_temporary_cleaning(self):
        self.assertFalse(signals("<p>ヘルマンリクガメには水皿を用意する。</p><p>クサガメの水槽では水皿は不要。</p>"))
        self.assertFalse(signals("<p>ケージに水皿を常設する。</p><p>清掃中だけ水皿を置かない。</p>"))


if __name__=="__main__":
    unittest.main(verbosity=2)
