"""주간 리포트(report.py)와 나라별 날짜 기사 수(counts). 실행: python3 -m unittest discover -s pulse/test -p 'test_*.py'"""
import sys
import unittest
from datetime import date
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "collect"))
import report as R  # noqa: E402
import weekly as WK  # noqa: E402

WEEK = ["2026-12-07", "2026-12-08", "2026-12-09", "2026-12-10", "2026-12-11", "2026-12-12", "2026-12-13"]


class Counts(unittest.TestCase):
    def test_update_counts_overwrites_window_keeps_older(self):
        old = {"days": {"2026-11-01": {"KR": 5}, "2026-12-08": {"KR": 1}}}
        got = WK.update_counts(old, ["2026-12-08", "2026-12-09"], {"KR": {"s": [10, 20]}, "US": {"s": [30, 40]}, "XX": {}})
        self.assertEqual(got["days"]["2026-12-08"], {"KR": 10, "US": 30})
        self.assertEqual(got["days"]["2026-12-09"], {"KR": 20, "US": 40})
        self.assertIn("2026-11-01", got["days"])
        self.assertEqual(len(WK.update_counts(old, ["2026-12-09"], {}, keep=1)["days"]), 1)


class Due(unittest.TestCase):
    def test_monday_and_due_week(self):
        self.assertEqual(R.monday(date(2026, 12, 13)), date(2026, 12, 7))
        self.assertEqual(R.monday(date(2026, 12, 14)), date(2026, 12, 14))
        avail = WEEK[2:]  # 12-09부터 기록(5일)
        self.assertEqual(R.due_week(date(2026, 12, 14), avail, set()), "2026-12-07")
        self.assertIsNone(R.due_week(date(2026, 12, 14), avail, {"2026-12-07"}), "이미 썼으면 없음")
        self.assertIsNone(R.due_week(date(2026, 12, 14), WEEK[4:], set()), "기록이 4일 미만이면 건너뜀")
        self.assertIsNone(R.due_week(date(2026, 12, 13), avail, set()), "일요일엔 아직 이번 주")


class Stats(unittest.TestCase):
    def setUp(self):
        self.counts = {"days": {d: {"US": 100, "KR": 10 + i, "SD": 5 * i} for i, d in enumerate(WEEK)}
                       | {"2026-12-0" + str(i): {"US": 100, "KR": 10, "SD": 1} for i in range(1, 7)}}
        self.days = {"days": {d: {"surge": [["SD", 2.5, 300]] if i > 3 else [["KR", 1.7, 120]]} for i, d in enumerate(WEEK)}}
        self.stories = {"s": {"Sudanese civil war (2023–present)": {"k": "수단 내전", "i": [{"d": d, "t": "x"} for d in WEEK[:5]] + [{"d": "2026-12-01", "t": "y"}]},
                              "Gaza war": {"k": "가자 전쟁", "i": [{"d": "2026-12-12", "t": "z"}]}}}

    def test_stats(self):
        s = R.stats("2026-12-07", self.counts, self.days, self.stories)
        self.assertEqual(s["dates"], WEEK)
        self.assertEqual(s["top"][0][:2], ["US", 700])
        self.assertEqual(s["top"][0][2], 1.0, "지난주 대비: 하루 평균끼리(지난주는 6일치)")
        sd = next(x for x in s["top"] if x[0] == "SD")
        self.assertEqual(sd[1], 105)
        self.assertEqual(sd[2], 15.0, "하루 평균 15건 / 지난주 1건")
        self.assertEqual(s["surge"][0], ["SD", 3, 2.5], "늘어난 배수를 날마다 더한 값이 큰 순(SD 7.5 > KR 6.8)")
        self.assertEqual(s["stories"][0], ["Sudanese civil war (2023–present)", "수단 내전", 5])


class Clean(unittest.TestCase):
    NAMES = {"SD": "수단", "US": "미국"}

    def test_clean_report(self):
        got = {"title": "  수단 내전이 격화한 한 주 ", "lead": "수단에서 교전이 이어졌습니다. 미국은 제재를 예고했습니다.",
               "issues": [{"h": "수단 교전", "t": "수단 다르푸르에서 교전이 이어졌다는 보도가 나왔습니다.", "c": ["SD", "US", "ZZ"], "k": "분쟁·안보"},
                          {"h": "", "t": "제목 없음"}, {"h": "엉뚱한 분야", "t": "미국 증시 이야기입니다.", "c": ["US"], "k": "농구"}] + [{"h": f"이슈 {i}", "t": "문장입니다. 충분히 깁니다."} for i in range(6)]}
        r = R.clean_report(got, self.NAMES)
        self.assertEqual(r["title"], "수단 내전이 격화한 한 주")
        self.assertEqual(len(r["issues"]), 5)
        self.assertEqual(r["issues"][0]["c"], ["SD"], "본문에 이름이 나오는 나라만")
        self.assertNotIn("k", r["issues"][1])
        self.assertIsNone(R.clean_report({"title": "", "lead": "x"}, self.NAMES))

    def test_clean_country_weekly(self):
        got = {"SD": "  수단에서는 한 주 내내 교전 보도가 이어졌고, 휴전 협상 소식도 나왔습니다. ", "US": "짧음", "ZZ": "모르는 나라입니다 충분히 긴 문장"}
        self.assertEqual(R.clean_cw(got, ["SD", "US"]), {"SD": "수단에서는 한 주 내내 교전 보도가 이어졌고, 휴전 협상 소식도 나왔습니다."})


if __name__ == "__main__":
    unittest.main()
