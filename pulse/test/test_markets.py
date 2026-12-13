"""투자자판 공식 지표 한 줄(collect/markets.py): 미 재무부 국채 금리 + ECB 기준 환율. 실행: python3 -m unittest discover -s pulse/test -p 'test_*.py'"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "collect"))
import markets as M  # noqa: E402

UST = """<feed><entry><content type="application/xml"><m:properties>
<d:Id m:type="Edm.Int32">1</d:Id><d:NEW_DATE m:type="Edm.DateTime">2026-12-10T00:00:00</d:NEW_DATE>
<d:BC_2YEAR m:type="Edm.Double">3.95</d:BC_2YEAR><d:BC_10YEAR m:type="Edm.Double">4.23</d:BC_10YEAR></m:properties></content></entry>
<entry><content type="application/xml"><m:properties><d:NEW_DATE m:type="Edm.DateTime">2026-12-11T00:00:00</d:NEW_DATE>
<d:BC_2YEAR m:type="Edm.Double">3.98</d:BC_2YEAR><d:BC_10YEAR m:type="Edm.Double">4.21</d:BC_10YEAR></m:properties></content></entry></feed>"""
ECB = """<gesmes:Envelope><Cube>
<Cube time="2026-12-11"><Cube currency="USD" rate="1.0523"/><Cube currency="JPY" rate="162.31"/><Cube currency="KRW" rate="1523.4"/></Cube>
<Cube time="2026-12-10"><Cube currency="USD" rate="1.0501"/><Cube currency="JPY" rate="162.80"/><Cube currency="KRW" rate="1519.0"/></Cube>
</Cube></gesmes:Envelope>"""


class Parse(unittest.TestCase):
    def test_treasury_latest_two_days(self):
        self.assertEqual(M.parse_treasury(UST), [("2026-12-10", 3.95, 4.23), ("2026-12-11", 3.98, 4.21)])

    def test_ecb_rates_by_day(self):
        got = M.parse_ecb(ECB)
        self.assertEqual(got[0], ("2026-12-11", {"USD": 1.0523, "JPY": 162.31, "KRW": 1523.4}))
        self.assertEqual(len(got), 2)

    def test_build_with_previous_values(self):
        m = M.build(M.parse_treasury(UST), M.parse_ecb(ECB))
        m["ust"].pop("h"), m["fx"].pop("h")
        self.assertEqual(m["ust"], {"d": "2026-12-11", "y2": 3.98, "y10": 4.21, "p2": 3.95, "p10": 4.23})
        self.assertEqual(m["fx"], {"d": "2026-12-11", "r": {"USD": 1.0523, "JPY": 162.31, "KRW": 1523.4},
                                   "p": {"USD": 1.0501, "JPY": 162.8, "KRW": 1519.0}})

    def test_build_tolerates_missing_source(self):
        m = M.build([], M.parse_ecb(ECB))
        self.assertNotIn("ust", m)
        self.assertIn("fx", m)
        self.assertEqual(M.build([], []), {})


if __name__ == "__main__":
    unittest.main()


def ecos(rows):
    import json
    return json.dumps({"StatisticSearch": {"list_total_count": len(rows), "row": [
        {"STAT_CODE": "X", "ITEM_CODE1": "0", "UNIT_NAME": "u", "TIME": t, "DATA_VALUE": v} for t, v in rows]}})


class Ecos(unittest.TestCase):
    def test_parse_rows_in_time_order(self):
        self.assertEqual(M.parse_ecos(ecos([("20261202", "1335.1"), ("20261201", "1333.7")])),
                         [("20261201", 1333.7), ("20261202", 1335.1)])

    def test_parse_error_or_empty(self):
        self.assertEqual(M.parse_ecos('{"RESULT":{"CODE":"INFO-200","MESSAGE":"해당하는 데이터가 없습니다."}}'), [])
        self.assertEqual(M.parse_ecos('{"StatisticSearch":{"row":[{"TIME":"202601","DATA_VALUE":""}]}}'), [])

    def test_parse_raises_on_key_error(self):
        with self.assertRaises(ValueError):
            M.parse_ecos('{"RESULT":{"CODE":"INFO-100","MESSAGE":"인증키가 유효하지 않습니다."}}')

    def test_build_kr(self):
        fx = [("20261210", 1340.0), ("20261211", 1338.5)]
        rate = [("202610", 2.5), ("202611", 2.5), ("202612", 2.25)]
        cpi = [(f"2025{m:02d}", 100 + m) for m in range(1, 13)] + [("202601", 103.0), ("202602", 104.0)]
        k = M.build_kr(fx, rate, cpi)
        k["fx"].pop("h"), k["cpi"].pop("h")
        self.assertEqual(k["fx"], {"d": "2026-12-11", "v": 1338.5, "p": 1340.0})
        self.assertEqual(k["rate"], {"d": "2026-12", "v": 2.25, "p": 2.5})
        # 2026-02 104 / 2025-02 102 = +1.96%, 2026-01 103 / 2025-01 101 = +1.98%
        self.assertEqual(k["cpi"], {"d": "2026-02", "yoy": 1.96, "p": 1.98})

    def test_build_kr_partial(self):
        self.assertEqual(M.build_kr([], [], []), {})
        k = M.build_kr([("20261211", 1338.5)], [], [("202602", 104.0)])
        k["fx"].pop("h")
        self.assertEqual(k, {"fx": {"d": "2026-12-11", "v": 1338.5, "p": None}})

    def test_fetch_kr_without_key_does_nothing(self):
        self.assertEqual(M.fetch_kr("", M.date(2026, 12, 13)), {})


class History(unittest.TestCase):
    """지표 흐름 그래프용 최근 값(2026-12-13 회차 2): 국채 금리·ECB 환율 최근 65일, 원/달러 90일, 한국 물가 전년 대비 13개월."""

    def test_ust_history(self):
        ust = [(f"2026-10-{d:02d}", 3.5 + d / 100, 4.0 + d / 100) for d in range(1, 31)] + [("2026-12-11", 3.98, 4.21)]
        h = M.build(ust, [])["ust"]["h"]
        self.assertEqual(h[-1], ["2026-12-11", 3.98, 4.21])
        self.assertEqual(len(h), 31)
        long = [(f"2026-{m:02d}-{d:02d}", 3.0, 4.0) for m in range(1, 13) for d in range(1, 28)]
        self.assertEqual(len(M.build(long, [])["ust"]["h"]), 65)

    def test_fx_history_is_ecb_values_unchanged(self):
        h = M.build([], M.parse_ecb(ECB))["fx"]["h"]
        self.assertEqual(h, [["2026-12-10", 1.0501, 162.8, 1519.0], ["2026-12-11", 1.0523, 162.31, 1523.4]])

    def test_kr_history(self):
        fx = [(f"202609{d:02d}", 1300.0 + d) for d in range(1, 31)] + [(f"2026120{d}", 1330.0 + d) for d in range(1, 9)]
        cpi = [(f"2024{m:02d}", 100.0) for m in range(1, 13)] + [(f"2025{m:02d}", 100.0 + m) for m in range(1, 13)] + [(f"2026{m:02d}", 103.0 + m) for m in range(1, 12)]
        k = M.build_kr(fx, [], cpi)
        self.assertEqual(k["fx"]["h"][-1], ["2026-12-08", 1338.0])
        self.assertEqual(len(k["fx"]["h"]), 38)
        self.assertEqual(len(k["cpi"]["h"]), 13)
        self.assertEqual(k["cpi"]["h"][-1][0], "2026-11")
        self.assertEqual(k["cpi"]["h"][-1][1], k["cpi"]["yoy"])


CURVE = """<feed>""" + "".join(f"""<entry><content type="application/xml"><m:properties>
<d:NEW_DATE m:type="Edm.DateTime">2026-11-{d:02d}T00:00:00</d:NEW_DATE><d:BC_3MONTH m:type="Edm.Double">4.{d:02d}</d:BC_3MONTH>
<d:BC_2YEAR m:type="Edm.Double">3.9</d:BC_2YEAR><d:BC_5YEAR m:type="Edm.Double">4.0</d:BC_5YEAR>
<d:BC_10YEAR m:type="Edm.Double">4.2</d:BC_10YEAR><d:BC_30YEAR m:type="Edm.Double">4.6</d:BC_30YEAR></m:properties></content></entry>""" for d in range(1, 29)) + "</feed>"


class Curve(unittest.TestCase):
    """수익률 곡선(3개월·2년·5년·10년·30년): 가장 최근 날과 약 한 달(21영업일) 전."""

    def test_parse_curve(self):
        c = M.parse_curve(CURVE)
        self.assertEqual(c[-1], ("2026-11-28", [4.28, 3.9, 4.0, 4.2, 4.6]))
        self.assertEqual(len(c), 28)

    def test_curve_today_and_month_ago(self):
        cv = M.curve_pair(M.parse_curve(CURVE))
        self.assertEqual(cv, {"d": "2026-11-28", "v": [4.28, 3.9, 4.0, 4.2, 4.6], "pd": "2026-11-07", "pv": [4.07, 3.9, 4.0, 4.2, 4.6]})

    def test_curve_missing_tenor_is_skipped(self):
        bad = CURVE.replace('<d:BC_30YEAR m:type="Edm.Double">4.6</d:BC_30YEAR>', "", 1)
        self.assertEqual(len(M.parse_curve(bad)), 27)
        self.assertIsNone(M.curve_pair([]))


REAL = """<feed><entry><content type="application/xml"><m:properties><d:NEW_DATE m:type="Edm.DateTime">2026-12-10T00:00:00</d:NEW_DATE>
<d:TC_5YEAR m:type="Edm.Double">1.6</d:TC_5YEAR><d:TC_10YEAR m:type="Edm.Double">1.85</d:TC_10YEAR></m:properties></content></entry>
<entry><content type="application/xml"><m:properties><d:NEW_DATE m:type="Edm.DateTime">2026-12-11T00:00:00</d:NEW_DATE>
<d:TC_5YEAR m:type="Edm.Double">1.62</d:TC_5YEAR><d:TC_10YEAR m:type="Edm.Double">1.8</d:TC_10YEAR></m:properties></content></entry>
<entry><content type="application/xml"><m:properties><d:NEW_DATE m:type="Edm.DateTime">2026-12-09T00:00:00</d:NEW_DATE>
<d:TC_5YEAR m:type="Edm.Double">1.6</d:TC_5YEAR></m:properties></content></entry></feed>"""


class Real(unittest.TestCase):
    """미 국채 실질금리 10년(재무부 Real Yield Curve)과 기대 인플레이션(10년 국채 − 실질 10년, 같은 날 값으로 계산)."""

    def test_parse_real(self):
        self.assertEqual(M.parse_real(REAL), [("2026-12-10", 1.85), ("2026-12-11", 1.8)])

    def test_build_real_and_breakeven_same_day_only(self):
        ust = M.parse_treasury(UST) + [("2026-12-08", 3.9, 4.3)]
        r = M.build(sorted(ust), [], None, M.parse_real(REAL))["real"]
        self.assertEqual(r["d"], "2026-12-11")
        self.assertEqual((r["v"], r["p"]), (1.8, 1.85))
        self.assertEqual(r["be"], 2.41)  # 4.21 − 1.80
        self.assertEqual(r["h"], [["2026-12-10", 1.85, 2.38], ["2026-12-11", 1.8, 2.41]])  # 12.08은 실질금리가 없어 뺀다

    def test_build_without_real(self):
        self.assertNotIn("real", M.build(M.parse_treasury(UST), [], None, []))
        self.assertNotIn("real", M.build([], [], None, M.parse_real(REAL)))  # 명목 금리가 없으면 기대 인플레 계산 못 함


EFFR = """{ "refRates": [ { "effectiveDate": "2026-12-10", "type": "EFFR" ,"percentRate": 4.14 ,"targetRateFrom": 4.00 ,"targetRateTo": 4.25 },
{ "effectiveDate": "2026-12-09", "type": "EFFR" ,"percentRate": 3.89 ,"targetRateFrom": 3.75 ,"targetRateTo": 4.00 },
{ "effectiveDate": "2026-12-08", "type": "EFFR" ,"percentRate": 3.88 ,"targetRateFrom": 3.75 ,"targetRateTo": 4.00 } ] }"""


class Fed(unittest.TestCase):
    """미 연준 기준금리 목표 범위·실효 연방기금금리(뉴욕 연준 Reference Rates API — 이용 약관 표기 조건)."""

    def test_parse_fed_latest_and_last_change(self):
        f = M.parse_fed(EFFR)
        self.assertEqual(f, {"d": "2026-12-10", "lo": 4.0, "hi": 4.25, "effr": 4.14, "chg": 0.25, "cd": "2026-12-10"})

    def test_parse_fed_no_change_in_window(self):
        f = M.parse_fed(EFFR.replace('"targetRateFrom": 4.00 ,"targetRateTo": 4.25', '"targetRateFrom": 3.75 ,"targetRateTo": 4.00'))
        self.assertEqual((f["lo"], f["hi"], f["chg"], f["cd"]), (3.75, 4.0, 0, None))

    def test_parse_fed_bad(self):
        self.assertIsNone(M.parse_fed('{"refRates": []}'))
        self.assertIsNone(M.parse_fed("not json"))


DFR = """KEY,FREQ,REF_AREA,TIME_PERIOD,OBS_VALUE,OBS_STATUS
FM.D.U2.EUR.4F.KR.DFR.LEV,D,U2,2026-06-16,2.0,A
FM.D.U2.EUR.4F.KR.DFR.LEV,D,U2,2026-06-17,2.25,A
FM.D.U2.EUR.4F.KR.DFR.LEV,D,U2,2026-09-15,2.25,A
FM.D.U2.EUR.4F.KR.DFR.LEV,D,U2,2026-09-16,2.5,A
FM.D.U2.EUR.4F.KR.DFR.LEV,D,U2,2026-12-11,2.5,A
"""


class EcbRate(unittest.TestCase):
    """ECB 예금금리(Deposit facility rate, ECB Data Portal — 'ECB 통계' 출처 표기, 값 그대로)."""

    def test_parse_dfr(self):
        self.assertEqual(M.parse_dfr(DFR), {"d": "2026-12-11", "v": 2.5, "chg": 0.25, "cd": "2026-09-16"})

    def test_parse_dfr_bad(self):
        self.assertIsNone(M.parse_dfr("KEY,FREQ\n"))
        self.assertIsNone(M.parse_dfr(""))


BOE = """DATE,IUDBEDR
05 Nov 2026,3.75
06 Nov 2026,3.75
17 Dec 2026,3.75
18 Dec 2026,3.5
19 Dec 2026,3.5
"""


class BoeRate(unittest.TestCase):
    """영국 기준금리(Bank Rate, 영란은행 데이터베이스 IUDBEDR — Open Government Licence v3.0)."""

    def test_parse_boe(self):
        self.assertEqual(M.parse_boe(BOE), {"d": "2026-12-19", "v": 3.5, "chg": -0.25, "cd": "2026-12-18"})

    def test_parse_boe_bad(self):
        self.assertIsNone(M.parse_boe("<html>error</html>"))
        self.assertIsNone(M.parse_boe("DATE,IUDBEDR\n"))
