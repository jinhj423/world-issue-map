"""임시 점검: 공공데이터포털의 한국은행 ECOS 등록 정보(PR 머지 전에 지움)."""
import re, urllib.request
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
for n in ["15059632", "15059639", "15059640"]:
    u = f"https://www.data.go.kr/data/{n}/openapi.do"
    print("== ", u)
    try:
        t = urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": UA}), timeout=30).read().decode("utf-8", "replace")
        txt = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", t))
        m = re.search(r"<title>(.*?)</title>", t, re.S); print(m.group(1).strip()[:100] if m else "")
        for k in ["제공기관", "이용허락범위", "트래픽", "심의유형", "비용부과", "활용신청", "서비스유형", "End Point", "설명"]:
            i = txt.find(k)
            if i >= 0: print(f"  [{k}]", txt[i:i+220])
    except Exception as e: print("ERR", e)
