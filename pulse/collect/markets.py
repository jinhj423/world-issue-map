"""투자자판 공식 지표 한 줄(markets.json) — 2026-12-13 사용자 결정.

- 미 국채 2년·10년 금리: 미 재무부 Daily Treasury Par Yield Curve XML(미 연방 정부 자료, 퍼블릭 도메인). 미국 영업일 저녁에 그날 치가 나온다.
- 유로 기준 환율(달러·엔·원): ECB 기준 환율(euro foreign exchange reference rates). ECB 통계 이용 정책: 상업 이용 포함 무료,
  출처 표기('출처: ECB 통계')와 값을 바꾸지 않을 것이 조건 — 그래서 원/달러처럼 교차 계산한 값은 만들지 않고 ECB가 낸 값 그대로 싣는다.
어느 한쪽이 실패하면 지난 값을 그대로 둔다. 6시간마다 한 번 받는다(collect.py).
"""
from __future__ import annotations

import re
import urllib.request

UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"
UST_URL = "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value_month={}"
ECB_URL = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml"
CUR = ("USD", "JPY", "KRW")


def get(url: str) -> str:
    with urllib.request.urlopen(urllib.request.Request(url, headers={"User-Agent": UA}), timeout=30) as r:
        return r.read().decode("utf-8", "replace")


def parse_treasury(xml: str) -> list[tuple[str, float, float]]:
    out = []
    for p in re.findall(r"<m:properties>(.*?)</m:properties>", xml, re.S):
        d = re.search(r"<d:NEW_DATE[^>]*>(\d{4}-\d{2}-\d{2})", p)
        y2 = re.search(r"<d:BC_2YEAR[^>]*>([\d.]+)<", p)
        y10 = re.search(r"<d:BC_10YEAR[^>]*>([\d.]+)<", p)
        if d and y2 and y10:
            out.append((d.group(1), float(y2.group(1)), float(y10.group(1))))
    return sorted(out)


def parse_ecb(xml: str) -> list[tuple[str, dict]]:
    out = []
    for d, body in re.findall(r"<Cube time=['\"](\d{4}-\d{2}-\d{2})['\"]>(.*?)</Cube>", xml, re.S):
        r = {c: float(v) for c, v in re.findall(r"currency=['\"]([A-Z]{3})['\"] rate=['\"]([\d.]+)['\"]", body) if c in CUR}
        if len(r) == len(CUR):
            out.append((d, r))
    return sorted(out, reverse=True)


def build(ust: list, fx: list) -> dict:
    m = {}
    if len(ust) >= 2:
        (_, p2, p10), (d, y2, y10) = ust[-2], ust[-1]
        m["ust"] = {"d": d, "y2": y2, "y10": y10, "p2": p2, "p10": p10}
    if len(fx) >= 2:
        m["fx"] = {"d": fx[0][0], "r": fx[0][1], "p": fx[1][1]}
    return m


def fetch(today) -> dict:
    """이번 달과 지난달 국채 금리(달 초에는 이번 달 치가 하루뿐이라), ECB 90일 환율."""
    ust, fx = [], []
    try:
        prev = (today.replace(day=1).toordinal() - 1)
        from datetime import date
        pm = date.fromordinal(prev)
        for ym in (f"{pm.year}{pm.month:02d}", f"{today.year}{today.month:02d}"):
            ust += parse_treasury(get(UST_URL.format(ym)))
    except Exception as e:  # noqa: BLE001
        print(f"  ! 국채 금리: {e.__class__.__name__}: {e}")
    try:
        fx = parse_ecb(get(ECB_URL))
    except Exception as e:  # noqa: BLE001
        print(f"  ! ECB 환율: {e.__class__.__name__}: {e}")
    return build(sorted(set(ust)), fx)
