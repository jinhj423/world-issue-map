"""config/calendar_fixed.json 점검: 2027년 매달 CPI·고용·PPI가 다 있는지, 날짜·형식이 맞는지.
실행: python3 -m pytest tests/test_calendar_fixed.py  (또는 python3 tests/test_calendar_fixed.py)"""
import json
import sys
from datetime import date
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
FIXED = json.loads((ROOT / "config" / "calendar_fixed.json").read_text("utf-8"))
KINDS = ("고용", "CPI", "PPI")


def kind(title):
    return next(k for k in KINDS if k in title)


def test_bls_every_month_2027():
    seen = {k: set() for k in KINDS}
    for x in FIXED["bls"]:
        d = date.fromisoformat(x["date"])
        assert x["et"] == "08:30" and x["imp"] in (2, 3) and x["src"].startswith("https://www.bls.gov/")
        if d.year == 2027:
            seen[kind(x["title"])].add(d.month)
    for k, months in seen.items():
        assert months == set(range(1, 13)), (k, sorted(set(range(1, 13)) - months))


def test_period_before_release():
    for x in FIXED["bls"]:
        y, m = (int(v) for v in x["period"].replace("년", "").replace("월", "").split())
        d = date.fromisoformat(x["date"])
        assert (y, m) < (d.year, d.month), x


def test_no_duplicates_and_sorted_lists():
    keys = [(kind(x["title"]), x["date"]) for x in FIXED["bls"]]
    assert len(keys) == len(set(keys))
    for name in ("fomc", "beige"):
        assert FIXED[name] == sorted(set(FIXED[name])), name
    bok = [x["date"] for x in FIXED["bok"]]
    assert bok == sorted(set(bok)) and sum(d.startswith("2027") for d in bok) == 8


def test_fixed_items_builds():
    sys.path.insert(0, str(ROOT / "scripts"))
    import calendar_build
    items = calendar_build.fixed_items(FIXED)
    assert len(items) == len(FIXED["bls"]) + len(FIXED["beige"]) + len(FIXED["bok"])


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
