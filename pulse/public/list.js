// 모든 나라 목록: 이름 찾기·정렬·지역 필터. 서버가 그린 줄(검색엔진용 전체 목록)을 숨기고 다시 늘어놓기만 한다.
// 상태는 주소(?q=&sort=&reg=)에 남겨 뒤로 가기·공유 때 그대로 열린다.
(() => {
  const ol = document.getElementById("allc");
  if (!ol) return;
  const q = document.getElementById("lq"), cnt = document.getElementById("lcount"), none = document.getElementById("lnone"), favN = document.getElementById("fav-n");
  const rows = [...ol.children];
  const ALIAS = self.WP_ALIAS || {};
  const nz = (s) => String(s || "").toLowerCase().replace(/[\s.·'-]/g, "");
  for (const li of rows) li._k = [li.dataset.ko, li.dataset.en, li.dataset.iso, ...(ALIAS[li.dataset.iso] || [])].map(nz);
  const ps = new URLSearchParams(location.search);
  let sort = ps.get("sort") || "g", reg = ps.get("reg") || "all";
  if (ps.get("q")) q.value = ps.get("q");
  const num = (v) => (v === "" || v == null ? -Infinity : +v);
  // 늘어난 순: 기사 100건 넘는 나라를 먼저(기사가 적으면 배수가 쉽게 튄다)
  const big = (li) => (num(li.dataset.n) >= 100 ? 1 : 0);
  const CMP = {
    g: (a, b) => num(b.dataset.g) - num(a.dataset.g),
    r: (a, b) => big(b) - big(a) || num(b.dataset.r) - num(a.dataset.r) || num(b.dataset.g) - num(a.dataset.g),
    ko: (a, b) => a.dataset.ko.localeCompare(b.dataset.ko, "ko"),
  };
  const favs = () => (self.WPFav ? self.WPFav.list() : []);
  function apply() {
    if (!CMP[sort]) sort = "g";
    const t = nz(q.value.trim()), f = favs();
    let n = 0;
    for (const li of [...rows].sort(CMP[sort])) {
      const ok = (!t || li._k.some((k) => k.includes(t))) && (reg === "all" || (reg === "fav" ? f.includes(li.dataset.iso) : li.dataset.reg === reg));
      li.hidden = !ok;
      if (ok) n++;
      ol.appendChild(li);
    }
    ol.classList.toggle("by-name", sort === "ko");
    cnt.textContent = n === rows.length ? `${n}곳` : `${rows.length}곳 중 ${n}곳`;
    none.hidden = n > 0;
    none.textContent = reg === "fav" && !f.length ? "아직 관심 나라가 없습니다. 줄 왼쪽 ☆를 누르면 추가됩니다." : "맞는 나라가 없습니다. 한글이나 영어 이름으로 찾아 보세요.";
    for (const b of document.querySelectorAll("[data-sort]")) b.setAttribute("aria-pressed", b.dataset.sort === sort);
    for (const b of document.querySelectorAll(".rchips [data-reg]")) b.setAttribute("aria-pressed", b.dataset.reg === reg);
    if (favN) favN.textContent = f.length || "";
    const u = new URLSearchParams();
    if (q.value.trim()) u.set("q", q.value.trim());
    if (sort !== "g") u.set("sort", sort);
    if (reg !== "all") u.set("reg", reg);
    history.replaceState(null, "", location.pathname + (u.toString() ? `?${u}` : ""));
  }
  q.addEventListener("input", apply);
  q.addEventListener("keydown", (e) => { if (e.key === "Escape") { q.value = ""; apply(); } });
  document.addEventListener("click", (e) => {
    const s = e.target.closest("[data-sort]"), r = e.target.closest(".rchips [data-reg]");
    if (s) { sort = s.dataset.sort; apply(); }
    if (r) { reg = r.dataset.reg; apply(); }
  });
  addEventListener("wp-fav", apply);
  apply();
})();
