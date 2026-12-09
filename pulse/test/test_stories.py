"""이어지는 이슈(stories.py)·문서 제목 번역. 실행: python3 -m unittest discover -s pulse/test -p 'test_*.py'"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "collect"))
import stories as S  # noqa: E402
import translate as TR  # noqa: E402
import wiki as W  # noqa: E402


def item(text, wt, ko=None, **kw):
    return {"text": text, "wt": wt, "src": [["A", "https://a"], ["B", "https://b"], ["C", "https://c"]], "c": ["SD"], **({"ko": ko} if ko else {}), **kw}


NEWS = {"days": [
    {"date": "2026-12-09", "items": [item("RSF attack", "Sudanese civil war (2023–present)", "RSF 공격", wtk="수단 내전(2023년~현재)", bgk="배경 한국어", wu="https://en.wikipedia.org/wiki/Sudanese_civil_war"),
                                     item("No topic", "")]},
    {"date": "2026-12-08", "items": [item("Talks", "Sudanese_civil_war_(2023–present)#Peace talks", "회담"), item("Vote", "2026 Gambian presidential election")]},
]}


class Title(unittest.TestCase):
    def test_title_of_strips_fragment_and_underscores(self):
        self.assertEqual(W.title_of("Sudanese_civil_war_(2023–present)#Peace talks"), "Sudanese civil war (2023–present)")
        self.assertEqual(W.title_of(""), "")
        self.assertEqual(W.title_of(None), "")

    def test_translate_includes_article_titles(self):
        it = {"text": "x", "wt": "Gaza war#Ceasefire"}
        self.assertIn(("Gaza war", "wtk"), TR.sources(it))
        news = {"days": [{"date": "d", "items": [it]}]}
        TR.apply(news, {TR.key("Gaza war"): "가자 전쟁"})
        self.assertEqual(it["wtk"], "가자 전쟁")


class Merge(unittest.TestCase):
    def test_groups_by_article_across_days(self):
        st = S.merge({}, NEWS, "2026-12-09")["s"]
        self.assertEqual(set(st), {"Sudanese civil war (2023–present)", "2026 Gambian presidential election"})
        sd = st["Sudanese civil war (2023–present)"]
        self.assertEqual([x["d"] for x in sd["i"]], ["2026-12-09", "2026-12-08"])
        self.assertEqual(sd["i"][0]["t"], "RSF 공격")
        self.assertEqual(len(sd["i"][0]["s"]), 2, "출처는 두 개까지")
        self.assertEqual((sd["k"], sd["f"], sd["l"]), ("수단 내전(2023년~현재)", "2026-12-08", "2026-12-09"))
        self.assertEqual((sd["bg"], sd["wu"]), ("배경 한국어", "https://en.wikipedia.org/wiki/Sudanese_civil_war"))
        self.assertEqual(st["2026 Gambian presidential election"]["i"][0]["t"], "Vote", "번역 전이면 영어 문장")

    def test_days_in_news_are_rebuilt_older_days_kept(self):
        old = {"s": {"Sudanese civil war (2023–present)": {"k": "수단 내전", "i": [
            {"d": "2026-12-09", "t": "고치기 전 문장", "s": [], "c": []}, {"d": "2026-11-30", "t": "지난달", "s": [], "c": []}]}}}
        sd = S.merge(old, NEWS, "2026-12-09")["s"]["Sudanese civil war (2023–present)"]
        self.assertEqual([x["t"] for x in sd["i"]], ["RSF 공격", "회담", "지난달"])
        self.assertEqual(sd["f"], "2026-11-30")

    def test_old_and_empty_stories_dropped(self):
        old = {"s": {"Old war": {"k": "옛 전쟁", "i": [{"d": "2026-05-01", "t": "x", "s": [], "c": []}]}}}
        self.assertNotIn("Old war", S.merge(old, NEWS, "2026-12-09")["s"])

    def test_item_cap(self):
        many = {"s": {"Gaza war": {"i": [{"d": f"2026-11-{d:02d}", "t": str(i), "s": [], "c": []} for d in range(1, 29) for i in range(10)]}}}
        self.assertEqual(len(S.merge(many, NEWS, "2026-12-09")["s"]["Gaza war"]["i"]), S.MAX_ITEMS)


if __name__ == "__main__":
    unittest.main()
