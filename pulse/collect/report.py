"""주간 리포트(weekly.json): 월요일마다 지난주(월~일, 한국 날짜)를 AI가 한 편으로 정리한다 — Claude 구독 열쇠로 주 1회.

재료(모두 우리가 모은 자료): 날짜별 AI 세계 브리핑(days.json), 나라별 날짜 기사 수(counts.json), 평소보다 크게 늘어난 나라(days.json),
이어지는 이슈(stories.json, 위키백과), 주요 나라 날짜별 AI 요약(hist.json). 숫자 칸(많이 다룬 나라·늘어난 곳·이어진 이슈)은
AI 없이 계산하고, AI는 제목·흐름 요약·큰 이슈 5개와 나라별 '지난주 흐름' 문단만 쓴다.

- 그 주의 기록(days.json)이 4일 이상일 때만 쓴다(첫 주는 12월 9일부터 기록).
- 실패하면 1시간 뒤 다시 해 본다.

사용: python3 pulse/collect/report.py <작업 폴더>   (바뀌면 .changed를 만든다)
"""
from __future__ import annotations

import json
import os
import sys
from collections import defaultdict
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent))
import translate as TR  # noqa: E402

KST = ZoneInfo("Asia/Seoul")
MIN_DAYS = 4
RETRY = timedelta(hours=1)
KEEP_WEEKS = 520  # 10년. 줄이면 소급해 둔 옛 주부터 지워진다
CW_TOP = 30
CW_CHUNK = 15
ALWAYS = ["KR", "KP", "US", "CN", "JP", "RU", "UA", "TW", "IL", "IR"]
CATS = ["분쟁·안보", "정치·선거", "시위·불안", "외교", "경제·시장", "사회·사건", "재난·사고", "보건", "과학·기술", "문화·스포츠"]

PROMPT_WEEK = """아래 JSON은 월드펄스가 지난주(월~일) 모은 자료입니다: 날마다 쓴 AI 세계 브리핑, 많이 다룬 나라와 주간 기사 수,
평소보다 크게 늘었던 나라, 위키백과 편집자들이 정리한 이어진 이슈, 주요 나라의 날짜별 AI 요약.
이 자료만 근거로 한국 독자를 위한 주간 리포트를 쓰고, 아래 모양의 JSON 객체 하나만 출력하세요. 설명·코드 블록 표시는 쓰지 마세요.
{"title": "한 주를 대표하는 제목(30자 안팎)", "lead": "한 주의 큰 흐름 2~3문장",
 "issues": [{"h": "소제목(20자 안팎)", "t": "무슨 일이 있었고 한 주 동안 어떻게 흘러갔는지 2~3문장", "c": ["관련 나라 ISO 코드"], "k": "분야"}]}
- issues는 중요한 순서로 5개. 같은 이슈를 둘로 나누지 말고, 여러 날 이어진 이슈는 처음과 끝이 드러나게 씁니다.
- k는 다음 중 하나: 분쟁·안보, 정치·선거, 시위·불안, 외교, 경제·시장, 사회·사건, 재난·사고, 보건, 과학·기술, 문화·스포츠.
- c에는 그 이슈 문장에 이름이 나오는 나라의 코드만 넣습니다.
- 문장은 '~했습니다'처럼 합니다체. 자료에 없는 사실·숫자·전망은 쓰지 않고, 투자 권유나 예측은 하지 않습니다.
- 개인·기업의 평판에 관한 내용은 '~했다는 보도가 나왔습니다'처럼 씁니다.

"""

PROMPT_CW = """아래 JSON은 나라마다 지난주(월~일) 날짜별 AI 요약(그날 그 나라를 다룬 기사 제목을 읽고 쓴 한 줄)과 핵심어입니다.
나라마다 한 주의 흐름을 2~3문장(150자 안팎)으로 정리해, 나라 코드를 키로 하고 문단을 값으로 하는 JSON 객체 하나만 출력하세요.
설명·코드 블록 표시는 쓰지 마세요. 합니다체로 쓰고, 자료에 없는 내용·전망은 쓰지 않으며,
개인·기업의 평판에 관한 내용은 '~했다는 보도가 나왔습니다'처럼 씁니다.

"""


def monday(d: date) -> date:
    return d - timedelta(days=d.weekday())


def week_dates(start: str) -> list:
    s = date.fromisoformat(start)
    return [(s + timedelta(days=i)).isoformat() for i in range(7)]


def due_week(today: date, avail: list, have: set) -> str | None:
    """지금 써야 할 주(지난주 월요일 날짜). 이미 썼거나 그 주 기록이 MIN_DAYS일 미만이면 None."""
    start = (monday(today) - timedelta(days=7)).isoformat()
    if start in have:
        return None
    ds = set(week_dates(start))
    return start if sum(1 for d in avail if d in ds) >= MIN_DAYS else None


def stats(start: str, counts: dict, days: dict, stories: dict) -> dict:
    """AI 없이 계산하는 칸: 많이 다룬 나라(주간 합계, 지난주 대비 하루 평균 배수), 평소보다 크게 늘었던 곳, 이어진 이슈."""
    dates = week_dates(start)
    prev = week_dates((date.fromisoformat(start) - timedelta(days=7)).isoformat())
    cd = counts.get("days") or {}

    def total(ds):
        got = [cd[d] for d in ds if d in cd]
        out = defaultdict(int)
        for x in got:
            for iso, n in x.items():
                out[iso] += n
        return out, len(got)

    now_t, now_n = total(dates)
    prev_t, prev_n = total(prev)

    def vs(iso, n):  # 지난주 대비(하루 평균끼리 비교, 두 주 모두 MIN_DAYS일 이상 있을 때만)
        if now_n < MIN_DAYS or prev_n < MIN_DAYS or not prev_t.get(iso):
            return None
        return round((n / now_n) / (prev_t[iso] / prev_n), 2)

    top = [[iso, n, vs(iso, n)] for iso, n in sorted(now_t.items(), key=lambda x: -x[1])[:10]]
    sg = defaultdict(lambda: [0, 0.0, 0.0])  # 날 수, 배수 합, 최대 배수
    for d in dates:
        for iso, r, *_ in ((days.get("days") or {}).get(d) or {}).get("surge") or []:
            x = sg[iso]
            x[0] += 1
            x[1] += r
            x[2] = max(x[2], r)
    surge = [[iso, x[0], round(x[2], 1)] for iso, x in sorted(sg.items(), key=lambda kv: -kv[1][1])[:8]]
    ds = set(dates)
    st = []
    for k, v in (stories.get("s") or {}).items():
        n = sum(1 for it in v.get("i", []) if it.get("d") in ds)
        if n:
            st.append([k, v.get("k") or k, n])
    st.sort(key=lambda x: -x[2])
    return {"dates": dates, "top": top, "surge": surge, "stories": st[:6]}


def _s(v) -> str:
    return " ".join(v.split()).strip().strip('"“”') if isinstance(v, str) else ""


def clean_report(got: dict, names: dict) -> dict | None:
    """AI 답 검사: 제목·흐름 요약이 있어야 하고, 이슈는 소제목과 문장이 있는 것만 5개까지. 나라는 문장에 이름이 나올 때만."""
    title, lead = _s((got or {}).get("title")), _s((got or {}).get("lead"))
    if not title or len(title) > 60 or len(lead) < 20:
        return None
    issues = []
    for it in (got or {}).get("issues") or []:
        h, t = _s((it or {}).get("h")), _s((it or {}).get("t"))
        if not h or len(h) > 40 or not 10 <= len(t) <= 400:
            continue
        c = [x for x in ((it or {}).get("c") or []) if isinstance(x, str) and x in names and names[x] in h + t][:4]
        k = _s((it or {}).get("k"))
        issues.append({"h": h, "t": t, "c": c, **({"k": k} if k in CATS else {})})
    if not issues:
        return None
    return {"title": title, "lead": lead, "issues": issues[:5]}


def clean_cw(got: dict, isos: list) -> dict:
    out = {}
    for iso in isos:
        t = _s((got or {}).get(iso))
        if 20 <= len(t) <= 300:
            out[iso] = t
    return out


def _md(d: str) -> str:
    return f"{int(d[5:7])}월 {int(d[8:10])}일"


def make_week(wk: str, dj: dict, counts: dict, stories: dict, hist: dict, names: dict, now: datetime, ask=None) -> dict | None:
    """한 주(wk = 월요일 날짜)의 리포트 항목. AI 답이 쓸 만하지 않으면 None. backfill.py도 지난 주를 쓸 때 부른다."""
    ask = ask or TR.ask
    st = stats(wk, counts, dj, stories)
    dates = st["dates"]
    hd = hist.get("days") or {}
    top_isos = [x[0] for x in st["top"]]
    payload = {
        "기간": f"{_md(dates[0])}~{_md(dates[-1])}",
        "날짜별 AI 세계 브리핑": {d: [it.get("t") for it in (dj["days"].get(d) or {}).get("items", [])] for d in dates if d in dj.get("days", {})},
        "많이 다룬 나라(코드, 이름, 주간 기사 수, 지난주 대비 하루 평균 배수)": [[iso, names.get(iso, iso), n, p] for iso, n, p in st["top"]],
        "평소보다 크게 늘었던 나라(코드, 이름, 늘어난 날 수, 최대 배수)": [[iso, names.get(iso, iso), k, r] for iso, k, r in st["surge"]],
        "이어진 이슈(위키백과, 이름과 그 주 사건 줄)": [{"이름": name, "사건": [it.get("t") for it in (stories["s"][k]["i"]) if it.get("d") in dates][:4]}
                                         for k, name, _ in st["stories"]],
        "주요 나라 날짜별 AI 요약": {names.get(iso, iso): {d: (hd.get(d) or {}).get(iso, {}).get("s") for d in dates if (hd.get(d) or {}).get(iso)}
                              for iso in top_isos[:12]},
    }
    rep = None
    try:
        rep = clean_report(ask(PROMPT_WEEK, payload), names)
    except Exception as e:  # noqa: BLE001
        print(f"  ! 주간 리포트: {e.__class__.__name__}: {e}")
    if not rep:
        return None
    # 나라별 지난주 흐름: 그 주 기사 수 상위 + 늘 보는 나라 중 날짜별 요약이 3일 이상인 곳
    week_n = {iso: n for iso, n, _ in st["top"]}
    cd = counts.get("days") or {}
    tot = defaultdict(int)
    for d in dates:
        for iso, n in (cd.get(d) or {}).items():
            tot[iso] += n
    cand = list(dict.fromkeys([i for i in ALWAYS] + [i for i, _ in sorted(tot.items(), key=lambda x: -x[1])][:CW_TOP] + list(week_n)))
    cw_in = {}
    for iso in cand:
        xs = {d: {"요약": (hd.get(d) or {})[iso].get("s"), "핵심어": (hd.get(d) or {})[iso].get("k", [])} for d in dates if iso in (hd.get(d) or {})}
        if len(xs) >= 3:
            cw_in[iso] = {"나라": names.get(iso, iso), "날짜별": xs}
    cw = {}
    isos = list(cw_in)
    for i in range(0, len(isos), CW_CHUNK):
        part = isos[i:i + CW_CHUNK]
        try:
            cw.update(clean_cw(ask(PROMPT_CW, {k: cw_in[k] for k in part}), part))
        except Exception as e:  # noqa: BLE001 — 나라 문단이 안 돼도 리포트는 낸다
            print(f"  ! 나라별 지난주 흐름 묶음 {i // CW_CHUNK + 1}: {e.__class__.__name__}: {e}")
    return {"start": wk, "end": dates[-1], "at": now.isoformat(timespec="minutes"),
            "days": sum(1 for d in dates if d in (dj.get("days") or {})), **rep, "stats": st, "cw": cw}


def main():
    out = Path(sys.argv[1])
    if not os.environ.get("CLAUDE_CODE_OAUTH_TOKEN"):
        return

    def load(name, default):
        p = out / name
        try:
            return json.loads(p.read_text("utf-8")) if p.exists() else default
        except Exception:  # noqa: BLE001
            return default

    dj, wp = load("days.json", {}), out / "weekly.json"
    weekly = load("weekly.json", {"v": 1, "weeks": {}})
    now = datetime.now(KST)
    wk = due_week(now.date(), list((dj.get("days") or {}).keys()), set(weekly.get("weeks") or {}))
    if not wk:
        return
    tried = (weekly.get("try") or {}).get(wk)
    if tried and now - datetime.fromisoformat(tried) < RETRY:
        return
    weekly.setdefault("try", {})[wk] = now.isoformat(timespec="minutes")
    counts, stories, hist, pulse = load("counts.json", {}), load("stories.json", {}), load("hist.json", {}), load("pulse.json", {})
    meta = pulse.get("meta") or {}
    names = {iso: m.get("ko") or iso for iso, m in meta.items()}
    entry = make_week(wk, dj, counts, stories, hist, names, now)
    if not entry:
        print(f"  ! 주간 리포트 {wk}: 쓸 만한 답이 없음(1시간 뒤 다시)")
        wp.write_text(json.dumps(weekly, ensure_ascii=False, separators=(",", ":")), "utf-8")
        (out / ".changed").write_text("1")
        return
    weekly.setdefault("weeks", {})[wk] = entry
    weekly["weeks"] = {k: weekly["weeks"][k] for k in sorted(weekly["weeks"])[-KEEP_WEEKS:]}
    weekly["try"] = {}
    wp.write_text(json.dumps(weekly, ensure_ascii=False, separators=(",", ":")), "utf-8")
    (out / ".changed").write_text("1")
    print(f"weekly.json: {wk} 주간 리포트, 나라 문단 {len(entry['cw'])}곳")


def slim(weekly: dict) -> dict:
    """화면용 weeks.json: 나라별 문단(cw)은 가장 최근 주만 화면에 쓰므로 나머지 주에서는 뺀다(용량 약 70% 감소). 원본은 weekly.json."""
    ws = weekly.get("weeks") or {}
    last = max(ws, default=None)
    return {"v": weekly.get("v", 1), "weeks": {k: v if k == last else {a: b for a, b in v.items() if a != "cw"} for k, v in ws.items()}}


def slim_main(folder: Path) -> None:
    p = folder / "weekly.json"
    if p.exists():
        (folder / "weeks.json").write_text(json.dumps(slim(json.loads(p.read_text("utf-8"))), ensure_ascii=False, separators=(",", ":")), "utf-8")


if __name__ == "__main__":
    slim_main(Path(sys.argv[2])) if sys.argv[1] == "slim" else main()
