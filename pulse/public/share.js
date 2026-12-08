// 공유 단추(button.share): 휴대폰은 공유창(카카오톡·문자 등)을 열고, 없으면 주소를 복사한다. 주소 외에는 아무것도 보내지 않는다.
(() => {
  document.addEventListener("click", async (e) => {
    const b = e.target.closest("button.share");
    if (!b) return;
    // data-url: 이 페이지 대신 보낼 주소(예: RSS), data-copy: 공유창 없이 복사만
    const url = b.dataset.url ? new URL(b.dataset.url, location.href).href : location.origin + location.pathname, title = b.dataset.title || document.title;
    const label = b.querySelector("span"), was = label ? label.textContent : "";
    const say = (t) => { if (label) { label.textContent = t; setTimeout(() => { label.textContent = was; }, 2000); } };
    if (navigator.share && b.dataset.copy == null) {
      try { await navigator.share({ title, url }); return; } catch (err) { if (err && err.name === "AbortError") return; }
    }
    try { await navigator.clipboard.writeText(url); say("링크 복사됨"); return; } catch (err) { /* 아래 방법으로 */ }
    const i = document.createElement("input");
    i.value = url; document.body.appendChild(i); i.select();
    let ok = false;
    try { ok = document.execCommand("copy"); } catch (err) { ok = false; }
    i.remove();
    say(ok ? "링크 복사됨" : "주소창에서 복사해 주세요");
  });
})();
