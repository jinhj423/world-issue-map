"""지난 주 주간 리포트 소급 작성(일회성) — GDELT 15분 원자료와 위키백과 날짜 페이지를 다시 받아 report.py와 같은 방법으로 쓴다.

주간 리포트는 날마다 쌓은 기록(days.json·hist.json, 12월 9일부터)으로 쓰는데, 그 전 주는 기록이 없다. 그래서 지난 날짜마다
 1) day: GDELT GKG(영어 + 번역) 15분 파일 96×2개를 받아 나라별 기사 수와 AI 재료용 기사 제목 표본을 만든다(collect.py와 같은 셈법).
 2) report: 날마다 나라별 AI 요약과 세계 브리핑을 쓴 뒤(brief.py와 같은 지시문), report.make_week로 주간 리포트를 쓴다.
 3) merge: 지금 weekly.json에 없는 주만 더한다(이미 있는 주는 건드리지 않는다).
자료가 없는 날을 지어내지 않는다: 파일이 90개 미만인 날은 빼고, 그 주에 남은 날이 4일 미만이면 그 주를 쓰지 않는다.
기사 제목은 AI 재료로만 쓰고 결과 파일에 남기지 않는다(day-*.json은 Actions 안에서만 오가고 공개 브랜치에 올리지 않는다).

사용:
  python3 pulse/collect/backfill.py day <KST 날짜> <폴더>
  python3 pulse/collect/backfill.py report <day 폴더> <월요일,월요일,…> <출력 weekly-back.json> [stories.json]
  python3 pulse/collect/backfill.py merge <weekly.json> <weekly-back.json>
"""
from __future__ import annotations

import html
import json
import os
import re
import statistics
import sys
import urllib.error
from collections import Counter, defaultdict
from concurrent.futures import ThreadPoolExecutor
from datetime import date, datetime, timedelta, timezone
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import brief as B  # noqa: E402
import collect as CO  # noqa: E402
import report as R  # noqa: E402
import translate as TR  # noqa: E402
import wiki as W  # noqa: E402

MIN_FILES = 90        # 하루 96개 중 이만큼은 있어야 그날을 쓴다(collect.py의 '완전한 날'과 같은 잣대)
PER_HOUR = 4          # 시간당 나라별 제목 표본(collect.py briefin과 같다)
TITLES_MAX = 25
TARGET_TOP, TARGET_SURGE = 35, 10
BASE_DAYS = 7


# ── 1) 하루치 GDELT ──
def stamps(day: str) -> list:
    """KST 날짜 하루에 해당하는 15분 파일 시각(UTC, 전날 15:00 ~ 그날 14:45)."""
    s = datetime.fromisoformat(day).replace(tzinfo=CO.KST).astimezone(timezone.utc)
    return [(s + timedelta(minutes=15 * i)).strftime("%Y%m%d%H%M%S") for i in range(96)]


def scan(rows, stamp: str, acc: dict) -> None:
    """GKG 행들 → acc["n"][나라] 기사 수(언급된 모든 나라), acc["t"][시간][주인공 나라] 제목(파일마다 나라별 2개)."""
    hk = stamp[:10]
    tpf: Counter = Counter()
    for row in rows:
        isos = set()
        for part in (row[9] or "").split(";"):
            f = part.split("#")
            if len(f) >= 3 and f[2] and CO.F2I.get(f[2]):
                isos.add(CO.F2I[f[2]])
        if not isos:
            continue
        for iso in isos:
            acc["n"][iso] = acc["n"].get(iso, 0) + 1
        url = (row[4] or "").strip()
        if not (url.startswith("http") and len(url) < 400 and not CO.NOT_ARTICLE.search(url)):
            continue
        prim, best = None, 10 ** 9
        for part in (row[10] or "").split(";"):
            f = part.split("#")
            if len(f) >= 9 and f[2] in CO.F2I:
                try:
                    off = int(f[8])
                except ValueError:
                    continue
                if off < best:
                    prim, best = CO.F2I[f[2]], off
        prim = prim or sorted(isos)[0]
        if tpf[prim] >= CO.TITLES_PER_FILE:
            continue
        tm = CO.TITLE_RE.search(row[26]) if len(row) > 26 else None
        title = re.sub(r"\s+", " ", html.unescape(tm.group(1))).strip() if tm else ""
        if 15 <= len(title) <= 200:
            xs = acc["t"].setdefault(hk, {}).setdefault(prim, [])
            if title not in xs:
                xs.append(title)
                tpf[prim] += 1


def day_main(day: str, folder: Path) -> None:
    acc = {"d": day, "n": {}, "t": {}, "files": {"en": 0, "tr": 0}}

    def fetch(job):
        kind, stamp = job
        try:
            return kind, stamp, CO.get(f"{CO.BASE}{stamp}.{CO.KINDS[kind]}", 120)
        except Exception as e:  # noqa: BLE001 — GDELT에 빠진 파일이 가끔 있다
            print(f"  - {stamp} {kind}: {e.__class__.__name__}")
            return kind, stamp, None

    jobs = [(k, s) for s in stamps(day) for k in ("en", "tr")]
    with ThreadPoolExecutor(6) as ex:
        for kind, stamp, blob in ex.map(fetch, jobs):
            if blob is None:
                continue
            try:
                scan(CO.rows_of(blob), stamp, acc)
                acc["files"][kind] += 1
            except Exception as e:  # noqa: BLE001
                print(f"  - {stamp} {kind} 읽기 실패: {e.__class__.__name__}")
    for hk in acc["t"]:
        for iso in acc["t"][hk]:
            acc["t"][hk][iso] = acc["t"][hk][iso][:PER_HOUR]
    folder.mkdir(parents=True, exist_ok=True)
    (folder / f"day-{day}.json").write_text(json.dumps(acc, ensure_ascii=False, separators=(",", ":")), "utf-8")
    print(f"{day}: 파일 영어 {acc['files']['en']}·번역 {acc['files']['tr']}, 나라 {len(acc['n'])}곳, 기사 {sum(acc['n'].values())}")


# ── 2) 리포트 ──
def full(dayj: dict) -> bool:
    f = dayj.get("files") or {}
    return f.get("en", 0) >= MIN_FILES and f.get("tr", 0) >= MIN_FILES


def pick_titles(by_hour: dict, iso: str, cap: int = TITLES_MAX) -> list:
    """하루 전체에 고르게: 최근 시간부터 시간마다 한 개씩 돌아가며 cap개까지."""
    hours = [by_hour[h].get(iso, []) for h in sorted(by_hour, reverse=True)]
    out, seen = [], set()
    for i in range(PER_HOUR):
        for xs in hours:
            if i < len(xs) and xs[i].lower()[:50] not in seen:
                seen.add(xs[i].lower()[:50])
                out.append(xs[i][:140])
                if len(out) >= cap:
                    return out
    return out


def surge_of(counts: dict, day: str) -> list:
    """그날 평소보다 크게 늘어난 나라 [[나라, 배수, 기사 수]] — collect.py 순위와 같은 잣대(평소 몫의 중앙값, 1.6배·100건 이상)."""
    cd = counts
    base = [(date.fromisoformat(day) - timedelta(days=i)).isoformat() for i in range(1, BASE_DAYS + 1)]
    base = [d for d in base if d in cd and sum(cd[d].values())]
    if len(base) < 3 or day not in cd:
        return []
    tot = sum(cd[day].values())
    out = []
    for iso, n in cd[day].items():
        if iso not in CO.ROWS:
            continue
        b = statistics.median(cd[d].get(iso, 0) / sum(cd[d].values()) for d in base) * tot
        if b >= 5 and n >= 100 and n / b >= 1.6:
            out.append([iso, round(n / b, 2), n])
    return sorted(out, key=lambda x: -x[1])[:6]


def wiki_days(dates: list) -> dict:
    """위키백과 Portal:Current events 날짜 페이지(UTC 날짜) → {날짜: [사건]}. 받지 못한 날은 빈 목록."""
    m = W.Matcher(CO.ROWS)
    out = {}
    for d in dates:
        try:
            raw = CO.get(W.raw_url(date.fromisoformat(d)), 30).decode("utf-8")
            out[d] = [{"text": it["text"], "c": m.find(it), "wt": it["wt"]} for it in W.parse(raw)]
        except (urllib.error.URLError, OSError, ValueError) as e:
            print(f"  ! 위키백과 {d}: {e.__class__.__name__}")
            out[d] = []
    return out


def world_items(res: dict, cs: dict, w: dict, ask) -> list:
    """brief.py와 같은 지시문으로 그날 세계 브리핑 5~6줄."""
    got = ask(B.PROMPT_W, {"나라별 요약": {iso: {"나라": cs[iso]["ko"], "요약": v["s"], "이슈": v.get("pts", [])} for iso, v in res.items()},
                           "위키백과 주요 사건": w["wiki"], "보도가 크게 늘어난 나라(코드, 이름, 평소 대비 배수)": w["surge"],
                           "위험 사건이 늘어난 나라(코드, 이름, 늘어난 사건 종류)": []})
    names = {iso: v["ko"] for iso, v in cs.items()} | {x[0]: x[1] for x in w["surge"]}
    items = []
    for it in (got or {}).get("items") or []:
        t = B.clean((it or {}).get("t"))
        c = [x for x in ((it or {}).get("c") or []) if isinstance(x, str) and x in names and names[x] in t][:3]
        if 10 <= len(t) <= 160:
            k = B.clean((it or {}).get("k"))
            items.append({"t": t, "c": c, **({"k": k} if k in B.CATS else {})})
    return items[:6]


def day_brief(day: str, dayj: dict, counts: dict, wk: dict, ask) -> tuple:
    """그날 나라별 AI 요약(hist 항목)과 세계 브리핑(days 항목)."""
    n = dayj["n"]
    surge = surge_of(counts, day)
    ko = lambda iso: CO.ROWS[iso]["ko"]  # noqa: E731
    wiki = wk.get((date.fromisoformat(day) - timedelta(days=1)).isoformat(), []) + wk.get(day, [])
    wiki_by = defaultdict(list)
    for it in wiki:
        for iso in it["c"]:
            wiki_by[iso].append(it["text"])
    top = [iso for iso, _ in sorted(n.items(), key=lambda x: -x[1]) if iso in CO.ROWS]
    targets = list(dict.fromkeys([i for i in R.ALWAYS if i in n] + top[:TARGET_TOP] + [x[0] for x in surge][:TARGET_SURGE]))
    rmap = {x[0]: x[1] for x in surge}
    cs = {}
    for iso in targets:
        t = pick_titles(dayj["t"], iso)
        if len(t) >= 5 and iso in CO.ROWS:
            cs[iso] = {"ko": ko(iso), "n": n.get(iso, 0), "r": rmap.get(iso), "e": [], "t": t, "w": wiki_by[iso][:4]}
    res = {}
    isos = list(cs)
    for i in range(0, len(isos), B.CHUNK):
        try:
            res.update(B.country_chunk(cs, isos[i:i + B.CHUNK]))  # brief.py와 같은 지시문·검사
        except Exception as e:  # noqa: BLE001
            print(f"  ! {day} 나라 요약 묶음 {i // B.CHUNK + 1}: {e.__class__.__name__}: {e}")
    items = []
    if res:
        try:
            items = world_items(res, cs, {"wiki": [x["text"] for x in wiki][:30], "surge": [[i, ko(i), r] for i, r, _ in surge]}, ask)
        except Exception as e:  # noqa: BLE001
            print(f"  ! {day} 세계 브리핑: {e.__class__.__name__}: {e}")
    print(f"  {day}: 나라 {len(cs)}곳 중 요약 {len(res)}곳, 세계 브리핑 {len(items)}줄, 급증 {[x[0] for x in surge]}")
    return ({iso: {"s": v["s"], "k": list(v.get("k") or [])} for iso, v in res.items()},
            {"items": items, "surge": surge})


def build_stories(wk: dict, dates: list, old: dict, ask) -> dict:
    """그 주 위키백과 사건을 문서별로(stories.json과 같은 모양). 이름은 지금 stories.json의 한국어 이름, 없으면 AI로 옮긴다."""
    s: dict = {}
    for d in dates:
        for it in wk.get(d, []):
            k = W.title_of(it.get("wt"))
            if k:
                s.setdefault(k, {"i": []})["i"].append({"d": d, "t": it["text"]})
    known = {k: v.get("k") for k, v in ((old or {}).get("s") or {}).items() if v.get("k")}
    top = sorted(s, key=lambda k: -len(s[k]["i"]))[:6]
    todo = {TR.key(k): k for k in top if k not in known}
    got = {}
    if todo:
        try:
            got = {todo[h]: v.strip() for h, v in (ask(TR.PROMPT, todo) or {}).items() if h in todo and isinstance(v, str) and v.strip()}
        except Exception as e:  # noqa: BLE001 — 이름을 못 옮기면 영어 문서 제목 그대로
            print(f"  ! 이슈 이름 옮기기: {e.__class__.__name__}: {e}")
    for k, v in s.items():
        v["k"] = known.get(k) or got.get(k) or k
    return {"s": s}


def week_report(start: str, days: dict, counts: dict, wk: dict, old_stories: dict, now: datetime) -> dict | None:
    ask = TR.ask  # 시험에서 TR.ask를 바꿔 끼운다
    dates = R.week_dates(start)
    have = [d for d in dates if d in days and full(days[d])]
    if len(have) < R.MIN_DAYS:
        print(f"{start}: 자료가 있는 날 {len(have)}일 — 쓰지 않음")
        return None
    dj, hist = {"days": {}}, {"days": {}}
    with ThreadPoolExecutor(3) as ex:
        for d, (h, e) in zip(have, ex.map(lambda d: day_brief(d, days[d], counts, wk, ask), have)):
            if h:
                hist["days"][d] = h
            if e["items"]:
                dj["days"][d] = e
    if len(dj["days"]) < R.MIN_DAYS:
        print(f"{start}: AI 브리핑이 된 날 {len(dj['days'])}일 — 쓰지 않음")
        return None
    names = {iso: r["ko"] for iso, r in CO.ROWS.items()}
    entry = R.make_week(start, dj, {"days": counts}, build_stories(wk, dates, old_stories, ask), hist, names, now, ask=ask)
    if entry:
        entry["bf"] = now.date().isoformat()  # 소급 작성 표시(화면에 '나중에 다시 받아 정리' 안내)
    return entry


def report_main(folder: Path, weeks: list, outp: Path, stories_p: Path | None) -> None:
    days = {}
    for p in sorted(folder.glob("**/day-*.json")):
        j = json.loads(p.read_text("utf-8"))
        days[j["d"]] = j
    counts = {d: {iso: n for iso, n in j["n"].items()} for d, j in days.items() if full(j)}
    print("받은 날:", ", ".join(f"{d}({j['files']['en']}/{j['files']['tr']})" for d, j in sorted(days.items())))
    all_dates = sorted({d for s in weeks for d in R.week_dates(s)})
    wd = [(date.fromisoformat(all_dates[0]) - timedelta(days=1)).isoformat()] + all_dates
    wk = wiki_days(wd)
    old_st = json.loads(stories_p.read_text("utf-8")) if stories_p and stories_p.exists() else {}
    now = datetime.now(CO.KST)
    out = json.loads(outp.read_text("utf-8")) if outp.exists() else {"v": 1, "weeks": {}}
    for s in weeks:
        if s in out["weeks"]:
            continue
        e = week_report(s, days, counts, wk, old_st, now)
        if e:
            out["weeks"][s] = e
            print(f"{s}: '{e['title']}' 이슈 {len(e['issues'])}개, 나라 문단 {len(e['cw'])}곳")
        outp.write_text(json.dumps(out, ensure_ascii=False, separators=(",", ":")), "utf-8")


# ── 3) 합치기 ──
def merge(weekly: dict, back: dict) -> tuple:
    """지금 weekly.json에 없는 주만 더한다. 단, 소급본(bf)끼리는 나라 문단이 더 많은 쪽으로 바꾼다(AI 한도에 걸려 덜 쓴 주 다시 쓰기).
    실시간으로 쓴 주는 건드리지 않는다. (새 weekly, 더하거나 바꾼 주 목록)"""
    w = dict(weekly or {"v": 1, "weeks": {}})
    ws = dict(w.get("weeks") or {})
    bw = (back or {}).get("weeks") or {}
    added = [k for k in sorted(bw) if k not in ws
             or (ws[k].get("bf") and bw[k].get("bf") and len(bw[k].get("cw") or {}) > len(ws[k].get("cw") or {}))]
    for k in added:
        ws[k] = back["weeks"][k]
    w["weeks"] = {k: ws[k] for k in sorted(ws)[-R.KEEP_WEEKS:]}
    w.setdefault("v", 1)
    return w, added


def main():
    cmd = sys.argv[1]
    if cmd == "day":
        day_main(sys.argv[2], Path(sys.argv[3]))
    elif cmd == "report":
        if not os.environ.get("CLAUDE_CODE_OAUTH_TOKEN"):
            sys.exit("CLAUDE_CODE_OAUTH_TOKEN 없음")
        report_main(Path(sys.argv[2]), [x for x in sys.argv[3].split(",") if x], Path(sys.argv[4]),
                    Path(sys.argv[5]) if len(sys.argv) > 5 else None)
    elif cmd == "check":  # 합칠 것이 남았으면 1로 끝난다(merge 워크플로의 확인용)
        wp, bp = Path(sys.argv[2]), Path(sys.argv[3])
        _, added = merge(json.loads(wp.read_text("utf-8")) if wp.exists() else {}, json.loads(bp.read_text("utf-8")))
        print("남은 주:", added or "없음")
        sys.exit(1 if added else 0)
    elif cmd == "merge":
        wp, bp = Path(sys.argv[2]), Path(sys.argv[3])
        w, added = merge(json.loads(wp.read_text("utf-8")) if wp.exists() else {}, json.loads(bp.read_text("utf-8")))
        wp.write_text(json.dumps(w, ensure_ascii=False, separators=(",", ":")), "utf-8")
        print("더한 주:", added or "없음")


if __name__ == "__main__":
    main()
