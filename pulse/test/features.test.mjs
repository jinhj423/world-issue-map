// 날짜별 기록·RSS·분야별 페이지·공유 단추(2026-12-09)
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mockFetch } from "./fixture.mjs";
import worker from "../src/worker.js";

Date.now = () => Date.parse("2026-12-08T23:00+09:00");
const env = { ASSETS: { fetch: async () => new Response("", { status: 404 }) }, DATA_BASE: "https://data.test/" };
const res = (path) => worker.fetch(new Request("https://wp.test" + path), env);
const get = async (path) => (await res(path)).text();
const ld = (h) => [...h.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].flatMap((m) => JSON.parse(m[1])["@graph"]);
const home = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");

beforeEach(() => mockFetch());

test("날짜별 기록 목록: 지난 기록 + 오늘(실시간), 최신부터", async () => {
  const h = await get("/d/");
  const a = h.indexOf('href="/d/2026-12-08/"'), b = h.indexOf('href="/d/2026-12-07/"');
  assert.ok(a > 0 && b > a, "오늘이 먼저");
  assert.match(h, /호르무즈 해협 유조선 피격 보도/);
  assert.match(h, /지난날 브리핑 첫 줄입니다/);
});

test("하루 페이지: 브리핑·많이 다룬 나라·급증·이전/다음·구조화 데이터·공유", async () => {
  const h = await get("/d/2026-12-07/");
  assert.match(h, /<h1>2026년 12월 7일 세계 이슈<\/h1>/);
  assert.match(h, /지난날 브리핑 첫 줄입니다/);
  assert.match(h, /href="\/c\/us\/"/);
  assert.match(h, /평소보다 크게 늘어난 곳/);
  assert.match(h, /<a[^>]*rel="next"[^>]*href="\/d\/2026-12-08\/"|<a[^>]*href="\/d\/2026-12-08\/"[^>]*rel="next"/);
  assert.match(h, /<button type="button" class="share"/);
  const g = ld(h);
  assert.deepEqual(g.find((x) => x["@type"] === "BreadcrumbList").itemListElement.map((i) => i.name), ["월드펄스", "날짜별 기록", "12월 7일"]);
  const today = await get("/d/2026-12-08/");
  assert.match(today, /호르무즈 해협 유조선 피격 보도/, "오늘은 지금 브리핑으로");
  assert.match(today, /rel="prev"/);
});

test("없는 날짜는 404 noindex, 슬래시 없는 주소는 301", async () => {
  const r = await res("/d/2026-01-01/");
  assert.equal(r.status, 404);
  assert.match(await r.text(), /<meta name="robots" content="noindex"/);
  for (const [a, b] of [["/d", "/d/"], ["/d/2026-12-07", "/d/2026-12-07/"], ["/t", "/t/"], ["/t/conflict", "/t/conflict/"]]) {
    const x = await res(a);
    assert.equal(x.status, 301, a);
    assert.equal(new URL(x.headers.get("location")).pathname, b);
  }
});

test("RSS: 날짜마다 항목, 링크는 하루 페이지", async () => {
  const r = await res("/feed.xml");
  assert.match(r.headers.get("content-type"), /rss\+xml/);
  const x = await r.text();
  assert.match(x, /<rss version="2.0"/);
  assert.equal((x.match(/<item>/g) || []).length, 2);
  assert.match(x, /<link>https:\/\/wp\.test\/d\/2026-12-08\/<\/link>/);
  assert.match(x, /<pubDate>[A-Z][a-z]{2}, \d{2} [A-Z][a-z]{2} 2026/);
  assert.match(home, /<link rel="alternate" type="application\/rss\+xml"[^>]*href="\/feed\.xml"/);
  assert.match(await get("/about/"), /<link rel="alternate" type="application\/rss\+xml"/);
});

test("분야별 목록과 분야 페이지", async () => {
  const idx = await get("/t/");
  assert.match(idx, /href="\/t\/conflict\/"/);
  assert.match(idx, /분쟁·안보/);
  assert.match(idx, /비중이 큰 나라/);
  const h = await get("/t/conflict/");
  assert.match(h, /<h1>분쟁·안보 보도가 많은 나라<\/h1>/);
  const us = h.indexOf('href="/c/us/"'), kr = h.indexOf('href="/c/kr/"');
  assert.ok(us > 0 && kr > us, "건수 많은 나라가 먼저");
  assert.match(h, /호르무즈 해협 유조선 피격 보도/, "이 분야 AI 브리핑 줄");
  assert.ok(!/한국 사이버 공격 보도\./.test(h), "다른 분야 브리핑 줄은 빼기");
  assert.match(h, /<svg[^>]*role="img"/, "48시간 흐름");
  assert.match(h, /href="\/t\/politics\/"/, "다른 분야로");
  assert.match(h, /<h2[^>]*>이 분야 비중이 큰 나라<\/h2>/, "큰 나라가 늘 위에 오는 건수 순위와 별도로");
  assert.equal((await res("/t/nope/")).status, 404);
});

test("sitemap·바닥글·홈에서 새 페이지로 이어진다", async () => {
  const x = await get("/sitemap.xml");
  for (const u of ["/d/", "/d/2026-12-07/", "/d/2026-12-08/", "/t/", "/t/conflict/"]) assert.ok(x.includes(`<loc>https://wp.test${u}</loc>`), u);
  for (const u of ["/d/", "/t/"]) assert.ok(home.includes(`href="${u}"`), `홈 ${u}`);
  assert.match(home, /class="hint" href="\/d\/"[^>]*>지난 브리핑/);
});

test("나라 페이지에 공유 단추", async () => {
  const h = await get("/c/kr/");
  assert.match(h, /<button type="button" class="share"[^>]*data-title="[^"]*한국/);
  assert.match(h, /<script src="\/share\.js" defer><\/script>/);
});
