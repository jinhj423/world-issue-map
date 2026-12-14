// 머리 탭에 분야별·날짜별, 날짜별 기록의 RSS 안내(2026-12-09 사용자 피드백)
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mockFetch } from "./fixture.mjs";
import worker from "../src/worker.js";

Date.now = () => Date.parse("2026-12-08T23:00+09:00");
const env = { ASSETS: { fetch: async () => new Response("", { status: 404 }) }, DATA_BASE: "https://data.test/" };
const get = async (path) => (await worker.fetch(new Request("https://wp.test" + path), env)).text();
const home = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const tabs = (html) => (html.match(/<nav class="tabs"[\s\S]*?<\/nav>/) || [""])[0];
const links = (html) => [...tabs(html).matchAll(/<a href="([^"]+)"[^>]*>([^<]+)<\/a>/g)].map((m) => [m[1], m[2]]);
const body = (html) => html.slice(html.indexOf("<body"));

beforeEach(() => mockFetch());

test("머리 탭: 홈과 다른 페이지가 같은 여섯 칸(일반·투자자·모든 나라·분야별·날짜별·주간)", async () => {
  const want = [["/", "일반"], ["/invest/", "투자자"], ["/c/", "모든 나라"], ["/t/", "분야별"], ["/d/", "날짜별"], ["/w/", "주간"]];
  assert.deepEqual(links(home), want);
  assert.deepEqual(links(await get("/c/kr/")), want);
});

test("분야별·날짜별 목록에서는 그 탭이 선택돼 있다", async () => {
  assert.match(tabs(await get("/t/")), /<a href="\/t\/" aria-current="page">분야별<\/a>/);
  assert.match(tabs(await get("/d/")), /<a href="\/d\/" aria-current="page">날짜별<\/a>/);
  assert.equal((tabs(await get("/t/")).match(/aria-current/g) || []).length, 1);
});

test("날짜별 기록: RSS는 코드 화면으로 가는 링크 대신 설명과 주소 복사 단추", async () => {
  const h = body(await get("/d/"));
  assert.ok(!/<a href="\/feed\.xml"/.test(h), "누르면 XML이 열리는 링크는 없다");
  assert.match(h, /RSS/);
  assert.match(h, /Feedly/);
  assert.match(h, /https:\/\/wp\.test\/feed\.xml/);
  assert.match(h, /<button type="button" class="share copy" data-url="\/feed\.xml" data-copy[^>]*>/);
});

test("공유 스크립트는 data-url(다른 주소)과 data-copy(복사만)를 안다", () => {
  const js = readFileSync(new URL("../public/share.js", import.meta.url), "utf8");
  assert.match(js, /dataset\.url/);
  assert.match(js, /dataset\.copy/);
});

test("세계에서 있었던 일: 최근 7일이라고 알리고, 휴대폰에선 날짜 단추 7개가 한 줄을 나눠 쓴다", () => {
  assert.match(home, /<h2 id="h-news">세계에서 있었던 일<\/h2><p class="hint">[^<]*최근 7일/);
  const css = readFileSync(new URL("../public/app.css", import.meta.url), "utf8");
  assert.match(css, /@media \(max-width: 760px\) \{[^}]*#news-days \{[^}]*width: 100%/);
});
