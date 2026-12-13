"""임시 점검: ECOS 샘플 키 응답과 약관·안내 페이지 문구(PR 머지 전에 지움)."""
import re, urllib.request
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
def get(u):
    r = urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": UA}), timeout=30)
    return r.status, r.read().decode("utf-8", "replace")
B = "https://ecos.bok.or.kr/api/StatisticSearch/sample/json/kr/1/5/"
for name, path in [("fx", "731Y001/D/20261201/20261212/0000001"), ("rate", "722Y001/M/202606/202612/0101000"),
                   ("cpi", "901Y009/M/202606/202612/0"), ("cpi2", "901Y009/M/202606/202612/0/")]:
    print("== ecos", name)
    try:
        s, t = get(B + path); print(s, t[:900])
    except Exception as e: print("ERR", e)
for u in ["https://ecos.bok.or.kr/api/", "https://ecos.bok.or.kr/api/#/", "https://ecos.bok.or.kr/", "https://www.bok.or.kr/portal/main/contents.do?menuNo=200637",
          "https://www.bok.or.kr/portal/main/contents.do?menuNo=200638"]:
    print("== page", u)
    try:
        s, t = get(u); txt = re.sub(r"<[^>]+>", " ", t); txt = re.sub(r"\s+", " ", txt)
        print(s, len(t))
        for k in ["약관", "영리", "상업", "공공누리", "저작", "출처", "이용조건", "이용 조건", "terms", "제한"]:
            for m in list(re.finditer(k, txt))[:4]:
                print(f"  [{k}]", txt[max(0, m.start()-150):m.start()+250])
        for h in sorted(set(re.findall(r'(?:href|src)="([^"]*(?:agree|terms|policy|copy|yak|clause|guide|notice)[^"]*)"', t, re.I)))[:20]:
            print("  link", h)
    except Exception as e: print("ERR", e)
