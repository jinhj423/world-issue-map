"""투자자판 공식 지표 한 줄(markets.json) — 2026-12-13 사용자 결정.

- 미 국채 2년·10년 금리: 미 재무부 Daily Treasury Par Yield Curve XML(미 연방 정부 자료, 퍼블릭 도메인). 미국 영업일 저녁에 그날 치가 나온다.
- 미 실질금리 10년: 같은 재무부 Daily Treasury Par Real Yield Curve XML. 기대 인플레이션(손익분기 물가)은 같은 날
  10년 명목 − 10년 실질로 계산한 값이라 화면에 '계산'으로 밝힌다(2026-12-13 회차 7).
- 유로 기준 환율(달러·엔·원): ECB 기준 환율(euro foreign exchange reference rates). ECB 통계 이용 정책: 상업 이용 포함 무료,
  출처 표기('출처: ECB 통계')와 값을 바꾸지 않을 것이 조건 — 그래서 원/달러처럼 교차 계산한 값은 만들지 않고 ECB가 낸 값 그대로 싣는다.
- 한국 지표(원/달러 매매기준율·한국은행 기준금리·소비자물가 전년 대비): 한국은행 ECOS Open API(비밀값 ECOS_API_KEY).
  한국은행 저작권보호방침: 공공데이터법으로 공표한 공공데이터는 자유롭게 이용, 출처(한국은행) 표기·가공했으면 가공했다고 밝힘.
  공공데이터포털 등록 이용허락범위 '제한 없음'(2026-12-13 확인). 소비자물가는 통계청 작성이라 '통계청(한국은행 ECOS)'로 적고,
  전년 대비 %는 지수로 계산한 값이라 화면에 '계산'으로 밝힌다. 키가 없으면 한국 지표는 건너뛴다.
- 미 연준 기준금리 목표 범위·실효 연방기금금리(EFFR): 뉴욕 연준 Reference Rates API. 뉴욕 연준 이용 약관(2023-06-09판)은
  개인·업무 목적 이용·배포를 허락하고, 기준 금리 자료를 쓰면 'The Effective Federal Funds Rate is subject to the Terms of Use
  posted at newyorkfed.org.' 고지를 함께 싣도록 한다(화면 출처 줄, 방법과 출처 페이지). 연준 이름을 보증처럼 쓰지 않는다.
- ECB 예금금리(Deposit facility rate): ECB Data Portal(FM.D.U2.EUR.4F.KR.DFR.LEV) — 기준 환율과 같은 ECB 통계 정책(출처 표기, 값 그대로).
- 영국 기준금리(Bank Rate): 영란은행 데이터베이스 IUDBEDR. 영란은행 법적 고지: 데이터베이스 자료 재사용은 Open Government
  Licence v3.0을 따른다 → 출처 페이지에 'Contains public sector information licensed under the Open Government Licence v3.0.'
어느 한쪽이 실패하면 지난 값을 그대로 둔다. 6시간마다 한 번 받는다(collect.py).
"""
from __future__ import annotations

import json
import re
import urllib.request
from datetime import date

UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"
UST_URL = "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value_month={}"
REAL_URL = "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_real_yield_curve&field_tdr_date_value_month={}"
FED_URL = "https://markets.newyorkfed.org/api/rates/unsecured/effr/last/90.json"
DFR_URL = "https://data-api.ecb.europa.eu/service/data/FM/D.U2.EUR.4F.KR.DFR.LEV?lastNObservations=400&format=csvdata"
BOE_URL = "https://www.bankofengland.co.uk/boeapps/database/_iadb-fromshowcolumns.asp?csv.x=yes&Datefrom={}&Dateto=now&SeriesCodes=IUDBEDR&CSVF=TN&UsingCodes=Y&VPD=Y&VFD=N"
ECB_URL = "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-hist-90d.xml"
CUR = ("USD", "JPY", "KRW")
ECOS_URL = "https://ecos.bok.or.kr/api/StatisticSearch/{key}/json/kr/1/200/{stat}/{cyc}/{a}/{b}/{item}"
ECOS = {"fx": ("731Y001", "D", "0000001"), "rate": ("722Y001", "M", "0101000"), "cpi": ("901Y009", "M", "0")}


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


TENORS = ("3MONTH", "2YEAR", "5YEAR", "10YEAR", "30YEAR")


def parse_curve(xml: str) -> list[tuple[str, list[float]]]:
    """수익률 곡선용: 날짜마다 3개월·2년·5년·10년·30년 금리(하나라도 비면 그날은 뺀다)."""
    out = []
    for p in re.findall(r"<m:properties>(.*?)</m:properties>", xml, re.S):
        d = re.search(r"<d:NEW_DATE[^>]*>(\d{4}-\d{2}-\d{2})", p)
        v = [re.search(rf"<d:BC_{t}[^>]*>([\d.]+)<", p) for t in TENORS]
        if d and all(v):
            out.append((d.group(1), [float(x.group(1)) for x in v]))
    return sorted(out)


def curve_pair(c: list) -> dict | None:
    """가장 최근 날과 21영업일(약 한 달) 전. 자료가 그보다 짧으면 가장 오래된 날."""
    if len(c) < 2:
        return None
    (pd, pv), (d, v) = c[max(0, len(c) - 22)], c[-1]
    return {"d": d, "v": v, "pd": pd, "pv": pv}


def parse_real(xml: str) -> list[tuple[str, float]]:
    """실질금리 10년(TC_10YEAR). 값이 없는 날은 뺀다."""
    out = []
    for p in re.findall(r"<m:properties>(.*?)</m:properties>", xml, re.S):
        d = re.search(r"<d:NEW_DATE[^>]*>(\d{4}-\d{2}-\d{2})", p)
        v = re.search(r"<d:TC_10YEAR[^>]*>([\d.]+)<", p)
        if d and v:
            out.append((d.group(1), float(v.group(1))))
    return sorted(out)


def real_block(ust: list, real: list) -> dict | None:
    """실질 10년과 기대 인플레(명목 10년 − 실질 10년): 두 값이 모두 있는 날만, 최근 65일."""
    nom = {d: y10 for d, _, y10 in ust}
    h = [[d, r, round(nom[d] - r, 2)] for d, r in real if d in nom][-65:]
    if len(h) < 2:
        return None
    return {"d": h[-1][0], "v": h[-1][1], "p": h[-2][1], "be": h[-1][2], "pbe": h[-2][2], "h": h}


def parse_fed(txt: str) -> dict | None:
    """최근 날의 목표 범위·EFFR, 그리고 받은 기간(약 90영업일) 안의 마지막 범위 변경(chg %p, cd 날짜)."""
    try:
        rs = [r for r in json.loads(txt).get("refRates", []) if r.get("targetRateTo") is not None]
    except (ValueError, AttributeError):
        return None
    rs.sort(key=lambda r: r["effectiveDate"], reverse=True)
    if not rs:
        return None
    a = rs[0]
    out = {"d": a["effectiveDate"], "lo": float(a["targetRateFrom"]), "hi": float(a["targetRateTo"]), "effr": float(a["percentRate"]), "chg": 0, "cd": None}
    for new, old in zip(rs, rs[1:]):
        if new["targetRateTo"] != old["targetRateTo"]:
            out["chg"], out["cd"] = round(float(new["targetRateTo"]) - float(old["targetRateTo"]), 2), new["effectiveDate"]
            break
    return out


def parse_dfr(txt: str) -> dict | None:
    """ECB 예금금리 CSV → 최근 값과 받은 기간 안 마지막 변경(chg %p, cd 날짜)."""
    rows = [l.split(",") for l in txt.strip().splitlines()]
    if len(rows) < 2:
        return None
    h = {k: i for i, k in enumerate(rows[0])}
    if "TIME_PERIOD" not in h or "OBS_VALUE" not in h:
        return None
    xs = sorted((r[h["TIME_PERIOD"]], float(r[h["OBS_VALUE"]])) for r in rows[1:] if len(r) > h["OBS_VALUE"] and r[h["OBS_VALUE"]])
    if not xs:
        return None
    out = {"d": xs[-1][0], "v": xs[-1][1], "chg": 0, "cd": None}
    for (d0, v0), (d1, v1) in reversed(list(zip(xs, xs[1:]))):
        if v1 != v0:
            out["chg"], out["cd"] = round(v1 - v0, 2), d1
            break
    return out


def last_change(xs: list[tuple[str, float]]) -> dict | None:
    """[(날짜, 값)] 시간 순 → 최근 값과 받은 기간 안 마지막 변경(chg %p, cd 날짜)."""
    if not xs:
        return None
    out = {"d": xs[-1][0], "v": xs[-1][1], "chg": 0, "cd": None}
    for (_, v0), (d1, v1) in reversed(list(zip(xs, xs[1:]))):
        if v1 != v0:
            out["chg"], out["cd"] = round(v1 - v0, 2), d1
            break
    return out


def parse_boe(txt: str) -> dict | None:
    """영란은행 CSV(DATE,IUDBEDR / '18 Dec 2026,3.5')."""
    from datetime import datetime as _dt
    xs = []
    for line in txt.strip().splitlines()[1:]:
        a = line.split(",")
        try:
            xs.append((_dt.strptime(a[0].strip(), "%d %b %Y").date().isoformat(), float(a[1])))
        except (ValueError, IndexError):
            continue
    return last_change(sorted(xs))


def parse_ecb(xml: str) -> list[tuple[str, dict]]:
    out = []
    for d, body in re.findall(r"<Cube time=['\"](\d{4}-\d{2}-\d{2})['\"]>(.*?)</Cube>", xml, re.S):
        r = {c: float(v) for c, v in re.findall(r"currency=['\"]([A-Z]{3})['\"] rate=['\"]([\d.]+)['\"]", body) if c in CUR}
        if len(r) == len(CUR):
            out.append((d, r))
    return sorted(out, reverse=True)


def build(ust: list, fx: list, curve: list | None = None, real: list | None = None) -> dict:
    m = {}
    rb = real_block(ust, real or [])
    if rb:
        m["real"] = rb
    if len(ust) >= 2:
        (_, p2, p10), (d, y2, y10) = ust[-2], ust[-1]
        m["ust"] = {"d": d, "y2": y2, "y10": y10, "p2": p2, "p10": p10, "h": [list(x) for x in ust[-65:]]}
    cv = curve_pair(curve or [])
    if cv and "ust" in m:
        m["ust"]["curve"] = cv
    if len(fx) >= 2:
        m["fx"] = {"d": fx[0][0], "r": fx[0][1], "p": fx[1][1], "h": [[d, *(r[c] for c in CUR)] for d, r in reversed(fx[:65])]}
    return m


def fetch(today) -> dict:
    """이번 달과 지난달 국채 금리(달 초에는 이번 달 치가 하루뿐이라), ECB 90일 환율."""
    ust, fx, curve, real = [], [], [], []
    try:
        yms, d = [], today
        for _ in range(4):  # 이번 달과 앞의 석 달(흐름 그래프 65영업일)
            yms.insert(0, f"{d.year}{d.month:02d}")
            d = date.fromordinal(d.replace(day=1).toordinal() - 1)
        for ym in yms:
            xml = get(UST_URL.format(ym))
            ust += parse_treasury(xml)
            curve += parse_curve(xml)
    except Exception as e:  # noqa: BLE001
        print(f"  ! 국채 금리: {e.__class__.__name__}: {e}")
    try:
        for ym in yms:
            real += parse_real(get(REAL_URL.format(ym)))
    except Exception as e:  # noqa: BLE001
        print(f"  ! 실질금리: {e.__class__.__name__}: {e}")
    fed = None
    try:
        fed = parse_fed(get(FED_URL))
    except Exception as e:  # noqa: BLE001
        print(f"  ! 뉴욕 연준 금리: {e.__class__.__name__}: {e}")
    dfr = None
    try:
        dfr = parse_dfr(get(DFR_URL))
    except Exception as e:  # noqa: BLE001
        print(f"  ! ECB 예금금리: {e.__class__.__name__}: {e}")
    boe = None
    try:
        frm = date.fromordinal(today.toordinal() - 400).strftime("%d/%b/%Y")
        boe = parse_boe(get(BOE_URL.format(frm)))
    except Exception as e:  # noqa: BLE001
        print(f"  ! 영국 기준금리: {e.__class__.__name__}: {e}")
    try:
        fx = parse_ecb(get(ECB_URL))
    except Exception as e:  # noqa: BLE001
        print(f"  ! ECB 환율: {e.__class__.__name__}: {e}")
    m = build(sorted(set(ust)), fx, sorted({d: v for d, v in curve}.items()), sorted(set(real)))
    if fed:
        m["fed"] = fed
    if dfr:
        m["ecb"] = dfr
    if boe:
        m["boe"] = boe
    return m


def parse_ecos(txt: str) -> list[tuple[str, float]]:
    """ECOS StatisticSearch JSON → [(TIME, 값)] 시간 순. '데이터 없음'(INFO-200)은 빈 목록, 키 오류 같은 그 밖의 RESULT는 예외."""
    j = json.loads(txt)
    if "RESULT" in j:
        if j["RESULT"].get("CODE") == "INFO-200":
            return []
        raise ValueError(f"{j['RESULT'].get('CODE')} {j['RESULT'].get('MESSAGE')}")
    out = []
    for r in j.get("StatisticSearch", {}).get("row", []):
        try:
            out.append((r["TIME"], float(r["DATA_VALUE"])))
        except (KeyError, ValueError, TypeError):
            continue
    return sorted(out)


def build_kr(fx: list, rate: list, cpi: list) -> dict:
    k = {}
    if fx:
        t, v = fx[-1]
        k["fx"] = {"d": f"{t[:4]}-{t[4:6]}-{t[6:]}", "v": v, "p": fx[-2][1] if len(fx) > 1 else None,
                   "h": [[f"{a[:4]}-{a[4:6]}-{a[6:]}", b] for a, b in fx[-65:]]}
    if rate:
        t, v = rate[-1]
        k["rate"] = {"d": f"{t[:4]}-{t[4:]}", "v": v, "p": rate[-2][1] if len(rate) > 1 else None}
    c = dict(cpi)

    def yoy(t):
        b = f"{int(t[:4]) - 1}{t[4:]}"
        return round((c[t] / c[b] - 1) * 100, 2) if b in c and c[b] else None
    ts = [t for t, _ in cpi if yoy(t) is not None]
    if ts:
        t = ts[-1]
        k["cpi"] = {"d": f"{t[:4]}-{t[4:]}", "yoy": yoy(t), "p": yoy(ts[-2]) if len(ts) > 1 else None,
                    "h": [[f"{a[:4]}-{a[4:]}", yoy(a)] for a in ts[-13:]]}
    return k


def fetch_kr(key: str, today: date) -> dict:
    """원/달러(최근 2주 일별), 기준금리(최근 반년 월별), 소비자물가(최근 26개월 → 전년 대비). 키가 없으면 빈 값."""
    if not key:
        return {}
    got = {}
    for name, (stat, cyc, item) in ECOS.items():
        months = 26 if name == "cpi" else 6
        if cyc == "M":
            y, m = today.year, today.month - months
            while m <= 0:
                y, m = y - 1, m + 12
            a, b = f"{y}{m:02d}", today.strftime("%Y%m")
        else:
            a, b = date.fromordinal(today.toordinal() - 100).strftime("%Y%m%d"), today.strftime("%Y%m%d")
        try:
            got[name] = parse_ecos(get(ECOS_URL.format(key=key, stat=stat, cyc=cyc, a=a, b=b, item=item)))
        except Exception as e:  # noqa: BLE001  키가 로그에 남지 않게 주소는 찍지 않는다
            print(f"  ! ECOS {name}: {e.__class__.__name__}: {str(e).replace(key, '***')}")
            got[name] = []
    return build_kr(got["fx"], got["rate"], got["cpi"])
