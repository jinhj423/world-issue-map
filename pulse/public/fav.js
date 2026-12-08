// 관심 나라: 이 기기 브라우저에만 저장한다(localStorage "wp-fav", 나라 코드 목록, 최대 20곳). 서버로 보내지 않는다.
// 페이지의 button.fav[data-iso]를 누르면 넣고 빼며, 바뀌면 "wp-fav" 이벤트를 낸다(홈·목록이 다시 그린다).
(() => {
  const MAX = 20;
  const read = () => {
    try {
      const v = JSON.parse(localStorage.getItem("wp-fav") || "[]");
      return Array.isArray(v) ? v.filter((x) => /^[A-Z]{2}$/.test(x)) : [];
    } catch (e) { return []; }
  };
  const write = (l) => { try { localStorage.setItem("wp-fav", JSON.stringify(l)); } catch (e) { /* 저장 못 하는 브라우저는 이번 화면에서만 */ } };
  let mem = null; // 저장이 막힌 브라우저용
  const list = () => (mem || read());
  function sync() {
    const l = list();
    for (const b of document.querySelectorAll("button.fav[data-iso]")) {
      const on = l.includes(b.dataset.iso), nm = b.dataset.name || "";
      b.setAttribute("aria-pressed", on);
      b.setAttribute("aria-label", on ? `${nm} 관심 나라에서 빼기` : `${nm} 관심 나라에 추가`);
      const t = b.querySelector("span");
      if (t) t.textContent = on ? "관심 나라" : "관심 나라 추가";
    }
  }
  const tell = () => dispatchEvent(new CustomEvent("wp-fav", { detail: list() }));
  function toggle(iso) {
    let l = list();
    l = l.includes(iso) ? l.filter((x) => x !== iso) : [...l, iso].slice(-MAX);
    write(l);
    mem = read().join() === l.join() ? null : l;
    sync();
    tell();
  }
  self.WPFav = { list, toggle };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("button.fav[data-iso]");
    if (!b) return;
    e.preventDefault();
    e.stopPropagation();
    toggle(b.dataset.iso);
  }, true);
  addEventListener("storage", (e) => { if (e.key === "wp-fav") { sync(); tell(); } });
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", sync); else sync();
})();
