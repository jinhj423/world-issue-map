"""투자자판 '시장에 닿는 이슈' 검사(brief.py inv_items). 실행: python3 -m unittest discover -s pulse/test -p 'test_*.py'"""
import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parents[1] / "collect"))
import brief as BR  # noqa: E402

NAMES = {"IR": "이란", "US": "미국", "CN": "중국"}
CAL = {"c1": ("유럽중앙은행 금리 결정", "EU"), "c2": ("미국 소비자물가(CPI)", "US")}


def one(**kw):
    x = {"t": "호르무즈 해협 유조선 피격", "s": "이란이 해협에서 유조선이 기뢰에 부딪쳤다고 밝혔다는 보도가 이어졌습니다.", "c": ["IR"],
         "f": ["원유·가스", "해운·물류", "금리·중앙은행"], "up": "추가 피격, 통항 중단 보도", "dn": "통항 정상화, 협의 보도", "cal": ["c1"]}
    x.update(kw)
    return x


class InvItems(unittest.TestCase):
    def test_keeps_valid_item(self):
        got = BR.inv_items({"items": [one()]}, NAMES, CAL)
        self.assertEqual(got, [one()])

    def test_drops_unknown_fields_countries_and_calendar(self):
        got = BR.inv_items({"items": [one(f=["원유·가스", "비트코인", "금리·중앙은행"], c=["IR", "XX"], cal=["c1", "zz"])]}, NAMES, CAL)[0]
        self.assertEqual((got["f"], got["c"], got["cal"]), (["원유·가스", "금리·중앙은행"], ["IR"], ["c1"]))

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


class AutoCal(unittest.TestCase):
    """AI가 일정을 잇지 않으면 규칙으로 가장 가까운 맞는 일정 하나를 잇는다(금리·지표는 같은 나라·유로존만, 원유 재고는 원유 분야면)."""
    CAL2 = {"e1": ("미국 주간 원유 재고(EIA)", "US"), "c1": ("유럽중앙은행 금리 결정", "EU"), "t1": ("미국 무역수지", "US")}
    N2 = {"IR": "이란", "BE": "벨기에", "MX": "멕시코", "US": "미국"}

    def test_oil_issue_gets_eia(self):
        got = BR.inv_items({"items": [one(cal=[], f=["원유·가스", "해운·물류"])]}, self.N2, self.CAL2)[0]
        self.assertEqual(got["cal"], ["e1"])

    def test_eurozone_rates(self):
        got = BR.inv_items({"items": [one(t="벨기에 예산 교착", s="벨기에 총리가 예산 협상 실패로 사임했다는 보도가 나왔습니다.", c=["BE"],
                                          f=["국채·재정", "정치 불확실성"], cal=[])]}, self.N2, self.CAL2)[0]
        self.assertEqual(got["cal"], ["c1"])

    def test_no_link_for_other_country(self):
        got = BR.inv_items({"items": [one(t="멕시코 자동차 관세", s="멕시코산 자동차 관세 면제가 불발됐다는 보도가 나왔습니다.", c=["MX"],
                                          f=["무역·관세", "자동차"], cal=[])]}, self.N2, self.CAL2)[0]
        self.assertEqual(got["cal"], [])


if __name__ == "__main__":
    unittest.main()


class InvRules(unittest.TestCase):
    def test_country_kept_only_when_named(self):
        got = BR.inv_items({"items": [one(c=["IR", "US"])]}, NAMES, CAL)[0]
        self.assertEqual(got["c"], ["IR"])
        got = BR.inv_items({"items": [one(c=["US", "CN"], s="양국 정상이 만난다는 보도가 이어졌습니다.")]}, NAMES, CAL)[0]
        self.assertEqual(got["c"], ["US"], "이름이 하나도 안 나오면 첫 나라만")

    def test_calendar_link_must_fit_fields(self):
        cal = {"p": ("미국 PCE 물가(개인소득·지출)", "US"), "e": ("유럽중앙은행 금리 결정", "EU"), "t": ("한국 수출입동향", "KR")}
        trade = one(t="미중 정상회담", s="미국과 중국 정상이 만난다는 보도가 이어졌습니다.", c=["US", "CN"], f=["무역·관세"], cal=["p", "t"])
        self.assertEqual(BR.inv_items({"items": [trade]}, NAMES, cal)[0]["cal"], ["t"])
        rate = one(f=["금리·중앙은행"], cal=["p", "e"])
        self.assertEqual(BR.inv_items({"items": [rate]}, NAMES, cal)[0]["cal"], ["p", "e"])

    def test_drops_stat_numbers_from_summary(self):
        self.assertEqual(BR.inv_items({"items": [one(s="폭발 보도가 이어졌고 시장 기사 수는 평소의 5.89배입니다.")]}, NAMES, CAL), [])


class CalFitsOil(unittest.TestCase):
    def test_oil_issue_links_eia(self):
        self.assertTrue(BR.cal_fits("미국 주간 원유 재고(EIA)", ["원유·가스"]))
        self.assertFalse(BR.cal_fits("미국 주간 원유 재고(EIA)", ["반도체·기술"]))


class Since(unittest.TestCase):
    """이슈가 언제부터 이어졌는지(2026-12-13 회차 3): 지난 정리와 나라·분야가 겹치면 처음 본 시각을 물려받는다."""

    def test_new_issue_starts_now(self):
        new = [{"t": "가", "c": ["IR"], "f": ["원유·가스"]}]
        BR.carry_since(new, [], "2026-12-13T20:00+09:00", "2026-12-13T22:00+09:00")
        self.assertEqual(new[0]["since"], "2026-12-13T22:00+09:00")

    def test_same_country_and_field_keeps_since(self):
        old = [{"t": "옛", "c": ["IR", "QA"], "f": ["원유·가스", "해운·물류"], "since": "2026-12-12T08:00+09:00"}]
        new = [{"t": "새 제목", "c": ["QA"], "f": ["해운·물류"]}, {"t": "다른", "c": ["IR"], "f": ["무역·관세"]}]
        BR.carry_since(new, old, "2026-12-13T20:00+09:00", "2026-12-13T22:00+09:00")
        self.assertEqual(new[0]["since"], "2026-12-12T08:00+09:00")
        self.assertEqual(new[1]["since"], "2026-12-13T22:00+09:00")

    def test_old_without_since_uses_old_time(self):
        old = [{"t": "옛", "c": ["US"], "f": ["무역·관세"]}]
        new = [{"t": "새", "c": ["US"], "f": ["무역·관세"]}]
        BR.carry_since(new, old, "2026-12-13T20:00+09:00", "2026-12-13T22:00+09:00")
        self.assertEqual(new[0]["since"], "2026-12-13T20:00+09:00")
