// 주간 리포트(/w/)·이어지는 이슈(/s/)·방문 집계(2026-12-09)
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mockFetch, pulse, brief, detail, news, week, hist, daysj, stories, weeklyj } from "./fixture.mjs";
import { storyPath, titleOf } from "../src/archive.js";
import { beaconTag } from "../src/seo.js";
import worker from "../src/worker.js";

Date.now = () => Date.parse("2026-12-08T23:00+09:00");
const TOKEN = "0123456789abcdef0123456789abcdef";
const env = (extra = {}) => ({ ASSETS: { fetch: async () => new Response("", { status: 404 }) }, DATA_BASE: "https://data.test/", ...extra });
const res = (path, e = env()) => worker.fetch(new Request("https://wp.test" + path), e);
const get = async (path, e) => (await res(path, e)).text();
const home = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
const SD = "/s/Sudanese_civil_war_(2023%E2%80%93present)/";

beforeEach(() => mockFetch());

test("주간 리포트가 아직 없으면 언제 나오는지 알린다(자료 메모에 weekly.json이 들어가기 전, 맨 먼저)", async () => {
  mockFetch({ "pulse.json": pulse, "brief.json": brief, "days.json": daysj });
  const h = await get("/w/?empty=1");
  assert.match(h, /월요일/);
  assert.match(h, /첫 리포트는 12월 14일\(월\)/, "기록 첫날이 12-07(월)이라 그 주가 다 차면 12-14에 나온다");
});

test("이슈 주소: 위키백과 문서 제목(문단·밑줄 정리) → /s/제목/", () => {
  assert.equal(titleOf("Sudanese_civil_war_(2023–present)#Peace talks"), "Sudanese civil war (2023–present)");
  assert.equal(storyPath("Sudanese civil war (2023–present)"), SD);
  assert.match(app, /encodeURIComponent\(/, "홈 화면 스크립트도 같은 주소를 만든다");
});

test("이어지는 이슈 목록: 최근 2주 안에 소식이 있는 이슈만, 새 소식 많은 순", async () => {
  const h = await get("/s/");
  const a = h.indexOf(`href="${SD}"`), b = h.indexOf('href="/s/2026_Gambian_presidential_election/"');
  assert.ok(a > 0 && b > a, "수단(3건)이 감비아(1건)보다 먼저");
  assert.ok(!h.includes("Old_crisis"), "두 달 전 이슈는 목록에서 뺀다");
  assert.match(h, /수단 내전\(2023년~현재\)/);
  assert.match(h, /<a href="\/s\/" aria-current="page"|이어지는 이슈/);
});

test("이슈 페이지: 날짜별 흐름(최신부터), 배경, 관련 나라, 위키백과 출처", async () => {
  const r = await res(SD);
  assert.equal(r.status, 200);
  const h = await r.text();
  assert.match(h, /<h1>수단 내전\(2023년~현재\)<\/h1>/);
  const tl = h.slice(h.indexOf('<ol class="stl">'));
  const d8 = tl.indexOf("12월 8일"), d7 = tl.indexOf("12월 7일"), d1 = tl.indexOf("12월 1일");
  assert.ok(d8 >= 0 && d7 > d8 && d1 > d7, "날짜 내림차순");
  assert.match(h, /신속지원군이 엘파셔를 공격했습니다/);
  assert.match(h, /수단 내전은 2023년 4월/);
  assert.match(h, /href="\/c\/sd\/"/);
  assert.match(h, /href="https:\/\/en\.wikipedia\.org\/wiki\/Sudanese_civil_war/);
  assert.match(h, /CC BY-SA 4\.0/);
  assert.ok(!/noindex/.test(h), "3건 이상이면 검색 노출");
  assert.match(h, /class="share"/);
  assert.match(await get("/s/2026_Gambian_presidential_election/"), /noindex/, "1건뿐이면 검색 제외");
  const nf = await res("/s/No_such_story/");
  assert.equal(nf.status, 404);
  assert.match(await nf.text(), /noindex/);
  assert.equal((await res("/s/%E0%A4%A/")).status, 404, "깨진 주소도 404");
  assert.equal(new URL((await res("/s/2026_Gambian_presidential_election")).headers.get("location")).pathname, "/s/2026_Gambian_presidential_election/");
});

test("주간 리포트 목록과 한 주 페이지", async () => {
  const idx = await get("/w/");
  assert.match(idx, /href="\/w\/2026-11-30\/"/);
  assert.match(idx, /수단 휴전 회담과 미국 보도가 이끈 한 주/);
  const r = await res("/w/2026-11-30/");
  assert.equal(r.status, 200);
  const h = await r.text();
  assert.match(h, /11월 30일~12월 6일/);
  assert.match(h, /<h1>수단 휴전 회담과 미국 보도가 이끈 한 주<\/h1>/);
  assert.match(h, /수단 휴전 회담<\/h3>/);
  assert.match(h, /▲ 21%/, "지난주 대비 하루 평균 1.21배 → ▲ 21%");
  assert.match(h, new RegExp(`href="${SD.replace(/[()]/g, "\\$&")}"`), "이어진 이슈 링크");
  assert.match(h, /AI/);
  assert.match(h, /기록이 있는 5일/, "기록이 7일이 안 되면 알린다");
  assert.equal((await res("/w/2026-11-23/")).status, 404);
  assert.equal(new URL((await res("/w/2026-11-30")).headers.get("location")).pathname, "/w/2026-11-30/");
});

test("나라 페이지: 지난주 흐름 문단과 주간 리포트 링크, 위키백과 주제는 이슈 페이지로", async () => {
  const h = await get("/c/kr/");
  assert.match(h, /지난주 흐름/);
  assert.match(h, /예산안 처리와 공장 사이버 공격/);
  assert.match(h, /href="\/w\/2026-11-30\/"/);
  assert.match(h, /href="\/s\/2026_South_Korean_budget\/"/);
});

test("홈·바닥글·sitemap 연결", async () => {
  assert.match(home, /href="\/w\/"/);
  assert.match(home, /href="\/s\/"/);
  const x = await get("/sitemap.xml");
  for (const u of ["/w/", "/w/2026-11-30/", "/s/", SD]) assert.ok(x.includes(`https://wp.test${u}`), u);
  assert.ok(!x.includes("Gambian"), "얇은 이슈 페이지는 sitemap에서 뺀다");
  const kr = await get("/c/kr/");
  for (const u of ["/w/", "/s/"]) assert.ok(kr.includes(`href="${u}"`), `바닥글 ${u}`);
  const d = await get("/d/");
  for (const u of ["/w/", "/s/"]) assert.ok(d.slice(d.indexOf("<main")).indexOf(`href="${u}"`) < d.slice(d.indexOf("<main")).indexOf('<ol class="dindex">'), `날짜별 기록 위쪽에 ${u} 안내(머리 '날짜별' 탭에서 바로 찾게)`);
});

test("방문 집계: 토큰을 넣을 때만 비콘과 방침 항목이 생긴다", async () => {
  assert.equal(beaconTag({}), "");
  assert.equal(beaconTag({ CF_BEACON: "<script>" }), "", "토큰 모양이 아니면 넣지 않는다");
  assert.match(beaconTag({ CF_BEACON: TOKEN }), /static\.cloudflareinsights\.com\/beacon\.min\.js/);
  let h = await get("/c/kr/");
  assert.ok(!h.includes("cloudflareinsights"));
  let pv = await get("/privacy/");
  assert.ok(!pv.includes("Cloudflare Web Analytics"));
  assert.match(pv, /방문 통계 도구를 쓰지 않습니다/);
  h = await get("/c/kr/", env({ CF_BEACON: TOKEN }));
  assert.match(h, new RegExp(`data-cf-beacon='\\{"token": "${TOKEN}"\\}'`));
  pv = await get("/privacy/", env({ CF_BEACON: TOKEN }));
  assert.match(pv, /Cloudflare Web Analytics/);
  assert.match(pv, /쿠키/);
  assert.ok(!/방문 통계 도구를 쓰지 않습니다/.test(pv));
});

test("주간 리포트는 머리 탭에서 바로 찾는다(바닥글에만 있으면 숨어 보임, 2026-12-14)", async () => {
  const hd = (h) => h.slice(h.indexOf('<nav class="tabs"'), h.indexOf("</nav>", h.indexOf('<nav class="tabs"')));
  for (const u of ["/c/kr/", "/d/", "/w/"]) assert.match(hd(await get(u)), /<a href="\/w\/" title="주간 리포트"[^>]*>주간<\/a>/, u);
  assert.match(hd(await get("/w/")), /href="\/w\/" title="주간 리포트" aria-current="page"/);
  assert.match(hd(await get("/w/2026-11-30/")), /href="\/w\/" title="주간 리포트" aria-current="page"/);
  const idx = await (await import("node:fs")).promises.readFile(new URL("../public/index.html", import.meta.url), "utf8");
  assert.match(hd(idx), /<a href="\/w\/" title="주간 리포트">주간<\/a>/);
});

test("소급 작성한 주(bf)는 나중에 원자료를 다시 받아 정리했다고 밝힌다(2026-12-14)", async () => {
  const wj = JSON.parse(JSON.stringify(weeklyj));
  wj.weeks["2026-11-23"] = { ...wj.weeks["2026-11-30"], start: "2026-11-23", end: "2026-11-29", days: 7, bf: "2026-12-14" };
  mockFetch({ "pulse.json": pulse, "brief.json": brief, "detail.json": detail, "news.json": news, "week.json": week, "hist.json": hist, "days.json": daysj, "stories.json": stories, "weekly.json": wj });
  const now = Date.now;
  Date.now = () => now() + 120_000; // 자료 1분 메모를 넘겨 바꾼 weekly.json을 읽게
  const h = await get("/w/2026-11-23/");
  assert.match(h, /12월 14일에 GDELT 원자료와 위키백과를 다시 받아/);
  assert.match(h, /rel="next" href="\/w\/2026-11-30\/"/, "다음 주로 넘어가는 줄");
  assert.doesNotMatch(await get("/w/2026-11-30/"), /다시 받아/, "제때 쓴 주에는 안내 없음");
  assert.match(await get("/w/2026-11/"), /href="\/w\/2026-11-23\/"/);
  mockFetch();
  Date.now = () => now() + 240_000;
  await get("/w/");
  Date.now = now;
});

test("주간 리포트 목록은 한 달씩 페이지로 넘긴다(그 주 목요일이 든 달, /w/는 최근 달, 지난달은 /w/YYYY-MM/)", async () => {
  const wk = (start, end, title) => ({ ...weeklyj.weeks["2026-11-30"], start, end, title, days: 7 });
  mockFetch({ "pulse.json": pulse, "brief.json": brief, "days.json": daysj, "stories.json": stories, "weekly.json": { v: 1, weeks: {
    "2025-12-29": wk("2025-12-29", "2026-01-04", "새해 첫 주"), "2026-01-05": wk("2026-01-05", "2026-01-11", "1월 둘째 주"),
    "2026-11-23": wk("2026-11-23", "2026-11-29", "11월 마지막 주"), "2026-11-30": wk("2026-11-30", "2026-12-06", "12월 첫 주") } } });
  const now = Date.now;
  Date.now = () => now() + 360_000; // 자료 1분 메모를 넘겨 바꾼 weekly.json을 읽게
  const main = (h) => h.slice(h.indexOf("<main"), h.indexOf("</main>"));
  const [cur, nov, jan, dup, none, noslash, week1, map] = await Promise.all([get("/w/"), get("/w/2026-11/"), get("/w/2026-01/"), get("/w/2026-12/"), res("/w/2025-12/"), res("/w/2026-11"), get("/w/2025-12-29/"), get("/sitemap.xml")]);
  mockFetch();
  Date.now = () => now() + 480_000;
  await get("/w/");
  Date.now = now;
  const c = main(cur), n = main(nov), j = main(jan);
  assert.ok(c.includes("12월 첫 주") && !c.includes("11월 마지막 주") && !c.includes("새해 첫 주"), "/w/에는 최근 달만");
  assert.ok(n.includes("11월 마지막 주") && !n.includes("12월 첫 주"), "11월 페이지에는 11월만");
  assert.ok(j.indexOf("1월 둘째 주") > 0 && j.indexOf("1월 둘째 주") < j.indexOf("새해 첫 주"), "12/29 주는 1월, 최근 주 먼저");
  assert.match(j, /<h2[^>]*>2026년 1월 <span class="hint">2주<\/span><\/h2>/);
  assert.match(c, /href="\/w\/" aria-current="page">2026년 12월<\/a><a href="\/w\/2026-11\/">11월<\/a><a href="\/w\/2026-01\/">1월<\/a>/, "달 고르기 줄, 지금 달 표시");
  assert.match(n, /<a href="\/w\/2026-11\/" aria-current="page">11월<\/a>/);
  assert.match(n, /rel="prev" href="\/w\/2026-01\/"/, "기록이 있는 바로 앞 달로");
  assert.match(n, /rel="next" href="\/w\/"/, "최근 달은 /w/ 한 주소로");
  assert.ok(!/rel="next"/.test(c) && !/rel="prev"/.test(j), "양 끝에는 넘길 곳이 없다");
  assert.match(nov, /<link rel="canonical" href="https:\/\/wp\.test\/w\/2026-11\/">/);
  assert.match(nov, /<title>2026년 11월 주간 리포트/);
  assert.match(dup, /<link rel="canonical" href="https:\/\/wp\.test\/w\/">/, "최근 달을 달 주소로 열어도 대표 주소는 /w/");
  assert.equal(none.status, 404, "리포트가 없는 달");
  assert.equal(new URL(noslash.headers.get("location")).pathname, "/w/2026-11/");
  assert.match(main(week1), /<a href="\/w\/2026-01\/">1월 목록<\/a>/, "한 주 페이지에서 그 주가 든 달로 돌아간다");
  assert.ok(map.includes("https://wp.test/w/2026-11/<") && map.includes("https://wp.test/w/2026-01/<") && !map.includes("https://wp.test/w/2026-12/<"), "sitemap에 지난달 페이지");
});

test("화면은 가벼운 weeks.json을 먼저 읽고, 지난 해 주에는 연도를 붙인다(2025년분 소급)", async () => {
  const wk = (start, end, title) => ({ ...weeklyj.weeks["2026-11-30"], start, end, title, days: 7 });
  const base = { "pulse.json": pulse, "brief.json": brief, "days.json": daysj, "stories.json": stories };
  mockFetch({ ...base, "weekly.json": { v: 1, weeks: {} }, "weeks.json": { v: 1, weeks: {
    "2025-01-06": wk("2025-01-06", "2025-01-12", "지난 해 주"), "2026-11-30": wk("2026-11-30", "2026-12-06", "올해 주") } } });
  const now = Date.now;
  Date.now = () => now() + 600_000;
  const [old, cur] = await Promise.all([get("/w/2025-01-06/"), get("/w/2026-11-30/")]);
  mockFetch();
  Date.now = () => now() + 720_000;
  await get("/w/");
  Date.now = now;
  assert.match(old, /<title>2025년 1월 6일~12일 세계 이슈 주간 리포트 — 지난 해 주/);
  assert.match(old, /rel="next" href="\/w\/2026-11-30\/">11월 30일~12월 6일 →/);
  assert.match(cur, /<title>11월 30일~12월 6일 세계 이슈/, "올해 주는 그대로");
  assert.match(cur, /rel="prev" href="\/w\/2025-01-06\/">← 2025년 1월 6일~12일/);
});
