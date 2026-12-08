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
