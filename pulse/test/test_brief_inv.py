"""투자자판 '시장에 닿는 이슈' 검사(brief.py inv_items). 실행: python3 -m unittest discover -s pulse/test -p 'test_*.py'"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "collect"))
import brief as BR  # noqa: E402

NAMES = {"IR": "이란", "US": "미국", "CN": "중국"}
CAL = {"c1": "유럽중앙은행 금리 결정", "c2": "미국 소비자물가(CPI)"}


def one(**kw):
    x = {"t": "호르무즈 해협 유조선 피격", "s": "이란이 해협에서 유조선이 기뢰에 부딪쳤다고 밝혔다는 보도가 이어졌습니다.", "c": ["IR"],
         "f": ["원유·가스", "해운·물류"], "up": "추가 피격, 통항 중단 보도", "dn": "통항 정상화, 협의 보도", "cal": ["c1"]}
    x.update(kw)
    return x


class InvItems(unittest.TestCase):
    def test_keeps_valid_item(self):
        got = BR.inv_items({"items": [one()]}, NAMES, CAL)
        self.assertEqual(got, [one()])

    def test_drops_unknown_fields_countries_and_calendar(self):
        got = BR.inv_items({"items": [one(f=["원유·가스", "비트코인"], c=["IR", "XX"], cal=["c1", "zz"])]}, NAMES, CAL)[0]
        self.assertEqual((got["f"], got["c"], got["cal"]), (["원유·가스"], ["IR"], ["c1"]))

    def test_drops_item_with_advice_or_direction_words(self):
        for bad in [{"s": "유가가 오를 가능성이 높아 정유주 매수가 유리합니다."}, {"up": "유가 상승 압력"}, {"dn": "주가 반등 기대"},
                    {"t": "방산주 추천"}]:
            self.assertEqual(BR.inv_items({"items": [one(**bad)]}, NAMES, CAL), [], bad)

    def test_needs_field_and_both_branches(self):
        self.assertEqual(BR.inv_items({"items": [one(f=[]), one(up=""), one(dn="")]}, NAMES, CAL), [])

    def test_limits_to_five_and_lengths(self):
        got = BR.inv_items({"items": [one(t=f"이슈 {i}") for i in range(8)] + [one(t="가" * 40)]}, NAMES, CAL)
        self.assertEqual(len(got), 5)
        self.assertEqual(BR.inv_items({"items": [one(t="가" * 40)]}, NAMES, CAL), [])


if __name__ == "__main__":
    unittest.main()
