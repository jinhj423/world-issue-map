"""임시 점검: 한국은행 저작권보호방침 본문(PR 머지 전에 지움)."""
import re, urllib.request
UA = "Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/124.0 Safari/537.36"
t = urllib.request.urlopen(urllib.request.Request("https://www.bok.or.kr/portal/main/contents.do?menuNo=200228", headers={"User-Agent": UA}), timeout=30).read().decode("utf-8", "replace")
txt = re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", t))
i = txt.index("「저작권 보호방침」은")
print(txt[i:i+3000])
