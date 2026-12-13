"""임시 점검: 최종 — 경제 일정과 금리·환율을 Actions에서 실제로 만들어 요약 출력(PR 머지 전에 지움)."""
import json, sys, pathlib
sys.path[:0] = ["pulse/collect", "scripts"]
import collect
d = pathlib.Path("pulse-out-final"); d.mkdir(exist_ok=True)
collect.calendar(d); collect.markets(d)
c = json.loads((d / "calendar.json").read_text())
from collections import Counter
print("나라별:", Counter(x["country"] for x in c["items"]))
for x in c["items"][:14]:
    print(x["date"], x.get("time", ""), x["country"], x["title"], x.get("period", ""), x.get("prev", ""), x.get("actual", ""))
print((d / "markets.json").read_text())
