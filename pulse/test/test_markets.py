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
