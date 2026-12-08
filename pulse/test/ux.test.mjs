// 모든 나라 찾기·관심 나라·목록 도구(2026-12-08 실사용 개선)
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { mockFetch } from "./fixture.mjs";
import { REGION_OF, REGIONS } from "../src/regions.js";
import worker from "../src/worker.js";

Date.now = () => Date.parse("2026-12-08T23:00+09:00");
const env = { ASSETS: { fetch: async () => new Response("", { status: 404 }) }, DATA_BASE: "https://data.test/" };
const get = async (path) => (await worker.fetch(new Request("https://wp.test" + path), env)).text();
const home = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const tabs = (html) => (html.match(/<nav class="tabs"[\s\S]*?<\/nav>/) || [""])[0];

beforeEach(() => mockFetch());

test("모든 나라는 지역이 하나씩 있다(국기 파일 = 나라 목록)", () => {
  const isos = readdirSync(new URL("../public/flags/", import.meta.url)).filter((f) => f.endsWith(".svg")).map((f) => f.slice(0, -4).toUpperCase());
  const none = isos.filter((i) => !REGION_OF[i]);
  assert.deepEqual(none, []);
  for (const [k] of REGIONS) assert.ok(Object.values(REGION_OF).includes(k), k);
});

test("머리 탭에 모든 나라가 있고, 목록에서는 그 탭이 선택돼 있다", async () => {
  assert.match(tabs(home), /href="\/c\/"/);
  const hub = await get("/c/");
  assert.match(tabs(hub), /<a href="\/c\/" aria-current="page">모든 나라<\/a>/);
  const kr = await get("/c/kr/");
  assert.match(tabs(kr), /href="\/c\/"/);
  assert.ok(!/aria-current/.test(tabs(kr)));
});

test("홈 순위 칸 아래에 모든 나라 바로가기와 관심 나라 줄이 있다", () => {
  assert.match(home, /<a class="more-all" href="\/c\/">/);
  assert.match(home, /<section class="card favs full" id="favs"/);
  assert.match(home, /<script src="\/fav\.js" defer><\/script>/);
});

test("목록: 줄마다 정렬·필터용 값과 관심 나라 단추, 위에 도구줄", async () => {
  const h = await get("/c/");
  const row = (h.match(/<li [^>]*data-iso="KR"[^>]*>/) || [""])[0];
  for (const a of ['data-g="62"', 'data-r="1.1"', 'data-reg="asia"', 'data-ko="한국"', 'data-en="South Korea"', 'data-rank="2"']) assert.ok(row.includes(a), a);
  assert.match(h, /<button type="button" class="fav" data-iso="KR"[^>]*aria-pressed="false"/);
  assert.match(h, /<input[^>]*id="lq"/);
  for (const s of ["g", "r", "ko"]) assert.match(h, new RegExp(`data-sort="${s}"`));
  for (const [k, ko] of [["all", "전체"], ["fav", "관심"], ...REGIONS]) assert.ok(h.includes(`data-reg="${k}"`) && h.includes(ko), k);
  assert.match(h, /<script src="\/list\.js" defer><\/script>/);
  assert.match(h, /<script src="\/fav\.js" defer><\/script>/);
});

test("나라 페이지 머리에 관심 나라 단추", async () => {
  const h = await get("/c/kr/");
  assert.match(h, /<div class="dh">[\s\S]*?<button type="button" class="fav lbl" data-iso="KR"[^>]*aria-pressed="false"/);
  assert.match(h, /<script src="\/fav\.js" defer><\/script>/);
});

test("나라 페이지 '최근 7일 흐름': 최신 날짜부터, 날짜별 AI 요약·핵심어·두드러진 사건·위키백과", async () => {
  const h = await get("/c/kr/");
  assert.match(h, /<section class="card wk"[^>]*>[\s\S]*?<h2[^>]*>최근 7일 흐름<\/h2>/);
  const days = h.split('<li class="wk-d"').slice(1).map((x) => x.split('</li><li class="wk-d"')[0]);
  assert.equal(days.length, 7);
  assert.match(days[0], /data-day="2026-12-08"/);
  assert.match(days[0], /오늘/);
  assert.match(days[0], /공장 가동이 멈췄다는 보도/);
  assert.match(days[0], /사이버 공격/);
  assert.match(days[1], /data-day="2026-12-07"/);
  assert.match(days[1], /예산안 처리 보도가 많았습니다/);
  assert.match(days[1], /한국 국회가 예산안을 처리했습니다/, "그날 위키백과 사건");
  assert.match(days[1], /규제·금지 조치/);
  assert.match(days[1], /평소엔 드묾/, "10배 넘는 배수는 숫자 대신 말로");
  assert.match(days[5], /data-day="2026-12-03"/);
  assert.match(days[5], /회담[\s\S]*30건[\s\S]*평소의 2\.5배/);
  assert.match(days[5], /<b>회담<\/b> 30건 <i>평소의 2\.5배<\/i>/, "배수만 강조색");
  assert.ok(!/평소의 1\.0배/.test(days[5]), "평소 수준인 사건은 배수를 쓰지 않는다");
  assert.match(days[6], /data-day="2026-12-02"/);
  assert.match(days[6], /두드러진 사건이 없었습니다/);
  assert.match(h, /aria-label="12월 8일 기사 6,000건"/, "막대에 읽을 수 있는 설명");
  assert.match(h, /마지막 날은 12월 8일 22:00까지/, "기준 시각을 날짜와 함께");
});

test("기준 시각이 자정을 넘기면 마지막 날에 '오늘'을 붙이지 않는다", async () => {
  const { pulse } = await import("./fixture.mjs");
  mockFetch({ "pulse.json": { ...pulse, asof: "2026-12-09T00:00+09:00" } });
  Date.now = () => Date.parse("2026-12-09T09:00+09:00"); // 60초 메모가 지나 새 자료를 받게
  const h = await get("/c/kr/");
  const first = h.split('<li class="wk-d"')[1];
  assert.match(first, /data-day="2026-12-08"/);
  assert.ok(!/<em>오늘<\/em>/.test(first));
  assert.match(h, /마지막 날은 12월 9일 00:00까지/);
  Date.now = () => Date.parse("2026-12-08T23:00+09:00");
});

test("7일 기록이 없는 나라도 기사 수 흐름은 보인다", async () => {
  const h = await get("/c/us/");
  assert.match(h, /<section class="card wk"/);
  assert.equal(h.split('<li class="wk-d"').length - 1, 7);
});
