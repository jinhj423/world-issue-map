"""최근 7일 흐름 자료(weekly.py) 검사. 실행: python3 -m unittest discover -s pulse/test -p 'test_*.py'"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "collect"))
import weekly as W  # noqa: E402

DAYS = ["2026-12-01", "2026-12-02", "2026-12-03", "2026-12-04"]
# 날마다 전체 뿌리 사건 기사 1000건. KR 회담은 평소 10건(1%)인데 12-04에 40건, 시위는 늘 20건.
ED = {d: {"KR": {"talks": 10, "protest": 20, "fight": 3}} for d in DAYS[:3]}
ED["2026-12-04"] = {"KR": {"talks": 40, "protest": 20, "fight": 3, "deal": 6}}
EGD = {d: 1000 for d in DAYS}


class DayEvents(unittest.TestCase):
    def test_lifted_event_first_with_ratio(self):
        ev = W.day_events(ED, EGD, "KR", "2026-12-04", DAYS[:3])
        self.assertEqual(ev[0][:2], ["talks", 40])
        self.assertEqual(ev[0][2], 4.0)
        self.assertEqual(ev[1][:3], ["protest", 20, 1.0])

    def test_small_counts_dropped_and_new_event_has_no_ratio(self):
        ev = W.day_events(ED, EGD, "KR", "2026-12-04", DAYS[:3])
        names = [e[0] for e in ev]
        self.assertNotIn("fight", names)          # 5건 미만은 뺀다
        self.assertIn(["deal", 6, None], ev)        # 평소엔 없던 묶음은 배수 없음

    def test_top_three_and_missing_day(self):
        self.assertLessEqual(len(W.day_events(ED, EGD, "KR", "2026-12-04", DAYS[:3])), 3)
        self.assertEqual(W.day_events(ED, EGD, "KR", "2026-11-01", DAYS[:3]), [])
        self.assertEqual(W.day_events(ED, EGD, "US", "2026-12-04", DAYS[:3]), [])

    def test_lifted_small_event_before_big_usual_event(self):
        # 늘 많은 '방문·회담'(평소와 같음)보다, 적어도 그날 크게 늘어난 묶음이 앞에 와야 날짜별 차이가 보인다
        ed = {d: {"KR": {"visit": 900, "ban": 10}} for d in DAYS[:3]}
        ed["2026-12-04"] = {"KR": {"visit": 900, "ban": 80}}
        ev = W.day_events(ed, EGD, "KR", "2026-12-04", DAYS[:3])
        self.assertEqual([e[0] for e in ev], ["ban", "visit"])

    def test_no_ratio_without_three_base_days(self):
        ev = W.day_events(ED, EGD, "KR", "2026-12-04", DAYS[:2])
        self.assertTrue(all(e[2] is None for e in ev))


class Hist(unittest.TestCase):
    def test_merge_same_day_and_keep_latest(self):
        h = W.update_hist(None, {"KR": {"s": "아침 요약", "k": ["a"], "pts": ["x"]}, "US": {"s": "미국", "k": []}}, "2026-12-09")
        h = W.update_hist(h, {"KR": {"s": "저녁 요약", "k": ["b"]}}, "2026-12-09")
        self.assertEqual(h["days"]["2026-12-09"]["KR"], {"s": "저녁 요약", "k": ["b"]})
        self.assertEqual(h["days"]["2026-12-09"]["US"]["s"], "미국")   # 이번에 못 쓴 나라는 그날 앞선 요약을 남긴다

    def test_keeps_last_days_only(self):
        h = None
        for i in range(1, 11):
            h = W.update_hist(h, {"KR": {"s": f"{i}일 요약", "k": []}}, f"2026-12-{i:02d}")
        self.assertEqual(sorted(h["days"]), [f"2026-12-{i:02d}" for i in range(3, 11)])
        self.assertEqual(h["v"], 1)


if __name__ == "__main__":
    unittest.main()


class Days(unittest.TestCase):
    ENTRY = {"items": [{"t": "브리핑", "c": ["KR"], "k": "외교"}], "top": [["US", 90, 1.1, 20000]], "surge": [["KR", 1.8, 900]],
             "n": 250000, "at": "2026-12-09T21:54+09:00", "asof": "2026-12-09T21:00+09:00"}

    def test_replace_same_day_and_keep(self):
        d = W.update_days(None, "2026-12-09", self.ENTRY)
        d = W.update_days(d, "2026-12-09", {**self.ENTRY, "n": 1})
        self.assertEqual(d["days"]["2026-12-09"]["n"], 1)
        for i in range(1, 6):
            d = W.update_days(d, f"2027-01-0{i}", self.ENTRY, keep=3)
        self.assertEqual(sorted(d["days"]), ["2027-01-03", "2027-01-04", "2027-01-05"])

    def test_skip_empty_items(self):
        d = W.update_days({"v": 1, "days": {"2026-12-08": self.ENTRY}}, "2026-12-09", {**self.ENTRY, "items": []})
        self.assertEqual(sorted(d["days"]), ["2026-12-08"])

    def test_entry_from_pulse(self):
        p = {"asof": "2026-12-09T21:00+09:00", "global": {"n": 5},
             "rank": {"general": ["US", "KR"], "surge": ["KR"]},
             "countries": {"US": {"g": 90, "r": 1.1, "n": 20000}, "KR": {"g": 60, "r": 1.8, "n": 900}}}
        e = W.day_entry({"at": "2026-12-09T21:54+09:00", "world": {"items": self.ENTRY["items"]}}, p)
        self.assertEqual(e["top"], [["US", 90, 1.1, 20000], ["KR", 60, 1.8, 900]])
        self.assertEqual(e["surge"], [["KR", 1.8, 900]])
        self.assertEqual((e["n"], e["at"], e["asof"]), (5, "2026-12-09T21:54+09:00", "2026-12-09T21:00+09:00"))
