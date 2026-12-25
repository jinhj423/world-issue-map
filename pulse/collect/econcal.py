"""월드펄스 투자자판 경제 일정 보태기 — 세계 이슈 지도와 같이 쓰는 scripts/calendar_build.py 위에 얹는다(그쪽 화면은 미국·한국만 가정하므로 건드리지 않는다).

- 해외 중앙은행(유럽·영국·일본) 금리 결정, 미국 증시 휴장일, 한국 수출입동향: econ_fixed.json(공식 일정표에서 옮긴 날짜, 해마다 갱신)
- 지표 수치(이전·결과): 미 노동통계국 BLS 공개 API v1(키 없음, 하루 25회 — 6시간마다 한 번 묻는다)·미 인구조사국 Census 경제지표 API.
  둘 다 미 연방 정부 저작물(퍼블릭 도메인). 시장 예상치(컨센서스)는 상업 자료라 쓰지 않는다.
"""
from __future__ import annotations

import re
from datetime import date, datetime, timedelta
from zoneinfo import ZoneInfo

import calendar_build as cb

KST = ZoneInfo("Asia/Seoul")
item = cb.item
CB = [("ecb", "Europe/Berlin", (14, 15), "EU", "유럽중앙은행 금리 결정", "https://www.ecb.europa.eu/press/calendars/mgcgc/html/index.en.html"),
      ("boe", "Europe/London", (12, 0), "GB", "영국 중앙은행 금리 결정", "https://www.bankofengland.co.uk/monetary-policy/upcoming-mpc-dates"),
      ("boj", "Asia/Tokyo", None, "JP", "일본은행 금리 결정", "https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm")]


def extra_items(fixed: dict) -> list[dict]:
    out = []
    # 해외 중앙은행: 발표 시각은 현지 시각으로 두고 서머타임을 계산해 한국 시간으로 바꾼다(일본은행은 시각이 정해져 있지 않다)
    for key, tz, hm, country, title, src in CB:
        for x in fixed.get(key, []):
            d = date.fromisoformat(x)
            if hm:
                k = datetime(d.year, d.month, d.day, *hm, tzinfo=ZoneInfo(tz)).astimezone(KST)
                day, t = k.date().isoformat(), k.strftime("%H:%M")
            else:
                day, t = d.isoformat(), "—"
            out.append(item(day, t, country, "policy", title, 3, src))
    for x in fixed.get("us_closed", []):
        out.append(item(x["date"], "—", "US", "market", f"미국 증시 휴장({x['name']})", 1, "https://www.nyse.com/markets/hours-calendars"))
    # 한국 수출입동향: 산업통상자원부가 매달 1일 09:00에 지난달 치를 낸다(휴일에도 1일)
    kt = fixed.get("kr_trade")
    if kt:
        y, m = map(int, kt["from"].split("-"))
        while f"{y}-{m:02d}" <= kt["to"]:
            py, pm = (y, m - 1) if m > 1 else (y - 1, 12)
            out.append(item(f"{y}-{m:02d}-01", "09:00", "KR", "econ", "한국 수출입동향", 2, "https://www.motie.go.kr/",
                            period=f"{py}년 {pm}월"))
            y, m = (y, m + 1) if m < 12 else (y + 1, 1)
    return out


EIA_SRC = "https://www.eia.gov/petroleum/supply/weekly/schedule.php"


def eia_weekly(start: date, days: int, closed: list[str]) -> list[dict]:
    """미 에너지정보청(EIA) 주간 석유 현황(원유 재고): 수요일 10:30 미 동부 시각, 그 주 월~수에 휴일이 있으면 목요일 11:00."""
    out, et = [], ZoneInfo("America/New_York")
    d = start
    while d <= start + timedelta(days=days):
        if d.weekday() == 2:
            mon = d - timedelta(days=2)
            late = any((mon + timedelta(days=i)).isoformat() in closed for i in range(3))
            r = d + timedelta(days=1) if late else d
            k = datetime(r.year, r.month, r.day, 11 if late else 10, 0 if late else 30, tzinfo=et).astimezone(KST)
            out.append(item(k.date().isoformat(), k.strftime("%H:%M"), "US", "econ", "미국 주간 원유 재고(EIA)", 1, EIA_SRC))
        d += timedelta(days=1)
    return out


# ── 지표 수치(이전·결과): BLS 공개 API v1 ──
BLS_URL = "https://api.bls.gov/publicAPI/v1/timeseries/data/"
# 일정 제목 → (계열, 꼴). 물가는 계절조정 지수로 전월비, 원계열 지수로 전년비(BLS 발표와 같은 방식)
VALUES = {
    "미국 소비자물가(CPI)": ("pct", "CUSR0000SA0", "CUUR0000SA0"),
    "미국 생산자물가(PPI)": ("pct", "WPSFD4", "WPUFD4"),
    "미국 고용보고서(비농업 고용)": ("jobs", "CES0000000001", "LNS14000000"),
}
BLS_SERIES = sorted({s for v in VALUES.values() for s in v[1:]})


def parse_bls(r: dict) -> dict:
    out = {}
    for s in ((r or {}).get("Results") or {}).get("series") or []:
        d = out.setdefault(s["seriesID"], {})
        for x in s.get("data") or []:
            p = x.get("period", "")
            if p.startswith("M") and p != "M13":
                try:
                    d[f"{x['year']}-{p[1:]}"] = float(x["value"])
                except (ValueError, KeyError):
                    pass
    return out


def fetch_bls(years: tuple[int, int]) -> dict:
    """한 번에 여러 계열을 묻는다(v1은 키 없이 하루 25회 — 일정 갱신과 같이 6시간마다)."""
    import json
    import urllib.request
    body = json.dumps({"seriesid": BLS_SERIES, "startyear": str(years[0]), "endyear": str(years[1])}).encode()
    req = urllib.request.Request(BLS_URL, data=body, headers={"Content-Type": "application/json", "User-Agent": cb.UA})
    with urllib.request.urlopen(req, timeout=30) as f:
        r = json.loads(f.read().decode("utf-8"))
    if r.get("status") != "REQUEST_SUCCEEDED":
        raise RuntimeError(f"BLS {r.get('status')}: {r.get('message')}")
    return parse_bls(r)


def _ym(period: str) -> str | None:
    import re
    m = re.match(r"(\d{4})년 (\d{1,2})월$", period or "")
    return f"{m.group(1)}-{int(m.group(2)):02d}" if m else None


def _shift(ym: str, n: int) -> str:
    y, m = map(int, ym.split("-"))
    k = y * 12 + m - 1 + n
    return f"{k // 12}-{k % 12 + 1:02d}"


def _pct(a, b) -> str:
    return f"{(a / b - 1) * 100:.1f}%"


def _people(k: float) -> str:
    sign = "+" if k > 0 else "-" if k < 0 else ""
    k = abs(k)
    return f"{sign}{k / 10:.1f}만 명".replace(".0만", "만") if k >= 10 else f"{sign}{k:.0f}천 명"


def _value(kind: str, a: dict, b: dict, ym: str) -> str | None:
    if kind == "pct":
        if ym not in a or _shift(ym, -1) not in a:
            return None
        s = f"전월비 {_pct(a[ym], a[_shift(ym, -1)])}"
        if ym in b and _shift(ym, -12) in b:
            s += f"·전년비 {_pct(b[ym], b[_shift(ym, -12)])}"
        return s
    if kind == "jobs":
        if ym not in a or _shift(ym, -1) not in a:
            return None
        s = f"일자리 {_people(a[ym] - a[_shift(ym, -1)])}"
        return s + (f"·실업률 {b[ym]:.1f}%" if ym in b else "")
    return None


def add_values(items: list[dict], S: dict) -> None:
    """일정에 이전(prev)·결과(actual)를 붙인다. 대상 달 수치가 아직 없으면 결과는 비운다."""
    for it in items:
        v, ym = VALUES.get(it.get("title")), _ym(it.get("period", ""))
        if not v or not ym:
            continue
        kind, a, b = v[0], S.get(v[1], {}), S.get(v[2], {})
        act, prev = _value(kind, a, b, ym), _value(kind, a, b, _shift(ym, -1))
        if act:
            it["actual"] = act
        if prev:
            it["prev"] = prev


def KST_DT(s: str) -> datetime:
    return datetime.fromisoformat(s).replace(tzinfo=ZoneInfo("Asia/Seoul"))


def waiting(items: list[dict], built: datetime, now: datetime) -> bool:
    """수치를 붙이는 지표가 발표됐는데(15분 지남, 하루 안) 일정을 그 전에 만들었고 결과가 비었으면 True — 6시간을 기다리지 않는다."""
    for it in items:
        if it.get("title") not in VALUES or it.get("actual") or not it.get("time"):
            continue
        t = KST_DT(f"{it['date']}T{it['time']}")
        if built < t and t + timedelta(minutes=15) <= now <= t + timedelta(hours=24):
            return True
    return False


def carry_past(old: list[dict], new: list[dict], today: date, days: int = 7) -> list[dict]:
    """새로 만든 일정(앞 2일~)에 지난 일정 파일에서 최근 `days`일 안에 지나간 항목을 이어 붙인다(같은 일정은 새 쪽)."""
    ids = {(x.get("date"), x.get("title")) for x in new}
    lo, t = (today - timedelta(days=days)).isoformat(), today.isoformat()
    past = [x for x in old if lo <= x.get("date", "") < t and (x.get("date"), x.get("title")) not in ids]
    return sorted(past + new, key=lambda x: (x.get("date", ""), x.get("time") if x.get("time") not in (None, "—") else "99"))


# 일정마다 '무엇을 재는지·누가 내는지' 한 줄. 정의와 발표 기관만 쓰고 시장 방향·전망은 쓰지 않는다(투자 화면 원칙).
ABOUT = [
    (r"소비자물가\(CPI\)", "가계가 사는 상품·서비스 가격의 변화입니다. 미 노동통계국(BLS)이 내고, 식품·에너지를 뺀 근원 물가도 함께 나옵니다."),
    (r"생산자물가\(PPI\)", "생산자가 받는 판매 가격의 변화입니다. 미 노동통계국(BLS)이 냅니다."),
    (r"고용보고서", "농업을 뺀 일자리 증감과 실업률, 시간당 임금입니다. 미 노동통계국(BLS)이 냅니다."),
    (r"PCE", "개인 소비 지출 물가와 소득·지출입니다. 미 경제분석국(BEA)이 내고, 연준이 물가 목표(2%)의 기준으로 씁니다."),
    (r"GDP", "일정 기간 나라 안에서 만든 부가가치(경제 규모)의 변화입니다. 미 경제분석국(BEA)이 냅니다."),
    (r"소매판매", "소매점·음식점 매출의 변화로 소비 흐름을 봅니다. 미 인구조사국(Census)이 냅니다."),
    (r"내구재 주문", "3년 넘게 쓰는 제품(기계·항공기·자동차 등)의 새 주문입니다. 미 인구조사국(Census)이 냅니다."),
    (r"주택 착공", "새로 짓기 시작한 주택과 건축 허가 수입니다. 미 인구조사국(Census)이 냅니다."),
    (r"신규 주택 판매", "새로 지은 단독주택의 판매 건수와 가격입니다. 미 인구조사국(Census)이 냅니다."),
    (r"무역수지", "상품·서비스 수출에서 수입을 뺀 값입니다. 미 인구조사국·경제분석국이 함께 냅니다."),
    (r"FOMC 의사록", "지난 연방공개시장위원회(FOMC) 회의의 논의 내용을 3주 뒤 공개합니다."),
    (r"FOMC", "미 연준이 기준금리(연방기금금리 목표 범위)를 정합니다. 결정문과 의장 기자회견이 함께 나옵니다."),
    (r"베이지북", "연준 12개 지역 은행이 모은 지역별 경기 상황 보고서로, FOMC 회의 2주 전쯤 나옵니다."),
    (r"유럽중앙은행", "유럽중앙은행(ECB)이 유로존 정책금리를 정합니다. 결정 뒤 총재 기자회견이 있습니다."),
    (r"영국 중앙은행", "영란은행(BOE) 통화정책위원회가 영국 기준금리를 정합니다."),
    (r"일본은행", "일본은행(BOJ) 정책위원회가 단기 정책금리를 정합니다. 회의 둘째 날 낮에 결과가 나옵니다."),
    (r"금통위", "한국은행 금융통화위원회가 한국 기준금리를 정합니다. 결정 뒤 총재 기자간담회가 있습니다."),
    (r"수출입동향", "한국의 한 달 수출·수입·무역수지입니다. 산업통상자원부가 다음 달 1일에 냅니다."),
    (r"원유 재고", "미국 상업용 원유·휘발유 재고 변화입니다. 미 에너지정보청(EIA)이 매주 냅니다."),
    (r"휴장", "미국 증시(NYSE·나스닥)가 열리지 않는 날입니다."),
]


def about(title: str) -> str:
    for pat, s in ABOUT:
        if re.search(pat, title):
            return s
    return ""


def add_about(items: list[dict]) -> None:
    for x in items:
        a = about(x.get("title", ""))
        if a:
            x["about"] = a


# 결과가 나온 지표: 항목(전월비·전년비·일자리·실업률)마다 이전 → 결과와 높낮이(+1·0·-1). 좋고 나쁨은 판단하지 않는다.
_PART = re.compile(r"([가-힣A-Za-z]+)\s*([+-]?\d+(?:\.\d+)?)(만|천)?\s*(%|명)?")


def _parts(s: str) -> dict:
    out = {}
    for seg in (s or "").split("·"):
        m = _PART.search(seg.strip())
        if m:
            v = float(m.group(2)) * {"만": 10000, "천": 1000}.get(m.group(3) or "", 1)
            out[m.group(1)] = (v, seg.strip()[len(m.group(1)):].strip())
    return out


def change(actual: str | None, prev: str | None) -> list:
    a, p = _parts(actual or ""), _parts(prev or "")
    return [[k, p[k][1], a[k][1], (a[k][0] > p[k][0]) - (a[k][0] < p[k][0])] for k in a if k in p]


def add_change(items: list[dict]) -> None:
    for x in items:
        c = change(x.get("actual"), x.get("prev"))
        if c:
            x["chg"] = c
