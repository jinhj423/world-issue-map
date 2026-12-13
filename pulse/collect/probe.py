"""임시 점검: 투자자판 경제 일정이 실제 출처로 만들어지는지 출력한다(PR 머지 전에 지움)."""
import json, sys, pathlib, tempfile
sys.path[:0] = ["pulse/collect", "scripts"]
import collect
d = pathlib.Path(tempfile.mkdtemp())
collect.calendar(d)
for x in json.loads((d / "calendar.json").read_text())["items"]:
    print(x["date"], x["time"], x["country"], x["cat"], x["imp"], x["title"], x.get("period", ""), "| 이전", x.get("prev", "-"), "| 결과", x.get("actual", "-"))
