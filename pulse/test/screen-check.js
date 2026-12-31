// 화면 점검: wrangler dev(기본 http://localhost:8787)에 띄운 월드펄스를 휴대폰·PC 크기로 열어 다듬기 항목을 확인한다.
// 실행: node test/screen-check.js [주소]   (Playwright 필요)
const { chromium } = require("playwright");
const BASE = process.argv[2] || "http://localhost:8787";
let fail = 0;
const ok = (c, m) => { console.log(`${c ? "통과" : "실패"}  ${m}`); if (!c) fail++; };

(async () => {
  const b = await chromium.launch();
  for (const [vw, vh] of [[390, 844], [360, 780], [1440, 900]]) {
    for (const path of ["/", "/invest/"]) {
      const pg = await b.newPage({ viewport: { width: vw, height: vh } });
      await pg.goto(BASE + path, { waitUntil: "networkidle" });
      await pg.waitForTimeout(800);
      const r = await pg.evaluate(() => {
        const m = document.getElementById("map").getBoundingClientRect();
        const pins = [...document.querySelectorAll(".pin span")].map((s) => s.getBoundingClientRect());
        return {
          pins: pins.length,
          out: pins.filter((p) => p.left < m.left - 1 || p.right > m.right + 1).length,
          big: [...document.querySelectorAll(".bl-chip, .evc i")].map((x) => x.textContent).filter((t) => /(\d{2,}|[1-9]\d)\.\d배/.test(t)),
          kpiDup: document.querySelector("#kpis").textContent.includes("가장 크게 늘어난 곳"),
          noFlag: [...document.querySelectorAll(".bl-f")].filter((f) => !f.children.length).length,
        };
      });
      const tag = `${vw}px ${path}`;
      ok(r.pins > 0 && r.out === 0, `${tag} 지도 이름표 ${r.pins}개가 모두 지도 안 (밖 ${r.out})`);
      ok(r.big.length === 0, `${tag} 10배 넘는 배수를 그대로 쓰지 않음 ${JSON.stringify(r.big.slice(0, 3))}`);
      ok(!r.kpiDup, `${tag} 맨 위 요약에 '가장 크게 늘어난 곳' 중복 없음`);
      ok(r.noFlag === 0, `${tag} 브리핑 목록에 빈 국기 칸 없음 (${r.noFlag})`);
      await pg.close();
    }
  }
  // 지도 무대(2026-12-31 A-1): 두 판·두 모드에서 넘침 없음, 글이 숫자판·지도 이름표와 겹치지 않음, 숫자판이 본문과 같은 바탕으로 이어짐
  const cases = [];
  for (const vw of [360, 390, 768, 1024, 1200, 1440, 1920]) for (const path of ["/", "/invest/"]) for (const scheme of ["light", "dark"]) cases.push([vw, path, scheme]);
  const stage = async ([vw, path, scheme]) => {
    const pg = await b.newPage({ viewport: { width: vw, height: 900 }, colorScheme: scheme });
    const errs = [];
    pg.on("pageerror", (e) => errs.push(e.message));
    await pg.goto(BASE + path, { waitUntil: "networkidle" });
    await pg.waitForTimeout(500);
    const r = await pg.evaluate(() => {
      const q = (s) => document.querySelector(s), R = (e) => e.getBoundingClientRect();
      const hit = (a, z) => a.width && z.width && a.left < z.right - 1 && z.left < a.right - 1 && a.top < z.bottom - 1 && z.top < a.bottom - 1;
      const say = R(q(".say")), kp = R(q("#kpis")), bar = R(q(".bar"));
      const texts = [...q("#say").children].map((e) => { const g = document.createRange(); g.selectNodeContents(e); return g.getBoundingClientRect(); });
      const lum = (c) => { const [x, y, z] = c.match(/[\d.]+/g).map(Number); return 0.3 * x + 0.59 * y + 0.11 * z; };
      return {
        sw: document.documentElement.scrollWidth,
        hit: [hit(say, kp), hit(say, bar), hit(R(q("#legend")), kp), ...[...document.querySelectorAll(".pin span")].map((p) => texts.some((t) => hit(R(p), t)) || hit(R(p), kp))].filter(Boolean).length,
        clip: [...document.querySelectorAll("#kpis .kv, .tabs a")].filter((e) => e.scrollWidth > e.clientWidth + 1).length,
        dark: lum(getComputedStyle(q(".stage")).backgroundColor) < 40,
        same: getComputedStyle(q("#kpis")).backgroundColor === getComputedStyle(document.body).backgroundColor,
        read: Math.abs(lum(getComputedStyle(q("#kpis .kv")).color) - lum(getComputedStyle(q("#kpis")).backgroundColor)) > 120,
        lines: document.querySelectorAll("#lines li").length,
        say: ED_TEXT(),
      };
      function ED_TEXT() { return (location.pathname.startsWith("/invest") ? q("#ilead") : q("#say .bl-t"))?.textContent.trim().length || 0; }
    });
    const tag = `${vw}px ${path} ${scheme} 무대:`;
    ok(r.sw <= vw, `${tag} 가로 넘침 없음 (${r.sw})`);
    ok(r.hit === 0 && r.clip === 0, `${tag} 겹치거나 잘린 글 없음 (겹침 ${r.hit}, 잘림 ${r.clip})`);
    ok(r.dark && r.same && r.read, `${tag} 머리는 어둡고 숫자판은 본문 바탕 ${JSON.stringify([r.dark, r.same, r.read])}`);
    ok(r.say > 0 && r.lines > 0, `${tag} 머리글 ${r.say}자, 나라별 한 줄 ${r.lines}개`);
    ok(errs.length === 0, `${tag} 스크립트 오류 없음 ${JSON.stringify(errs)}`);
    await pg.close();
  };
  while (cases.length) await Promise.all(cases.splice(0, 4).map(stage));
  // 투자자판 맨 위 한 화면(2026-12-13): 가로 넘침 없음, PC에서는 세 칸이 첫 화면 안에서 시작, 스크립트 오류 없음
  for (const [vw, vh] of [[390, 844], [360, 780], [800, 1000], [1100, 900], [1440, 900]]) {
    const pg = await b.newPage({ viewport: { width: vw, height: vh } });
    const errs = [];
    pg.on("pageerror", (e) => errs.push(e.message));
    await pg.goto(BASE + "/invest/", { waitUntil: "networkidle" });
    await pg.waitForTimeout(800);
    const r = await pg.evaluate(() => ({
      sw: document.documentElement.scrollWidth,
      head: Math.max(...[...document.querySelectorAll(".bar > *")].map((e) => e.getBoundingClientRect().right)),
      kclip: [...document.querySelectorAll("#kpis .kv")].filter((e) => e.scrollWidth > e.clientWidth + 1).length,
      cols: [...document.querySelectorAll("#inv .icol")].map((c) => Math.round(c.getBoundingClientRect().top)),
      iss: document.querySelectorAll("#iss .iis").length + document.querySelectorAll("#iss .state").length,
      cal: document.querySelectorAll("#cal-list li").length,
      mkt: (() => { const m = document.querySelector("#imkt"); return m && !m.hidden ? { src: m.textContent.includes("ECB 통계"), wide: [...m.querySelectorAll(".ig1")].some((x) => x.getBoundingClientRect().right > innerWidth) } : null; })(),
    }));
    const tag = `${vw}px /invest/`;
    ok(r.sw <= vw, `${tag} 가로 넘침 없음 (${r.sw})`);
    ok(r.head <= vw, `${tag} 머리줄이 화면 안 (${Math.round(r.head)})`);
    ok(r.kclip === 0, `${tag} 숫자 띠 글이 잘리지 않음 (잘린 칸 ${r.kclip})`);
    ok(r.iss > 0 && r.cal > 0, `${tag} 이슈·일정 칸이 채워짐 (이슈 ${r.iss}, 일정 ${r.cal})`);
    ok(r.mkt && r.mkt.src && !r.mkt.wide, `${tag} 금리·환율 줄: 보이고, ECB 출처 표기, 화면 밖으로 안 나감 ${JSON.stringify(r.mkt)}`);
    if (vw >= 1440) ok(r.cols.length === 3 && Math.max(...r.cols) < vh * 0.4 && new Set(r.cols).size === 1, `${tag} 세 칸이 나란히 첫 화면 위쪽에서 시작 ${JSON.stringify(r.cols)}`);
    ok(errs.length === 0, `${tag} 스크립트 오류 없음 ${JSON.stringify(errs)}`);
    await pg.close();
  }
  // 모바일 앱 하단: html 바탕이 지정돼 있고, 화면 끝까지 그리며 아래 안전 영역을 비운다
  for (const path of ["/", "/c/us/", "/about/"]) {
    for (const scheme of ["light", "dark"]) {
      const pg = await b.newPage({ viewport: { width: 390, height: 844 }, colorScheme: scheme });
      await pg.goto(BASE + path, { waitUntil: "networkidle" });
      const r = await pg.evaluate(() => ({
        vp: document.querySelector('meta[name="viewport"]').content,
        html: getComputedStyle(document.documentElement).backgroundColor,
        body: getComputedStyle(document.body).backgroundColor,
        tc: document.querySelector('meta[name="theme-color"]').content.toLowerCase(),
        pad: [...document.styleSheets].some((s) => { try { return [...s.cssRules].some((x) => x.cssText.includes("safe-area-inset-bottom")); } catch (e) { return false; } }),
      }));
      const tag = `${path} ${scheme}`;
      ok(r.vp.includes("viewport-fit=cover"), `${tag} viewport-fit=cover`);
      ok(r.html === r.body, `${tag} html 바탕(${r.html}) = body 바탕(${r.body})`);
      ok(r.tc === "#17181c", `${tag} theme-color ${r.tc}(어두운 머리와 같은 색)`);
      ok(r.pad, `${tag} 아래 안전 영역 여백`);
      await pg.close();
    }
  }
  // 나라 페이지: 인물 이름 첫 글자 대문자, 최근 기사는 접어 둠
  const pg = await b.newPage({ viewport: { width: 390, height: 844 } });
  await pg.goto(BASE + "/c/us/", { waitUntil: "networkidle" });
  const r = await pg.evaluate(() => ({
    lower: [...document.querySelectorAll(".extra > div:nth-child(-n+2) ol.plain li > span:first-child")].map((s) => s.textContent).filter((t) => /(^|\s)[a-z]/.test(t)),
    arts: !!document.querySelector("details.artsd .arts"),
  }));
  ok(r.lower.length === 0, `나라 페이지 인물·장소 소문자 시작 없음 ${JSON.stringify(r.lower.slice(0, 3))}`);
  ok(r.arts, "나라 페이지 최근 기사 목록을 접어 둠");
  // 첫 화면 밖의 페이지: 어두운 머리에 제목이 들어 있고, 가로로 넘치지 않으며, 공유 단추가 제목과 겹치지 않는다
  for (const width of [360, 390, 768, 1440]) {
    const p2 = await b.newPage({ viewport: { width, height: 900 } });
    for (const path of ["/c/", "/c/us/", "/t/", "/t/war/", "/d/", "/w/", "/s/", "/about/", "/privacy/", "/terms/"]) {
      await p2.goto(BASE + path, { waitUntil: "networkidle" });
      const q = await p2.evaluate(() => {
        const h = document.querySelector(".phead"), s = h && h.querySelector(".share"), box = (e) => e.getBoundingClientRect();
        const hit = (x, y) => x.left < y.right && y.left < x.right && x.top < y.bottom && y.top < x.bottom;
        return { h1: !!(h && h.querySelector("h1")), bg: h && getComputedStyle(h).backgroundColor, w: h && Math.round(box(h).width), vw: document.documentElement.clientWidth, sw: document.documentElement.scrollWidth,
          hit: !!s && [...h.querySelectorAll("h1, .crumbs > *")].some((e) => hit(box(e), box(s))) };
      });
      ok(q.h1 && q.bg === "rgb(23, 24, 28)" && q.w === q.vw && q.sw <= q.vw && !q.hit, `${path} ${width}px 어두운 머리·가로 넘침·단추 겹침 ${JSON.stringify(q)}`);
    }
    await p2.close();
  }
  await b.close();
  console.log(fail ? `실패 ${fail}건` : "모두 통과");
  process.exit(fail ? 1 : 0);
})();
