"""임시 점검: 투자자판 '시장에 닿는 이슈'를 지금 pulse-data 자료로 한 번 실제로 만들어 출력한다(PR 머지 전에 지움). 저장하지 않는다."""
import json, sys, pathlib
sys.path[:0] = ["pulse/collect", "scripts"]
import collect, brief as BR
d = pathlib.Path("pulse-out")
collect.calendar(d)
b = json.loads((d / "brief.json").read_text())
cs = {k: {"ko": k, "t": []} for k in b["countries"]}
w = {"alert": []}
try:
    bi = json.loads((d / "briefin.json").read_text()); w = bi.get("world", w)
except Exception:
    pass
r = BR.invest_issues(d, cs, b["countries"], b.get("world"), w)
print(json.dumps(r, ensure_ascii=False, indent=1))
c = json.loads((d / "calendar.json").read_text())
byid = {x["id"]: x for x in c["items"]}
print("EIA:", [(x["date"], x["time"]) for x in c["items"] if "EIA" in x["title"]])
for it in (r or {}).get("items", []) if isinstance(r, dict) else []:
    print("연결:", it["t"], "→", [byid[i]["title"] for i in it.get("cal", []) if i in byid])
