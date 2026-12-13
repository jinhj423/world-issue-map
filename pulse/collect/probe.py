"""임시 점검: ECOS 샘플 키 응답과 약관·안내 페이지 문구(PR 머지 전에 지움)."""
import re, urllib.request
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
def get(u):
    r = urllib.request.urlopen(urllib.request.Request(u, headers={"User-Agent": UA}), timeout=30)
    return r.status, r.read().decode("utf-8", "replace")
for u in ["https://www.bok.or.kr/portal/main/contents.do?menuNo=" + n for n in ["200228", "200581", "200235", "200576", "200231"]] + [
          "https://www.bok.or.kr/static/view/popup/200235_popup8.html"]:
    print("== page", u)
    try:
        s, t = get(u); txt = re.sub(r"<[^>]+>", " ", t); txt = re.sub(r"\s+", " ", txt)
        print(s, len(t), re.search(r"<title>(.*?)</title>", t, re.S).group(1).strip()[:80] if "<title>" in t else "")
        for k in ["약관", "영리", "상업", "공공누리", "저작", "출처", "이용조건", "이용 조건", "terms", "제한"]:
            for m in list(re.finditer(k, txt))[:4]:
                print(f"  [{k}]", txt[max(0, m.start()-150):m.start()+250])
        for h in sorted(set(re.findall(r'(?:href|src)="([^"]*(?:agree|terms|policy|copy|yak|clause|guide|notice)[^"]*)"', t, re.I)))[:20]:
            print("  link", h)
    except Exception as e: print("ERR", e)
