"""임시 점검: 출처별로 열리는지, 앞부분이 어떻게 생겼는지 출력한다(PR 머지 전에 지움)."""
import json, urllib.request
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"
def get(u, data=None, h=None):
    r = urllib.request.Request(u, data=data, headers={"User-Agent": UA, **(h or {})})
    with urllib.request.urlopen(r, timeout=30) as f:
        return f.read().decode("utf-8", "replace")
G = {
 "marts": "https://api.census.gov/data/timeseries/eits/marts?get=cell_value,data_type_code,time_slot_id,error_data,category_code,seasonally_adj&time=from+2026-08&category_code=44X72&seasonally_adj=yes",
 "advm3": "https://api.census.gov/data/timeseries/eits/advm3?get=cell_value,data_type_code,category_code,seasonally_adj&time=from+2026-08&category_code=MTM&seasonally_adj=yes",
 "resconst": "https://api.census.gov/data/timeseries/eits/resconst?get=cell_value,data_type_code,category_code,seasonally_adj&time=from+2026-08&category_code=STARTS&seasonally_adj=yes",
 "census2026": "https://www.census.gov/economic-indicators/calendar-listview-2026.html",
 "fed_ip": "https://www.federalreserve.gov/datadownload/Output.aspx?rel=G17&series=d1b3e0b6e1a0a6ad1c3c4f8e2f4b1c3e&lastobs=6&from=&to=&filetype=csv&label=include&layout=seriescolumn",
 "fred_api_like": "https://api.stlouisfed.org/fred/series?series_id=GNPCA&file_type=json",
}
for k, u in G.items():
    try:
        b = get(u)
        print(f"== {k} OK {len(b)}")
        if k == "census2026":
            import re, html
            t = html.unescape(re.sub(r"<[^>]+>", "\n", b)); ls = [x.strip() for x in t.split("\n") if x.strip()]
            for i, ln in enumerate(ls):
                if re.search(r"Retail and Food|Durable Goods--|New Residential Construction", ln) and "2026" in " ".join(ls[i:i+4]) and "December" in " ".join(ls[i:i+4]): print("  ", " | ".join(ls[max(0,i-2):i+5])[:300])
        else:
            print(b[:900])
    except Exception as e:
        print(f"== {k} FAIL {e.__class__.__name__}: {e}")
try:
    body = json.dumps({"seriesid": ["CUSR0000SA0", "CUSR0000SA0L1E", "CES0000000001", "LNS14000000", "WPSFD4", "JTS000000000000000JOL"], "startyear": "2026", "endyear": "2026"}).encode()
    b = get("https://api.bls.gov/publicAPI/v1/timeseries/data/", body, {"Content-Type": "application/json"})
    d = json.loads(b); print("== bls_multi", d["status"], d.get("message"))
    for s in d["Results"]["series"]:
        print(s["seriesID"], [(x["period"], x["value"]) for x in s["data"][:3]])
except Exception as e:
    print("== bls_multi FAIL", e)
