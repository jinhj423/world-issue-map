"""임시 점검: 출처별로 열리는지, 앞부분이 어떻게 생겼는지 출력한다(PR 머지 전에 지움)."""
import sys, urllib.request
sys.path.insert(0, "scripts")
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124 Safari/537.36"
U = {
 "fred": "https://fred.stlouisfed.org/graph/fredgraph.csv?id=CPIAUCSL,PAYEMS,PCEPI,UNRATE,RSAFS,INDPRO,PPIFIS,DGORDER,HOUST,GDPC1",
 "fred_daily": "https://fred.stlouisfed.org/graph/fredgraph.csv?id=DGS10,DGS2,DCOILBRENTEU,DCOILWTICO,DEXKOUS,DTWEXBGS",
 "treasury": "https://home.treasury.gov/resource-center/data-chart-center/interest-rates/pages/xml?data=daily_treasury_yield_curve&field_tdr_date_value_month=202612",
 "ecb": "https://www.ecb.europa.eu/stats/eurofxref/eurofxref-daily.xml",
 "census": "https://www.census.gov/economic-indicators/calendar-listview.html",
 "bls_api": "https://api.bls.gov/publicAPI/v1/timeseries/data/CUUR0000SA0",
 "bls_sched": "https://www.bls.gov/schedule/2027/01_sched_list.htm",
 "boj": "https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm",
 "fed_g17": "https://www.federalreserve.gov/releases/g17/release_dates.htm",
 "umich": "https://www.sca.isr.umich.edu/",
 "ism": "https://www.ismworld.org/supply-management-news-and-reports/reports/rob-report-calendar/",
}
for k, u in U.items():
    try:
        with urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": UA}), timeout=25) as r:
            b = r.read().decode("utf-8", "replace")
        print(f"== {k} OK {len(b)}")
        if k.startswith("fred"):
            print("\n".join(b.splitlines()[:2] + b.splitlines()[-4:]))
        elif k == "census":
            import re, html
            t = html.unescape(re.sub(r"<[^>]+>", "\n", b)); ls = [x.strip() for x in t.split("\n") if x.strip()]
            for i, ln in enumerate(ls):
                if re.search(r"Retail|Durable|Residential", ln): print("  ", " | ".join(ls[max(0,i-3):i+5])[:300])
        else:
            print(b[:300].replace("\n", " "))
    except Exception as e:
        print(f"== {k} FAIL {e.__class__.__name__}: {e}")
import calendar_build as cb
for x in cb.census()[:12]: print("census()", x["date"], x["time"], x["title"])
