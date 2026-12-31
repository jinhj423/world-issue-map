// 첫 화면(A-1 지도 무대)에 맞춘 나머지 페이지: 어두운 제목 머리, 상자 없는 본문, 읽기 쉬운 목록(2026-12-31)
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mockFetch, pulse, brief, detail, news, week, hist, daysj, stories, weeklyj } from "./fixture.mjs";
import worker from "../src/worker.js";

Date.now = () => Date.parse("2026-12-08T23:00+09:00");
const env = { ASSETS: { fetch: async () => new Response("", { status: 404 }) }, DATA_BASE: "https://data.test/" };
const get = async (path) => (await worker.fetch(new Request("https://wp.test" + path), env)).text();
const css = readFileSync(new URL("../public/app.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../public/app.js", import.meta.url), "utf8");
const ALL = { "pulse.json": pulse, "brief.json": brief, "detail.json": detail, "news.json": news, "week.json": week, "hist.json": hist, "days.json": daysj, "stories.json": stories, "weekly.json": weeklyj };
const headOf = (h) => (h.match(/<header class="phead night">[\s\S]*?<\/header>/) || [""])[0];

const T0 = Date.parse("2026-12-08T23:00+09:00");
// 자료는 1분 동안 메모하므로, 바꾼 자료를 읽히려면 시계를 넘긴다
async function withData(files, later, fn) {
  mockFetch({ ...ALL, ...files });
  Date.now = () => T0 + later * 60_000;
  try { return await fn(); } finally { Date.now = () => T0 + (later + 2) * 60_000; mockFetch(); }
}

beforeEach(() => mockFetch());

test("모든 페이지의 제목은 어두운 머리 안에 하나만 있고 본문에는 남지 않는다", async () => {
  for (const u of ["/c/", "/c/us/", "/t/", "/t/war/", "/d/", "/d/2026-12-07/", "/w/", "/w/2026-11-30/", "/s/", "/s/Sudanese_civil_war_(2023%E2%80%93present)/", "/about/", "/privacy/", "/terms/", "/c/zz/", "/d/2020-01-01/", "/t/none/"]) {
    const h = await get(u), hd = headOf(h);
    assert.match(hd, /<h1>/, `${u} 머리에 제목`);
    assert.equal(h.match(/<h1[ >]/g).length, 1, `${u} 제목 하나`);
    if (/class="crumbs"/.test(h)) assert.match(hd, /class="crumbs"/, `${u} 경로도 머리 안`);
    if (/class="share"/.test(h)) assert.match(hd, /class="share"/, `${u} 공유 단추도 머리 안`);
  }
});

test("나라 페이지: 숫자 네 개는 머리에, '무슨 일이 있었나'는 상자 없이", async () => {
  const hd = headOf(await get("/c/us/"));
  assert.match(hd, /class="dnum"/);
  const what = (css.match(/^\.what \{[^}]*\}/m) || [""])[0];
  assert.ok(what && !/background|border-radius/.test(what), what);
});

test("순위 목록의 번호는 국기와 떨어진 칸에 있다", async () => {
  for (const u of ["/d/2026-12-07/", "/w/2026-11-30/"]) {
    const h = await get(u);
    assert.match(h, /<i class="no">1<\/i>/, u);
    assert.doesNotMatch(h, /<span>1\. </, u);
  }
});

test("출처 이름에 섞인 위키 서식({{small|…}})은 지운다", async () => {
  const st = structuredClone(stories), k = Object.keys(st.s).find((x) => st.s[x].i.length >= 3);
  st.s[k].i[0].s = [["Dhaka Tribune {{small|in Bengali}}", "https://example.com/a"]];
  const { storyPath } = await import("../src/archive.js");
  const h = await withData({ "stories.json": st }, 6, () => get(storyPath(k)));
  assert.match(h, />Dhaka Tribune<\/a>/);
  assert.doesNotMatch(h, /\{\{/);
  assert.match(app, /srcName/, "첫 화면 스크립트도 같은 정리를 한다");
});

test("분야별·지도 설명이 지금 화면과 맞다", async () => {
  assert.doesNotMatch(await get("/t/"), /오른쪽은/, "휴대폰에서는 오른쪽이 아니다");
  const about = await get("/about/");
  assert.doesNotMatch(about, /진할수록/);
  assert.match(about, /밝을수록/);
});

test("주간 리포트 달 고르기는 해마다 한 줄이다", async () => {
  const w0 = weeklyj.weeks["2026-11-30"];
  const weeks = { "2026-11-30": w0, "2025-11-03": { ...w0, start: "2025-11-03", end: "2025-11-09" } };
  const h = await withData({ "weekly.json": { v: 1, weeks } }, 12, () => get("/w/"));
  assert.equal((h.match(/<p class="wy">/g) || []).length, 2);
});
