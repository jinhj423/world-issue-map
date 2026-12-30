"""지난 주 주간 리포트 소급 작성(backfill.py). 실행: python3 -m unittest discover -s pulse/test -p 'test_*.py'"""
import sys
import unittest
from datetime import datetime
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "collect"))
import backfill as BF  # noqa: E402
import collect as CO  # noqa: E402
import translate as TR  # noqa: E402

FIPS = {iso: f for f, iso in CO.F2I.items()}


def row(isos, url="https://news.example.com/a/1", title="", prim=None):
    loc = ";".join(f"1#{i}#{FIPS[i]}#{FIPS[i]}#0#0#{FIPS[i]}" for i in isos)
    loc2 = ";".join(f"1#{i}#{FIPS[i]}#{FIPS[i]}##0#0#{FIPS[i]}#{0 if i == (prim or isos[0]) else 50}" for i in isos)
    r = [""] * 27
    r[3], r[4], r[9], r[10] = "example.com", url, loc, loc2
    r[26] = f"<PAGE_TITLE>{title}</PAGE_TITLE>" if title else ""
    return r


class Day(unittest.TestCase):
    def test_stamps_cover_kst_day(self):
        s = BF.stamps("2026-11-16")
        self.assertEqual(len(s), 96)
        self.assertEqual(s[0], "20261115150000")
        self.assertEqual(s[-1], "20261116144500")

    def test_scan_counts_every_country_and_samples_titles(self):
        acc = {"n": {}, "t": {}}
        rows = [row(["KR", "US"], title="Korea and US hold talks on tariffs today", prim="KR"),
                row(["KR"], title="Second Korea headline about the economy"),
                row(["KR"], title="Third Korea headline should be cut per file"),
                row(["KR"], url="https://x.com/tag/korea", title="Tag page title that is long enough"),
                row(["US"], title="short")]
        BF.scan(rows, "20261115150000", acc)
        self.assertEqual(acc["n"], {"KR": 4, "US": 2})
        self.assertEqual(len(acc["t"]["2026111515"]["KR"]), 2, "파일마다 나라별 2개")
        self.assertNotIn("US", acc["t"]["2026111515"], "짧은 제목은 버림")

    def test_pick_titles_spreads_over_hours(self):
        by = {"2026111515": {"KR": ["a1 xxxxxxxxxx", "a2 xxxxxxxxxx"]}, "2026111614": {"KR": ["b1 xxxxxxxxxx", "b2 xxxxxxxxxx"]}}
        self.assertEqual(BF.pick_titles(by, "KR", 3), ["b1 xxxxxxxxxx", "a1 xxxxxxxxxx", "b2 xxxxxxxxxx"])

    def test_full_needs_90_files_each(self):
        self.assertTrue(BF.full({"files": {"en": 96, "tr": 90}}))
        self.assertFalse(BF.full({"files": {"en": 96, "tr": 80}}))


class Surge(unittest.TestCase):
    def test_surge_against_median_share(self):
        counts = {f"2026-11-{d:02d}": {"US": 1000, "SD": 10} for d in range(9, 16)}
        counts["2026-11-16"] = {"US": 1000, "SD": 200}
        got = BF.surge_of(counts, "2026-11-16")
        self.assertEqual(got[0][0], "SD")
        self.assertGreater(got[0][1], 1.6)
        self.assertEqual(got[0][2], 200)
        self.assertEqual(BF.surge_of({"2026-11-16": {"SD": 500}}, "2026-11-16"), [], "평소 날 3일 미만이면 없음")


class Merge(unittest.TestCase):
    def test_merge_adds_only_missing_weeks(self):
        live = {"v": 1, "weeks": {"2026-12-07": {"title": "live"}}, "try": {}}
        back = {"weeks": {"2026-12-07": {"title": "back"}, "2026-11-30": {"title": "b30"}}}
        w, added = BF.merge(live, back)
        self.assertEqual(added, ["2026-11-30"])
        self.assertEqual(w["weeks"]["2026-12-07"]["title"], "live", "이미 있는 주는 그대로")
        self.assertEqual(list(w["weeks"]), ["2026-11-30", "2026-12-07"])
        self.assertEqual(w["try"], {})

    def test_merge_replaces_thin_backfilled_week(self):
        live = {"v": 1, "weeks": {"2026-03-30": {"title": "thin", "bf": "2026-12-19", "cw": {"US": "a"}},
                                  "2026-12-07": {"title": "live", "cw": {}}}}
        back = {"weeks": {"2026-03-30": {"title": "full", "bf": "2026-12-20", "cw": {"US": "a", "KR": "b"}},
                          "2026-12-07": {"title": "back", "cw": {"US": "a", "KR": "b"}}}}
        w, added = BF.merge(live, back)
        self.assertEqual(added, ["2026-03-30"])
        self.assertEqual(w["weeks"]["2026-03-30"]["title"], "full", "소급본이 더 풍부하면 소급본끼리는 바꾼다")
        self.assertEqual(w["weeks"]["2026-12-07"]["title"], "live", "실시간으로 쓴 주는 그대로")


class Report(unittest.TestCase):
    def setUp(self):
        self.orig = TR.ask
        self.calls = []

        def fake(prompt, payload):
            self.calls.append(prompt[:20])
            if "나라마다 지금 무엇이" in prompt:
                return {iso: {"s": f"{iso} 관련 보도가 이어졌습니다 오늘", "pts": [], "k": ["회담"]} for iso in payload}
            if "오늘 세계에서" in prompt:
                return {"items": [{"t": "한국과 미국이 관세 회담을 열었습니다.", "c": ["KR", "US"], "k": "외교"}]}
            if "주간 리포트" in prompt:
                return {"title": "관세 회담의 한 주", "lead": "한국과 미국의 관세 회담이 한 주 내내 이어졌습니다.",
                        "issues": [{"h": "관세 회담", "t": "한국과 미국이 관세 회담을 이어 갔습니다.", "c": ["KR", "US"], "k": "외교"}]}
            if "나라마다 한 주의 흐름" in prompt:
                return {iso: "한 주 동안 관세 회담 보도가 이어졌고 주말까지 계속됐습니다." for iso in payload}
            return {k: "수단 내전" for k in payload}
        TR.ask = fake

    def tearDown(self):
        TR.ask = self.orig

    def day(self, d, files=96):
        t = {"2026111600": {iso: [f"{iso} headline number {i} about talks" for i in range(4)] for iso in ("KR", "US")}}
        t["2026111601"] = {iso: [f"{iso} later headline {i} on tariffs" for i in range(4)] for iso in ("KR", "US")}
        return {"d": d, "n": {"KR": 300, "US": 900}, "t": t, "files": {"en": files, "tr": files}}

    def test_week_report_from_backfilled_days(self):
        dates = BF.R.week_dates("2026-11-16")
        days = {d: self.day(d) for d in dates}
        counts = {d: j["n"] for d, j in days.items()}
        wk = {dates[0]: [{"text": "Fighting continues in Sudan.", "c": ["SD"], "wt": "Sudanese civil war (2023–present)"}]}
        e = BF.week_report("2026-11-16", days, counts, wk, {}, datetime(2026, 12, 14, 22, 0, tzinfo=CO.KST))
        self.assertEqual(e["title"], "관세 회담의 한 주")
        self.assertEqual(e["days"], 7)
        self.assertEqual(e["bf"], "2026-12-14")
        self.assertEqual(e["stats"]["top"][0][:2], ["US", 6300])
        self.assertEqual(e["stats"]["stories"][0][1], "수단 내전", "이슈 이름은 한국어로")
        self.assertIn("KR", e["cw"])
        self.assertNotIn("headline", str(e), "기사 제목은 결과에 남기지 않는다")

    def test_week_skipped_when_days_missing(self):
        dates = BF.R.week_dates("2026-11-16")
        days = {d: self.day(d, 96 if i < 3 else 40) for i, d in enumerate(dates)}
        self.assertIsNone(BF.week_report("2026-11-16", days, {}, {}, {}, datetime(2026, 12, 14, tzinfo=CO.KST)))
        self.assertEqual(self.calls, [], "자료가 모자라면 AI를 부르지 않는다")


class SlimTest(unittest.TestCase):
    def test_slim_keeps_country_text_only_for_latest_week(self):
        w = {"v": 1, "weeks": {k: {"start": k, "title": k, "cw": {"KR": "문단"}} for k in ("2025-01-06", "2026-12-14", "2026-12-21")}}
        s = BF.R.slim(w)
        self.assertEqual(sorted(s["weeks"]), sorted(w["weeks"]))
        self.assertEqual([k for k, v in s["weeks"].items() if v.get("cw")], ["2026-12-21"])
        self.assertIn("cw", w["weeks"]["2025-01-06"], "원본은 그대로 둔다")

    def test_two_years_of_backfill_survive(self):
        from datetime import date, timedelta
        ks = [(date(2024, 12, 30) + timedelta(days=7 * i)).isoformat() for i in range(120)]
        w, _ = BF.merge({"v": 1, "weeks": {k: {} for k in ks[52:]}}, {"weeks": {k: {"bf": "x"} for k in ks[:52]}})
        self.assertEqual(sorted(w["weeks"]), ks, "소급한 주가 보관 한도에 밀려 지워지지 않는다")


if __name__ == "__main__":
    unittest.main()
