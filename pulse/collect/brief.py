"""AI 요약 — 기사 제목 표본과 위키백과 사건 문장을 Claude가 읽고, 지금 무엇이 보도되는지 우리 말로 새로 쓴다.

재료: collect.py가 만든 briefin.json(나라마다 최근 기사 제목 최대 25개·위키백과 사건·늘어난 사건 종류, 공개하지 않음).
결과: brief.json — 화면에는 이것만 싣는다.
  countries: {ISO: {s: 한 줄 요약, pts: 이슈 2~3줄, k: 핵심어, m: 읽은 제목 수}}
  world: {items: [{t: 문장, c: [ISO…]}]} — 첫 화면 'AI 세계 브리핑'
원칙: 기사 제목 문장은 화면에 옮기지 않는다(언론사 표현 보호, 구글 광고 '복제 콘텐츠' 정책). 여러 제목에서 겹치는 사실을
뽑아 직접 쓴 문장만, 원인 추측·평가·전망 없이. 한국어 제목과 15자 넘게 그대로 겹치는 문장은 버린다.
Claude 구독 열쇠(CLAUDE_CODE_OAUTH_TOKEN)로 2시간마다: 나라 35곳씩 나눠 묻고, 그 결과로 세계 브리핑을 한 번 더 묻는다.

사용: python3 pulse/collect/brief.py <작업 폴더>   (바뀌면 .changed를 만든다)
"""
from __future__ import annotations

import json
import os
import re
import sys
from datetime import datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent))
import translate as TR  # noqa: E402
import weekly as WK  # noqa: E402

KST = ZoneInfo("Asia/Seoul")
WAIT = timedelta(hours=2)
KEEP = timedelta(hours=6)      # 이번에 못 쓴 나라는 6시간 안의 지난 요약을 그대로 둔다
CHUNK = 35
VER = 5                        # 형식이 바뀌면 올려서 기다리지 않고 바로 다시 쓴다(5: 투자자판 inv 추가)
RULES = """- 여러 제목에서 되풀이되거나 위키백과 사건 문장으로 확인되는 일을 먼저 씁니다. 한 제목에만 나온 일은 빼도 됩니다.
- 기사 제목의 문장이나 독특한 표현을 그대로 옮기지 말고, 사실만 뽑아 직접 쓴 문장으로 씁니다. 따옴표 인용은 쓰지 않습니다.
- 제목에 없는 내용, 원인 추측, 평가, 전망은 쓰지 않습니다. 숫자는 제목에 나온 것만 씁니다.
- 범죄·의혹·사고 책임처럼 사람의 평판에 관한 내용은 단정하지 말고 '~했다는 보도가 나왔습니다'처럼 보도로 씁니다.
- 합니다체, 사람·지명·단체 이름은 국내 언론 표기를 따릅니다."""
PROMPT_C = """아래 JSON은 나라마다 최근 24시간 동안 그 나라를 다룬 전 세계 기사 제목 일부(여러 언어 표본, 최신순), 같은 기간 위키백과 주요 사건 문장, 평소보다 늘어난 사건 종류와 통계입니다.
나라마다 지금 무엇이 보도되고 있는지 한국어로 정리해, 같은 나라 코드를 키로 쓴 JSON 객체 하나만 출력하세요. 설명이나 코드 블록 표시는 쓰지 마세요.
형식: {"US": {"s": "한 줄 요약", "pts": ["이슈 한 줄", "이슈 한 줄"], "k": ["핵심어", "핵심어"]}}
- s: 그 나라 보도의 큰 흐름 한 문장, 90자 안.
- pts: 서로 다른 이슈 2~3개, 각각 무엇이 있었는지 한 문장(70자 안). 이슈가 하나뿐이면 1개도 됩니다.
- 제목들이 서로 관련 없이 흩어져 있으면 s를 '뚜렷한 한 가지 이슈 없이 여러 소식이 섞여 있습니다'처럼 쓰고 pts에 눈에 띄는 것만 적습니다.
- k: 핵심어 2~3개, 각각 10자 안의 명사.
""" + RULES + "\n\n"
PROMPT_W = """아래 JSON은 나라별 보도 요약(우리가 쓴 것), 위키백과 오늘의 주요 사건 문장, 평소보다 보도가 크게 늘어난 나라와 위험 사건이 늘어난 나라입니다.
이것만 바탕으로 '오늘 세계에서 많이 보도된 일' 5~6개를 골라 한국어로 정리해, JSON 객체 하나만 출력하세요. 설명이나 코드 블록 표시는 쓰지 마세요.
형식: {"items": [{"t": "한 문장(100자 안)", "c": ["관련 나라 코드", "..."], "k": "분야"}]}
- 여러 나라에 걸친 큰 일, 보도가 크게 늘어난 일, 무력 충돌·제재·재난처럼 영향이 큰 일을 먼저 고릅니다. 스포츠·연예는 아주 크게 다뤄질 때만.
- c에는 위 자료에 나온 나라 코드만, 관련이 큰 순서로 1~3개.
- k는 그 일의 분야 하나: 분쟁·안보, 정치·선거, 시위·불안, 외교, 경제·시장, 사회·사건, 재난·사고, 보건, 과학·기술, 문화·스포츠 중에서 고릅니다.
""" + RULES + "\n\n"
# 투자자판 '시장에 닿는 이슈'(2026-12-13 사용자 결정: 사실 + 닿는 시장 분야 + 번지면/가라앉으면 나올 보도 + 관련 일정, 방향 예측 없음)
FIELDS = ["원유·가스", "해운·물류", "반도체·기술", "무역·관세", "금리·중앙은행", "환율", "국채·재정", "원자재·곡물", "방위산업",
          "금융·은행", "소비·내수", "자동차", "부동산", "정치 불확실성"]
PROMPT_I = """아래 JSON은 나라별 보도 요약(우리가 쓴 것), 오늘 많이 보도된 일, 시장 관련 기사가 몰리거나 늘어난 나라, 위험 사건이 늘어난 나라, 앞으로 3주 경제 일정입니다.
이것만 바탕으로 '시장에 닿는 이슈' 3~5개를 골라 한국어로 정리해, JSON 객체 하나만 출력하세요. 설명이나 코드 블록 표시는 쓰지 마세요.
형식: {"items": [{"t": "이슈 이름", "s": "무슨 일", "c": ["나라 코드"], "f": ["닿는 분야"], "up": "번지면 나올 보도", "dn": "가라앉으면 나올 보도", "cal": ["일정 id"]}]}
- 고르는 기준: 에너지·해운·무역·금리·환율·재정처럼 시장과 맞닿은 분야에 걸린 일, 보도가 크게 늘어난 일. 스포츠·연예·사건사고는 고르지 않습니다.
- 한 이슈에는 한 가지 일만 씁니다. 다른 나라의 관련 없는 소식을 한 이슈에 덧붙이지 않습니다.
- t: 이슈 이름, 20자 안의 명사구. s: 지금까지 보도된 사실 한두 문장(110자 안), c의 나라 이름을 문장에 씁니다(정상 이름만 쓰지 말고 나라 이름도).
- c: 위 자료에 나온 나라 코드만, 관련이 큰 순서로 1~3개.
- f: 이 일이 닿는 시장 분야 1~3개, 다음 중에서만 고릅니다: """ + ", ".join(FIELDS) + """.
- up: 이 일이 번질 때 앞으로 나올 수 있는 보도의 종류(예: '추가 피격, 통항 중단 발표'), 45자 안. dn: 가라앉을 때 나올 수 있는 보도의 종류, 45자 안.
  어느 쪽이 될지, 가격·지수가 오르거나 내릴지는 쓰지 않습니다. 관찰할 사건만 씁니다.
- cal: 위 경제 일정 중 이 일과 직접 이어지는 것의 id(예: 금리에 닿는 일 ↔ 그 나라 중앙은행 금리 결정, 원유·해운에 닿는 일 ↔ 미국 주간 원유 재고). 억지로 잇지 말고 없으면 빈 목록.
- s에는 보도된 사실만 쓰고, 기사 수·평소 대비 배수 같은 통계 숫자는 쓰지 않습니다. 시장과 거리가 먼 사고·사건은 고르지 않습니다.
- 매수·매도·추천·목표가·수익·유불리, 가격 방향(오름·내림·상승·하락·반등), 전망·가능성 판단은 쓰지 않습니다.
""" + RULES + "\n\n"
ADVICE = re.compile(r"매수|매도|추천|목표가|수익|손절|유리|불리|사야|팔아|비중|저가|고점|저점|전망|예상됩니다|가능성이 (높|크)|오를 것|내릴 것")
DIRECTION = re.compile(r"오르|오름|내리|내림|상승|하락|반등|급등|급락|폭등|폭락|강세|약세|압력|호재|악재|기대")


STAT = re.compile(r"기사 수|기사가 \d|평소의 [\d.]+배|\d+\.\d+배")
# 일정 ↔ 닿는 분야: 이 분야가 있을 때만 그 일정을 이어 준다(AI가 아무 일정이나 붙이는 것 막기)
CAL_FIELDS = [(r"금리|FOMC|금통위|베이지북|의사록", {"금리·중앙은행", "환율", "국채·재정"}),
              (r"물가|CPI|PCE|PPI|고용|소매판매", {"금리·중앙은행", "소비·내수", "환율"}),
              (r"수출입|무역수지", {"무역·관세", "반도체·기술", "자동차"}),
              (r"내구재|주택|GDP", {"소비·내수", "부동산", "금리·중앙은행"}),
              (r"원유 재고|OPEC", {"원유·가스", "해운·물류", "원자재·곡물"})]


def cal_fits(title: str, fields: list[str]) -> bool:
    return any(re.search(p, title) and set(fields) & ok for p, ok in CAL_FIELDS)


EURO = {"AT", "BE", "HR", "CY", "EE", "FI", "FR", "DE", "GR", "IE", "IT", "LV", "LT", "LU", "MT", "NL", "PT", "SK", "SI", "ES", "BG"}
GLOBAL_CAL = re.compile(r"원유 재고|OPEC")  # 나라와 상관없이 그 분야면 잇는 일정


def auto_cal(c: list[str], f: list[str], cal: dict) -> list[str]:
    """AI가 일정을 잇지 않았을 때: 날짜순 일정 중 분야가 맞고, 같은 나라(유로존은 유럽중앙은행)이거나 원유 재고 같은 공통 일정인 첫 하나."""
    cs = set(c) | ({"EU"} if set(c) & EURO else set())
    for i, (title, country) in cal.items():
        if cal_fits(title, f) and (country in cs or GLOBAL_CAL.search(title)):
            return [i]
    return []


def inv_items(got: dict, names: dict, cal: dict) -> list[dict]:
    """cal: {일정 id: (이름, 나라)}."""
    """AI 답에서 규칙에 맞는 이슈만 남긴다(분야는 정해 둔 목록, 나라·일정은 준 것만, 권유·방향 표현이 있으면 통째로 버림)."""
    out = []
    for it in (got or {}).get("items") or []:
        if not isinstance(it, dict):
            continue
        t, s, up, dn = (clean(it.get(k)) for k in ("t", "s", "up", "dn"))
        f = [x for x in (it.get("f") or []) if x in FIELDS][:3]
        if not (2 <= len(t) <= 24 and 10 <= len(s) <= 150 and 4 <= len(up) <= 60 and 4 <= len(dn) <= 60 and f):
            continue
        if any(ADVICE.search(x) for x in (t, s, up, dn)) or any(DIRECTION.search(x) for x in (t, up, dn)):
            continue
        if STAT.search(s):
            continue
        c = [x for x in (it.get("c") or []) if isinstance(x, str) and x in names]
        c = [x for x in c if names[x] in t + s][:3] or c[:1]  # 문장에 이름이 나오는 나라만(엉뚱한 국기 막기)
        k = [x for x in (it.get("cal") or []) if isinstance(x, str) and x in cal and cal_fits(cal[x][0], f)][:2] or auto_cal(c, f, cal)
        out.append({"t": t, "s": s, "c": c, "f": f, "up": up, "dn": dn, "cal": k})
        if len(out) == 5:
            break
    return out


CATS = ["분쟁·안보", "정치·선거", "시위·불안", "외교", "경제·시장", "사회·사건", "재난·사고", "보건", "과학·기술", "문화·스포츠"]
HANGUL = re.compile(r"[가-힣]")


def copied(s: str, titles: list[str]) -> bool:
    """한국어 제목과 15자 넘게 그대로 겹치면 True(띄어쓰기 무시)."""
    a = re.sub(r"\s+", "", s)
    for t in titles:
        if not HANGUL.search(t):
            continue
        b = re.sub(r"\s+", "", t)
        if any(b[i:i + 16] in a for i in range(0, max(1, len(b) - 15))):
            return True
    return False


def clean(v) -> str:
    return (v or "").strip().strip('"“”') if isinstance(v, str) else ""


def country_chunk(cs: dict, isos: list[str]) -> dict:
    payload = {iso: {"나라": cs[iso]["ko"], "24시간 기사 수": cs[iso]["n"], "평소 대비": cs[iso]["r"],
                     "늘어난 사건 종류(이름, 기사 수, 평소 대비)": cs[iso]["e"], "위키백과 사건": cs[iso].get("w", []),
                     "기사 제목": cs[iso]["t"]} for iso in isos}
    got = TR.ask(PROMPT_C, payload)
    res = {}
    for iso, v in got.items():
        if iso not in cs or not isinstance(v, dict):
            continue
        titles = cs[iso]["t"]
        s = clean(v.get("s"))
        pts = [clean(x) for x in (v.get("pts") or []) if 8 <= len(clean(x)) <= 120 and not copied(clean(x), titles)][:3]
        k = [clean(x) for x in (v.get("k") or []) if 0 < len(clean(x)) <= 15][:3]
        if 10 <= len(s) <= 160 and not copied(s, titles):
            res[iso] = {"s": s, "pts": pts, "k": k, "m": len(titles)}
    return res


def carry_since(new: list[dict], old: list[dict], old_at: str, now: str) -> None:
    """지난 정리에 나라와 분야가 하나씩 겹치는 이슈가 있으면 그 '처음 본 시각'을 물려받고, 없으면 지금부터 센다."""
    for it in new:
        hit = next((o for o in old if set(o.get("c") or []) & set(it.get("c") or []) and set(o.get("f") or []) & set(it.get("f") or [])), None)
        it["since"] = (hit.get("since") or old_at) if hit else now


def invest_issues(out: Path, cs: dict, res: dict, world, w: dict) -> dict | None:
    """투자자판 '시장에 닿는 이슈' — 나라 요약·세계 브리핑·시장 기사 통계·3주 경제 일정을 한 번 더 묻는다."""
    try:
        pulse = json.loads((out / "pulse.json").read_text("utf-8"))
        cal = json.loads((out / "calendar.json").read_text("utf-8")) if (out / "calendar.json").exists() else {"items": []}
    except (OSError, ValueError):
        return None
    today = datetime.now(KST).date().isoformat()
    end = (datetime.now(KST) + timedelta(days=21)).date().isoformat()
    upcoming = [x for x in cal.get("items", []) if today <= x["date"] <= end and x.get("cat") != "market"][:30]
    calmap = {x["id"]: (x["title"], x.get("country")) for x in upcoming}
    pc = pulse.get("countries", {})
    names = {iso: v["ko"] for iso, v in cs.items()} | {iso: m.get("ko", iso) for iso, m in pulse.get("meta", {}).items()}
    mk = lambda iso: {"나라": names.get(iso, iso), "시장 기사": pc[iso].get("i"), "평소 대비": pc[iso].get("ir"),  # noqa: E731
                      "분야별 기사": {pulse["cats"][k]: pc[iso].get("c", {}).get(k) for k in pulse.get("invest_cats", [])}}
    payload = {"나라별 요약": {iso: {"나라": names.get(iso, iso), "요약": v["s"], "이슈": v.get("pts", [])} for iso, v in res.items()},
               "오늘 많이 보도된 일": [x["t"] for x in (world or {}).get("items", [])],
               "시장 기사가 많은 나라": {iso: mk(iso) for iso in pulse["rank"].get("invest", [])[:12] if iso in pc},
               "시장 기사가 평소보다 늘어난 나라": {iso: mk(iso) for iso in pulse["rank"].get("surge", [])[:8] if iso in pc},
               "위험 사건이 늘어난 나라(코드, 이름, 늘어난 사건 종류)": w.get("alert", []),
               "앞으로 3주 경제 일정(id, 날짜, 이름)": [[x["id"], x["date"], x["title"]] for x in upcoming]}
    try:
        items = inv_items(TR.ask(PROMPT_I, payload), names, calmap)
    except Exception as e:  # noqa: BLE001
        print(f"  ! AI 투자자 이슈: {e.__class__.__name__}: {e}")
        return None
    titles = [t for v in cs.values() for t in v.get("t", [])]
    items = [x for x in items if not copied(x["s"], titles)]
    print(f"AI 투자자 이슈: {len(items)}개")
    return {"items": items} if items else None


def main():
    out = Path(sys.argv[1])
    bi, bp = out / "briefin.json", out / "brief.json"
    if not bi.exists():
        return
    old = json.loads(bp.read_text("utf-8")) if bp.exists() else {}
    now = datetime.now(KST)
    if old.get("v") == VER and now - datetime.fromisoformat(old["at"]) < WAIT:
        return
    if not os.environ.get("CLAUDE_CODE_OAUTH_TOKEN"):
        print("AI 요약 건너뜀: CLAUDE_CODE_OAUTH_TOKEN 없음")
        return
    data = json.loads(bi.read_text("utf-8"))
    cs = data.get("countries", {})
    if len(cs) < 15:
        # 제목 표본이 쌓이기 전(처음 몇 시간)에는 기다린다. 시각을 남기지 않아 다음 실행에서 다시 본다.
        print(f"AI 요약 미룸: 제목이 충분한 나라 {len(cs)}곳")
        return
    isos = list(cs)
    res, failed = {}, 0
    for i in range(0, len(isos), CHUNK):
        try:
            res.update(country_chunk(cs, isos[i:i + CHUNK]))
        except Exception as e:  # noqa: BLE001 — 한 묶음이 안 돼도 나머지는 쓴다
            failed += 1
            print(f"  ! AI 요약 묶음 {i // CHUNK + 1}: {e.__class__.__name__}: {e}")
    if not res:
        print("  ! AI 요약: 쓸 만한 답이 없음")
        return
    # 이번에 못 쓴 나라는 6시간 안의 지난 요약을 남긴다
    if old.get("v") == VER and now - datetime.fromisoformat(old["at"]) < KEEP:
        for iso, v in (old.get("countries") or {}).items():
            res.setdefault(iso, v)
    world = old.get("world") if old.get("world") and failed else None
    w = data.get("world", {})
    try:
        got = TR.ask(PROMPT_W, {"나라별 요약": {iso: {"나라": cs[iso]["ko"] if iso in cs else iso, "요약": v["s"], "이슈": v.get("pts", [])}
                                            for iso, v in res.items()},
                                "위키백과 주요 사건": w.get("wiki", []), "보도가 크게 늘어난 나라(코드, 이름, 평소 대비 배수)": w.get("surge", []),
                                "위험 사건이 늘어난 나라(코드, 이름, 늘어난 사건 종류)": w.get("alert", [])})
        # 나라 코드는 문장에 그 나라 이름이 실제로 나올 때만 붙인다(엉뚱한 나라 국기가 붙지 않게)
        names = {iso: v["ko"] for iso, v in cs.items()} | {x[0]: x[1] for x in w.get("surge", []) + w.get("alert", []) if x}
        items = []
        for it in got.get("items") or []:
            t = clean((it or {}).get("t"))
            c = [x for x in ((it or {}).get("c") or []) if isinstance(x, str) and x in names and names[x] in t][:3]
            if 10 <= len(t) <= 160:
                k = clean((it or {}).get("k"))
                items.append({"t": t, "c": c, **({"k": k} if k in CATS else {})})
        if items:
            world = {"items": items[:6]}
    except Exception as e:  # noqa: BLE001
        print(f"  ! AI 세계 브리핑: {e.__class__.__name__}: {e}")
    inv = invest_issues(out, cs, res, world, w)
    if inv:
        carry_since(inv["items"], (old.get("inv") or {}).get("items") or [], old.get("at") or "", now.isoformat(timespec="minutes"))
    else:
        inv = old.get("inv") if old.get("v") == VER else None
    outj = {"v": VER, "at": now.isoformat(timespec="minutes"), "asof": data.get("asof"), "countries": res,
            "m": sum(len(v["t"]) for v in cs.values()), "w": len(data.get("world", {}).get("wiki", []))}
    if world:
        outj["world"] = world
    if inv:
        outj["inv"] = inv
    bp.write_text(json.dumps(outj, ensure_ascii=False, separators=(",", ":")), "utf-8")
    # 날짜별 기록(hist.json): 나라 페이지 '최근 7일 흐름'이 그날의 마지막 요약을 보여 준다(날짜는 24시간 창이 끝난 한국 날짜)
    hp = out / "hist.json"
    try:
        old_h = json.loads(hp.read_text("utf-8")) if hp.exists() else None
    except ValueError:
        old_h = None
    hp.write_text(json.dumps(WK.update_hist(old_h, res, str(data.get("asof") or now.isoformat())[:10]),
                             ensure_ascii=False, separators=(",", ":")), "utf-8")
    # 날짜별 세계 이슈 기록(days.json): 그날 마지막 세계 브리핑 + 그 시각의 많이 다룬 나라·급증 — /d/ 페이지와 RSS
    if world:
        dp, pp = out / "days.json", out / "pulse.json"
        try:
            old_d = json.loads(dp.read_text("utf-8")) if dp.exists() else None
            pulse = json.loads(pp.read_text("utf-8")) if pp.exists() else None
        except ValueError:
            old_d, pulse = None, None
        dp.write_text(json.dumps(WK.update_days(old_d, str(data.get("asof") or now.isoformat())[:10], WK.day_entry(outj, pulse)),
                                 ensure_ascii=False, separators=(",", ":")), "utf-8")
    (out / ".changed").write_text("1")
    print(f"AI 요약: 나라 {len(cs)}곳 중 {len(res)}곳, 세계 브리핑 {len((world or {}).get('items', []))}줄")


if __name__ == "__main__":
    main()
