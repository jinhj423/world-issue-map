"""위키백과 '세계에서 있었던 일' 7일 보관(2026-12-09). 실행: python3 -m unittest discover -s pulse/test -p 'test_*.py'"""
import sys
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "collect"))
import wiki as W  # noqa: E402
import translate as TR  # noqa: E402


class PlanDays(unittest.TestCase):
    def test_seven_days_newest_first(self):
        got = W.plan_days(date(2026, 12, 9), set())
        self.assertEqual([d.isoformat() for d, _ in got],
                         ["2026-12-09", "2026-12-08", "2026-12-07", "2026-12-06", "2026-12-05", "2026-12-04", "2026-12-03"])

    def test_refetch_two_newest_reuse_older(self):
        have = {"2026-12-09", "2026-12-08", "2026-12-07", "2026-12-05"}
        got = dict((d.isoformat(), f) for d, f in W.plan_days(date(2026, 12, 9), have))
        self.assertTrue(got["2026-12-09"] and got["2026-12-08"], "오늘·어제는 위키백과가 계속 고치니 매번 받는다")
        self.assertFalse(got["2026-12-07"] or got["2026-12-05"], "지난 날은 저장본")
        self.assertTrue(got["2026-12-06"] and got["2026-12-04"] and got["2026-12-03"], "저장본이 없는 날은 한 번 받는다")


class SourceName(unittest.TestCase):
    def test_templates_removed_from_source_name(self):
        _, _, src = W.plain("Something happens. [https://example.com/a (Dhaka Tribune {{small|in Bengali}})]")
        self.assertEqual(src, [["Dhaka Tribune", "https://example.com/a"]])


class Recent(unittest.TestCase):
    def test_two_newest_days_for_ai_input(self):
        news = {"days": [{"date": "2026-12-07", "items": [1]}, {"date": "2026-12-09", "items": [2]}, {"date": "2026-12-08", "items": [3]}]}
        self.assertEqual([d["date"] for d in W.recent(news)], ["2026-12-09", "2026-12-08"])
        self.assertEqual(W.recent({}), [])


class Batch(unittest.TestCase):
    def test_cap_keeps_order(self):
        todo = {f"k{i}": f"s{i}" for i in range(300)}
        got = TR.batch(todo)
        self.assertEqual(len(got), TR.TR_MAX)
        self.assertEqual(list(got)[:3], ["k0", "k1", "k2"])
        self.assertEqual(TR.batch({"a": "x"}), {"a": "x"})


if __name__ == "__main__":
    unittest.main()
