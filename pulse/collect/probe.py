"""임시 점검: 투자자판 금리·환율 한 줄(markets.json)을 Actions에서 실제로 받아 출력한다(PR 머지 전에 지움)."""
import json, sys, pathlib
sys.path[:0] = ["pulse/collect", "scripts"]
import collect
d = pathlib.Path("pulse-out"); d.mkdir(exist_ok=True)
print("written:", collect.markets(d))
print((d / "markets.json").read_text())
