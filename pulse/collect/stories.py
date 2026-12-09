"""이어지는 이슈(stories.json): 위키백과 사건 줄을 그 줄이 가리키는 위키백과 문서(예: 'Sudanese civil war (2023–present)')별로
날짜를 넘어 모은다. news.json은 7일치만 두므로 여기서 오래(180일) 쌓아 /s/<문서>/ 페이지가 한 이슈의 흐름을 보여 준다.

- news.json에 있는 날짜는 매번 새로 만든다(위키백과가 오늘·어제 문장을 계속 고치므로). 그 전 날짜는 지난 stories.json 그대로.
- 한국어 문장(ko)이 있으면 그것을, 아직 번역 전이면 영어 원문을 쓴다. 이름은 문서 제목 번역(wtk).
- 문장은 위키백과와 같은 CC BY-SA 4.0(화면에 출처·AI 번역 표기).

사용: python3 pulse/collect/stories.py <작업 폴더>   (바뀌면 .changed를 만든다)
"""
from __future__ import annotations

import json
import sys
from datetime import date, datetime, timedelta
from pathlib import Path
from zoneinfo import ZoneInfo

sys.path.insert(0, str(Path(__file__).resolve().parent))
import wiki as W  # noqa: E402

KST = ZoneInfo("Asia/Seoul")
KEEP_DAYS = 180   # 마지막 사건이 이보다 오래된 이슈는 지운다
MAX_ITEMS = 150   # 한 이슈에 남기는 사건 줄(최신부터)


def merge(old: dict, news: dict, today: str) -> dict:
    """지난 stories.json + 지금 news.json → 새 stories.json."""
    st = {k: dict(v, i=list(v.get("i", []))) for k, v in (old.get("s") or {}).items()}
    dates = {d.get("date") for d in news.get("days", [])}
    for v in st.values():
        v["i"] = [x for x in v["i"] if x.get("d") not in dates]
    for day in news.get("days", []):
        d = day.get("date", "")
        for it in day.get("items", []):
            k = W.title_of(it.get("wt"))
            if not k:
                continue
            v = st.setdefault(k, {"i": []})
            v["i"].append({"d": d, "t": it.get("ko") or it.get("text", ""), "s": list((it.get("src") or [])[:2]), "c": list(it.get("c") or [])})
            if it.get("wtk") and d >= v.get("kd", ""):
                v["k"], v["kd"] = it["wtk"], d
            bg = it.get("bgk") or it.get("bg")
            if bg and d >= v.get("bd", ""):
                v["bg"], v["wu"], v["bd"] = bg, it.get("wu", ""), d
    cut = (date.fromisoformat(today) - timedelta(days=KEEP_DAYS)).isoformat()
    out = {}
    for k, v in st.items():
        items = sorted((x for x in v["i"] if x.get("d", "") >= cut), key=lambda x: x["d"], reverse=True)[:MAX_ITEMS]
        if not items:
            continue
        v["i"], v["f"], v["l"] = items, items[-1]["d"], items[0]["d"]
        out[k] = v
    return {"v": 1, "s": out}


def main():
    out = Path(sys.argv[1])
    np_, sp = out / "news.json", out / "stories.json"
    if not np_.exists():
        return
    try:
        old = json.loads(sp.read_text("utf-8")) if sp.exists() else {}
    except Exception:  # noqa: BLE001
        old = {}
    new = merge(old, json.loads(np_.read_text("utf-8")), datetime.now(KST).date().isoformat())
    if new.get("s") == old.get("s"):
        return
    new["updated"] = datetime.now(KST).isoformat(timespec="minutes")
    sp.write_text(json.dumps(new, ensure_ascii=False, separators=(",", ":")), "utf-8")
    (out / ".changed").write_text("1")
    print(f"stories.json: 이슈 {len(new['s'])}개")


if __name__ == "__main__":
    main()
