"""최근 7일 흐름 자료.
- week.json(collect.py): 나라마다 날짜별로 두드러진 사건 종류 — state.json에 남은 날짜별 사건 묶음(ed, 10일)으로 바로 만든다.
- hist.json(brief.py): 날짜별 AI 한 줄 요약과 핵심어 — brief.json은 2시간마다 덮어쓰므로 그날 마지막 요약을 날짜별로 남긴다.
"""
from __future__ import annotations

import statistics

MIN_N = 5      # 그날 기사 5건 미만인 묶음은 우연일 때가 많아 뺀다
TOP = 3
KEEP_DAYS = 8


def day_events(ed: dict, egd: dict, iso: str, day: str, base_days: list[str], min_n: int = MIN_N, top: int = TOP) -> list:
    """그날 이 나라에서 두드러진 사건 묶음 [[묶음, 기사 수, 평소 대비 배수 또는 None], …].
    평소 = 다른 완전한 날들에서 그 묶음이 전체 뿌리 사건 중 차지한 몫의 중앙값(3일 이상 있을 때만).
    순서: 그날 평소의 1.5배 넘게 늘어난 묶음을 먼저(기사 수 × 배수 5배까지), 그다음 나머지를 기사 수로.
    늘 많은 '방문·회담'이 매일 맨 앞에 서면 날짜별 차이가 안 보이기 때문이다."""
    x = ed.get(day, {}).get(iso, {})
    tot = egd.get(day) or 0
    base = [d for d in base_days if d != day and egd.get(d)]
    out = []
    for g, n in x.items():
        if n < min_n:
            continue
        r = None
        if tot and len(base) >= 3:
            med = statistics.median(ed.get(d, {}).get(iso, {}).get(g, 0) / egd[d] for d in base)
            r = round((n / tot) / med, 1) if med > 0 else None
        out.append([g, n, r])
    lifted = lambda e: e[2] is not None and e[2] >= 1.5  # noqa: E731
    out.sort(key=lambda e: (0, -e[1] * min(5, e[2])) if lifted(e) else (1, -e[1]))
    return out[:top]


def update_hist(old: dict | None, res: dict, day: str, keep: int = KEEP_DAYS) -> dict:
    """그날 요약을 덮어쓰며 합친다(이번에 못 쓴 나라는 그날 앞선 요약을 남긴다). 최근 keep일만 보관."""
    days = {d: dict(v) for d, v in ((old or {}).get("days") or {}).items()}
    today = days.setdefault(day, {})
    for iso, v in res.items():
        if v.get("s"):
            today[iso] = {"s": v["s"], "k": list(v.get("k") or [])}
    return {"v": 1, "days": {d: days[d] for d in sorted(days)[-keep:]}}


# 날짜별 세계 이슈 기록(days.json, brief.py): 그날 마지막 AI 세계 브리핑 + 그 시각의 많이 다룬 나라·급증. /d/ 페이지와 RSS가 읽는다.
ARCHIVE_DAYS = 400


def day_entry(brief: dict, pulse: dict | None) -> dict:
    p = pulse or {}
    cs, rank = p.get("countries", {}), p.get("rank", {})
    row = lambda iso: [iso, cs[iso].get("g"), cs[iso].get("r"), cs[iso].get("n")]  # noqa: E731
    return {
        "items": ((brief.get("world") or {}).get("items") or [])[:6],
        "top": [row(i) for i in (rank.get("general") or [])[:10] if i in cs],
        "surge": [[i, cs[i].get("r"), cs[i].get("n")] for i in (rank.get("surge") or [])[:6] if i in cs],
        "n": (p.get("global") or {}).get("n"),
        "at": brief.get("at"),
        "asof": p.get("asof") or brief.get("asof"),
    }


def update_days(old: dict | None, day: str, entry: dict, keep: int = ARCHIVE_DAYS) -> dict:
    """그날 기록을 새 것으로 바꾼다(브리핑 줄이 없으면 그대로 둔다). 최근 keep일만 보관."""
    days = dict((old or {}).get("days") or {})
    if entry.get("items"):
        days[day] = entry
    return {"v": 1, "days": {d: days[d] for d in sorted(days)[-keep:]}}


COUNT_DAYS = 70  # 주간 리포트가 이번 주와 지난주를 비교할 수 있게 넉넉히


def update_counts(old: dict | None, dates: list, countries: dict, keep: int = COUNT_DAYS) -> dict:
    """나라별 날짜 기사 수(counts.json, 공개하지 않음). pulse.json의 days·나라별 s(날짜별 기사 수)로 그 날짜들을 덮어쓰고
    지난 날짜는 그대로 둔다. 주간 리포트가 월~일 합계를 낼 때 쓴다(pulse.json은 최근 7일뿐이라 월요일 아침엔 지난 월요일이 빠진다)."""
    days = dict((old or {}).get("days") or {})
    for i, d in enumerate(dates):
        days[d] = {iso: c["s"][i] for iso, c in countries.items() if len(c.get("s") or []) > i}
    return {"v": 1, "days": {d: days[d] for d in sorted(days)[-keep:]}}
