"""경제 일정 고정 목록(pulse/collect/econcal.py extra_items). 실행: python3 -m unittest discover -s pulse/test -p 'test_*.py'"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[2] / "scripts"))
sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "collect"))
import econcal as EC  # noqa: E402


def by_title(xs, word):
    return [x for x in xs if word in x["title"]]


class Fixed(unittest.TestCase):
    def test_central_banks_in_kst_with_summer_time(self):
        xs = EC.extra_items({"ecb": ["2026-12-17", "2027-06-10"], "boe": ["2027-02-04", "2027-06-17"], "boj": ["2026-12-18"]})
        ecb = by_title(xs, "유럽중앙은행")
        self.assertEqual([(x["date"], x["time"]) for x in ecb], [("2026-12-17", "22:15"), ("2027-06-10", "21:15")])
        self.assertTrue(all(x["country"] == "EU" and x["cat"] == "policy" and x["imp"] == 3 for x in ecb))
        boe = by_title(xs, "영국")
        self.assertEqual([(x["date"], x["time"]) for x in boe], [("2027-02-04", "21:00"), ("2027-06-17", "20:00")])
        boj = by_title(xs, "일본은행")
        self.assertEqual([(x["date"], x["time"], x["country"]) for x in boj], [("2026-12-18", "—", "JP")])

    def test_bok_and_us_market_holidays(self):
        self.assertEqual(by_title(EC.cb.fixed_items({"bok": [{"date": "2027-01-14", "time": "—"}]}), "금통위")[0]["date"], "2027-01-14")
        xs = EC.extra_items({"us_closed": [{"date": "2026-12-25", "name": "성탄절"}]})
        h = by_title(xs, "휴장")[0]
        self.assertEqual((h["date"], h["title"], h["cat"], h["imp"]), ("2026-12-25", "미국 증시 휴장(성탄절)", "market", 1))

    def test_korea_trade_on_first_of_month(self):
        xs = EC.extra_items({"kr_trade": {"from": "2026-12", "to": "2027-02"}})
        kr = by_title(xs, "수출입")
        self.assertEqual([(x["date"], x["time"], x["period"]) for x in kr],
                         [("2026-12-01", "09:00", "2026년 11월"), ("2027-01-01", "09:00", "2026년 12월"), ("2027-02-01", "09:00", "2027년 1월")])
        self.assertTrue(all(x["country"] == "KR" and x["imp"] == 2 for x in kr))


if __name__ == "__main__":
    unittest.main()


def series(**kw):
    # {"CUSR0000SA0": {"2026-10": 100.0, "2026-11": 100.4}} 꼴
    return kw


class Values(unittest.TestCase):
    S = series(CUSR0000SA0={"2026-09": 100.0, "2026-10": 100.3, "2026-11": 100.7},
               CUUR0000SA0={"2025-10": 97.0, "2025-11": 97.1, "2026-10": 100.6, "2026-11": 100.7},
               CES0000000001={"2026-09": 159071, "2026-10": 159215, "2026-11": 159209},
               LNS14000000={"2026-10": 4.1, "2026-11": 4.0},
               WPSFD4={"2026-09": 159.699, "2026-10": 160.254}, WPUFD4={"2025-10": 150.0, "2026-10": 159.75})

    def test_cpi_actual_and_previous(self):
        it = {"title": "미국 소비자물가(CPI)", "period": "2026년 11월"}
        EC.add_values([it], self.S)
        self.assertEqual(it["actual"], "전월비 0.4%·전년비 3.7%")
        self.assertEqual(it["prev"], "전월비 0.3%·전년비 3.7%")

    def test_ppi_not_out_yet_has_only_previous(self):
        it = {"title": "미국 생산자물가(PPI)", "period": "2026년 11월"}
        EC.add_values([it], self.S)
        self.assertNotIn("actual", it)
        self.assertEqual(it["prev"], "전월비 0.3%·전년비 6.5%")

    def test_jobs_change_in_people_and_unemployment(self):
        it = {"title": "미국 고용보고서(비농업 고용)", "period": "2026년 11월"}
        EC.add_values([it], self.S)
        self.assertEqual(it["actual"], "일자리 -6천 명·실업률 4.0%")
        self.assertEqual(it["prev"], "일자리 +14.4만 명·실업률 4.1%")

    def test_unknown_or_no_period_untouched(self):
        xs = [{"title": "미국 PCE 물가(개인소득·지출)", "period": "2026년 11월"}, {"title": "미국 소비자물가(CPI)"}]
        EC.add_values(xs, self.S)
        self.assertTrue(all("prev" not in x and "actual" not in x for x in xs))

    def test_parse_bls_response(self):
        r = {"status": "REQUEST_SUCCEEDED", "Results": {"series": [{"seriesID": "LNS14000000", "data": [
            {"year": "2026", "period": "M11", "value": "4.0"}, {"year": "2026", "period": "M13", "value": "4.1"}]}]}}
        self.assertEqual(EC.parse_bls(r), {"LNS14000000": {"2026-11": 4.0}})


class Census(unittest.TestCase):
    def test_period_from_listview_row(self):
        html = ("<tr><td>November 2026</td><td>A202612111000</td><td>Advance Monthly Sales for Retail and Food Services</td>"
                "<td>December 16, 2026</td><td>8:30 AM</td><td>November 2026</td><td>A202612160830</td></tr>")
        old = EC.cb.get
        EC.cb.get = lambda u, *a: html if u.endswith("listview.html") else None
        try:
            xs = EC.cb.census()
        finally:
            EC.cb.get = old
        self.assertEqual([(x["date"], x["time"], x["title"], x.get("period")) for x in xs], [("2026-12-16", "22:30", "미국 소매판매", "2026년 11월")])


class WaitingForValue(unittest.TestCase):
    """발표 직후에는 6시간을 기다리지 않고 결과 수치를 받으러 간다."""
    IT = [{"date": "2026-12-15", "time": "22:30", "title": "미국 생산자물가(PPI)", "period": "2026년 11월"}]

    def at(self, s):
        return EC.KST_DT(s)

    def test_due_after_release(self):
        self.assertTrue(EC.waiting(self.IT, self.at("2026-12-15T22:00"), self.at("2026-12-15T22:45")))

    def test_not_before_release_or_too_soon(self):
        self.assertFalse(EC.waiting(self.IT, self.at("2026-12-15T20:00"), self.at("2026-12-15T22:20")))
        self.assertFalse(EC.waiting(self.IT, self.at("2026-12-15T22:00"), self.at("2026-12-15T22:35")))

    def test_not_when_built_after_release_or_has_value(self):
        self.assertFalse(EC.waiting(self.IT, self.at("2026-12-15T22:50"), self.at("2026-12-15T23:30")))
        self.assertFalse(EC.waiting([dict(self.IT[0], actual="x")], self.at("2026-12-15T22:00"), self.at("2026-12-15T22:45")))

    def test_ignores_items_without_values(self):
        it = [{"date": "2026-12-16", "time": "22:30", "title": "미국 소매판매"}]
        self.assertFalse(EC.waiting(it, self.at("2026-12-16T22:00"), self.at("2026-12-16T23:00")))


class CarryPast(unittest.TestCase):
    """지난 7일 발표는 새 일정에 없어도 남겨 '최근 발표 결과'로 보인다."""

    def test_keeps_recent_past_not_in_new(self):
        from datetime import date
        old = [{"id": "a", "date": "2026-12-10", "title": "CPI"}, {"id": "b", "date": "2026-12-04", "title": "옛날"},
               {"id": "c", "date": "2026-12-12", "title": "겹침"}]
        new = [{"id": "c", "date": "2026-12-12", "title": "겹침", "x": 1}, {"id": "d", "date": "2026-12-20", "title": "앞"}]
        got = EC.carry_past(old, new, date(2026, 12, 13))
        self.assertEqual([x["id"] for x in got], ["a", "c", "d"])
        self.assertEqual(got[1].get("x"), 1)

    def test_same_event_with_changed_id_is_not_doubled(self):
        from datetime import date
        got = EC.carry_past([{"id": "old", "date": "2026-12-12", "title": "CPI"}], [{"id": "new", "date": "2026-12-12", "title": "CPI"}], date(2026, 12, 13))
        self.assertEqual([x["id"] for x in got], ["new"])

    def test_change_reads_plus_sign(self):
        self.assertEqual([x[0] for x in EC.change("취업자 +12.3만 명 · 실업률 4.2%", "취업자 -1.1만 명 · 실업률 4.1%")], ["취업자", "실업률"])
        self.assertEqual(EC.change("취업자 +12.3만 명", "취업자 -1.1만 명")[0][3], 1)

    def test_drops_future_from_old(self):
        from datetime import date
        got = EC.carry_past([{"id": "z", "date": "2026-12-20", "title": "취소됨"}], [], date(2026, 12, 13))
        self.assertEqual(got, [])


class EiaWeekly(unittest.TestCase):
    """미 에너지정보청 주간 석유 현황: 수요일 10:30(미 동부), 그 주 월~수가 휴일이면 목요일 11:00."""

    def test_wednesday_kst(self):
        from datetime import date
        xs = EC.eia_weekly(date(2026, 12, 13), 7, [])
        self.assertEqual([(x["date"], x["time"]) for x in xs], [("2026-12-17", "00:30")])  # 12.16(수) 10:30 EST
        self.assertEqual(xs[0]["title"], "미국 주간 원유 재고(EIA)")
        self.assertEqual(xs[0]["country"], "US")

    def test_holiday_week_moves_to_thursday(self):
        from datetime import date
        xs = EC.eia_weekly(date(2027, 1, 15), 7, ["2027-01-18"])  # 월요일 휴장 주
        self.assertEqual([(x["date"], x["time"]) for x in xs], [("2027-01-22", "01:00")])

    def test_summer_time(self):
        from datetime import date
        xs = EC.eia_weekly(date(2027, 6, 7), 7, [])
        self.assertEqual([(x["date"], x["time"]) for x in xs], [("2027-06-09", "23:30")])


class About(unittest.TestCase):
    """일정마다 '무엇을 재는지·누가 내는지' 한 줄(규칙, 판단·전망 없음)."""

    def test_known_titles_have_one_line(self):
        for t in ["미국 소비자물가(CPI)", "미국 생산자물가(PPI)", "미국 고용보고서(비농업 고용)", "미국 PCE 물가(개인소득·지출)",
                  "미국 소매판매", "FOMC 금리 결정", "FOMC 의사록 공개", "연준 베이지북", "유럽중앙은행 금리 결정", "영국 중앙은행 금리 결정",
                  "일본은행 금리 결정", "한국은행 금통위 기준금리 결정", "한국 수출입동향", "미국 주간 원유 재고(EIA)", "미국 주택 착공",
                  "미국 신규 주택 판매", "미국 내구재 주문", "미국 무역수지", "미국 GDP 속보치", "미국 증시 휴장(성탄절)"]:
            a = EC.about(t)
            self.assertTrue(a and 10 <= len(a) <= 90, (t, a))

    def test_no_forecast_words(self):
        for t in ["미국 소비자물가(CPI)", "FOMC 금리 결정", "미국 주간 원유 재고(EIA)"]:
            for w in ["오를", "내릴", "상승", "하락", "매수", "매도", "호재", "악재"]:
                self.assertNotIn(w, EC.about(t))

    def test_unknown_is_empty(self):
        self.assertEqual(EC.about("무슨 행사"), "")

    def test_add_about(self):
        xs = [{"title": "미국 소비자물가(CPI)"}, {"title": "무슨 행사"}]
        EC.add_about(xs)
        self.assertIn("about", xs[0])
        self.assertNotIn("about", xs[1])


class Change(unittest.TestCase):
    """결과가 나온 지표는 항목별로 이전 → 결과와 방향(값의 높낮이만, 좋고 나쁨 판단 없음)."""

    def test_pct_pairs(self):
        self.assertEqual(EC.change("전월비 -0.1%·전년비 3.7%", "전월비 0.2%·전년비 3.9%"),
                         [["전월비", "0.2%", "-0.1%", -1], ["전년비", "3.9%", "3.7%", -1]])

    def test_people_units(self):
        self.assertEqual(EC.change("일자리 12만 명·실업률 4.0%", "일자리 -6천 명·실업률 4.0%"),
                         [["일자리", "-6천 명", "12만 명", 1], ["실업률", "4.0%", "4.0%", 0]])

    def test_missing_or_unmatched(self):
        self.assertEqual(EC.change("", "전월비 0.2%"), [])
        self.assertEqual(EC.change("전월비 0.2%", None), [])
        self.assertEqual(EC.change("전년비 3.0%", "전월비 0.2%"), [])

    def test_add_change(self):
        xs = [{"actual": "전월비 0.4%", "prev": "전월비 0.2%"}, {"prev": "전월비 0.2%"}]
        EC.add_change(xs)
        self.assertEqual(xs[0]["chg"], [["전월비", "0.2%", "0.4%", 1]])
        self.assertNotIn("chg", xs[1])
