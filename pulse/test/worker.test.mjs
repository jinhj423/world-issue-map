// 월드펄스 Worker 주소별 검사(홈 화면은 HTMLRewriter가 필요해 wrangler dev에서 따로 확인).
// 실행: node --test test/*.test.mjs
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { mockFetch } from "./fixture.mjs";
import worker from "../src/worker.js";

const T0 = Date.parse("2026-12-08T23:00+09:00");
let now = T0;
Date.now = () => now;
const env = (extra = {}) => ({ ASSETS: { fetch: async () => new Response("asset", { status: 404 }) }, DATA_BASE: "https://data.test/", ...extra });
const get = (path, e = env()) => worker.fetch(new Request("https://wp.test" + path), e);
const ld = (html) => [...html.matchAll(/<script type="application\/ld\+json">([\s\S]*?)<\/script>/g)].map((m) => JSON.parse(m[1]));
const meta = (html, attr, key) => (html.match(new RegExp(`<meta ${attr}="${key}" content="([^"]*)"`)) || [])[1];
const footLinks = (html) => [...((html.match(/<footer class="foot">([\s\S]*?)<\/footer>/) || [])[1] || "").matchAll(/href="([^"]+)"/g)].map((m) => m[1]).sort();

beforeEach(() => { now = T0; mockFetch(); });

test("robots.txt는 자료·감시 주소를 빼고 sitemap을 알린다", async () => {
  const t = await (await get("/robots.txt")).text();
  assert.match(t, /Disallow: \/data\//);
  assert.match(t, /Disallow: \/health/);
  assert.match(t, /Sitemap: https:\/\/wp\.test\/sitemap\.xml/);
});

test("sitemap은 얇은 나라를 빼고 날짜를 붙인다", async () => {
  const x = await (await get("/sitemap.xml")).text();
  for (const u of ["/", "/invest/", "/c/", "/about/", "/c/kr/", "/c/us/"]) assert.ok(x.includes(`<loc>https://wp.test${u}</loc>`), u);
  assert.ok(!x.includes("/c/fj/"), "기사 적고 AI 요약 없는 나라는 뺀다");
  assert.ok(!x.includes("/c/tv/"), "자료 없는 나라는 뺀다");
  assert.match(x, /<loc>https:\/\/wp\.test\/c\/kr\/<\/loc><lastmod>2026-12-08<\/lastmod>/);
});

test("SITE_ORIGIN을 주면 정규 주소가 그 도메인이 된다", async () => {
  const e = env({ SITE_ORIGIN: "https://worldpulse.kr" });
  assert.match(await (await get("/sitemap.xml", e)).text(), /<loc>https:\/\/worldpulse\.kr\/c\/kr\/<\/loc>/);
  const h = await (await get("/c/kr/", e)).text();
  assert.match(h, /<link rel="canonical" href="https:\/\/worldpulse\.kr\/c\/kr\/">/);
  assert.equal(meta(h, "property", "og:url"), "https://worldpulse.kr/c/kr/");
});

test("나라 페이지: 제목·설명·공유 태그·구조화 데이터·이웃 나라 링크", async () => {
  const r = await get("/c/kr/");
  assert.equal(r.status, 200);
  const h = await r.text();
  assert.match(h, /<title>한국 [^<]*\| 월드펄스<\/title>/);
  assert.match(meta(h, "name", "description"), /사이버 공격/, "AI 요약을 설명에 쓴다");
  assert.ok(meta(h, "name", "description").length <= 160);
  assert.equal(meta(h, "property", "og:url"), "https://wp.test/c/kr/");
  assert.equal(meta(h, "property", "og:image"), "https://wp.test/og.png");
  assert.equal(meta(h, "property", "og:site_name"), "월드펄스");
  assert.equal(meta(h, "name", "twitter:card"), "summary_large_image");
  assert.equal(meta(h, "name", "robots"), undefined, "충분한 나라는 검색에 둔다");
  const g = ld(h).flatMap((x) => x["@graph"] || [x]);
  const bc = g.find((x) => x["@type"] === "BreadcrumbList");
  assert.deepEqual(bc.itemListElement.map((i) => i.name), ["월드펄스", "모든 나라", "한국"]);
  assert.equal(g.find((x) => x["@type"] === "WebPage").dateModified, "2026-12-08T22:00+09:00");
  assert.match(h, /href="\/c\/us\/"/, "이웃 나라로 링크");
  assert.match(h, /href="\/c\/"/, "모든 나라 목록으로 링크");
  assert.match(h, /<nav class="crumbs"/, "보이는 경로 표시가 구조화 데이터와 같다");
});

test("기사 적은 나라·자료 없는 나라는 noindex", async () => {
  for (const p of ["/c/fj/", "/c/tv/"]) {
    const h = await (await get(p)).text();
    assert.equal(meta(h, "name", "robots"), "noindex,follow", p);
  }
});

test("모든 나라 허브 페이지", async () => {
  const r = await get("/c/");
  assert.equal(r.status, 200);
  const h = await r.text();
  assert.match(h, /<h1>모든 나라<\/h1>/);
  for (const i of ["us", "kr", "fj", "tv"]) assert.match(h, new RegExp(`href="/c/${i}/"`), i);
  assert.match(h, /사이버 공격/, "AI 한 줄 요약을 같이 보여 준다");
  assert.match(h, /<link rel="canonical" href="https:\/\/wp\.test\/c\/">/);
  assert.ok(ld(h).length >= 1);
});

test("슬래시 없는 주소는 정규 주소로 301", async () => {
  for (const [from, to] of [["/invest", "/invest/"], ["/c/kr", "/c/kr/"], ["/about", "/about/"], ["/index.html", "/"], ["/c", "/c/"]]) {
    const r = await get(from);
    assert.equal(r.status, 301, from);
    assert.equal(new URL(r.headers.get("location")).pathname, to, from);
  }
});

test("/health: 자료가 새로우면 200, 오래되면 503", async () => {
  let r = await get("/health");
  assert.equal(r.status, 200);
  let j = await r.json();
  assert.equal(j.ok, true);
  assert.equal(j.data_age_min, 60);
  assert.equal(r.headers.get("cache-control"), "no-store");
  now = Date.parse("2026-12-09T05:00+09:00");
  r = await get("/health");
  assert.equal(r.status, 503);
  j = await r.json();
  assert.equal(j.ok, false);
  assert.ok(j.problems.some((p) => p.includes("보도 자료")));
});

test("/health: 자료를 못 받으면 503", async () => {
  mockFetch({});
  now = Date.parse("2026-12-10T00:00+09:00"); // 60초 메모가 지난 뒤
  const r = await get("/health");
  assert.equal(r.status, 503);
});

test("바닥글 링크는 홈과 다른 페이지가 같다", async () => {
  const home = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
  const about = await (await get("/about/")).text();
  assert.deepEqual(footLinks(about), footLinks(home));
  assert.ok(footLinks(home).includes("/c/"), "모든 나라 목록 링크");
});

test("홈 틀을 가져올 때 조건 머리글(If-None-Match 등)을 떼서 빈 304를 받지 않는다", async () => {
  const { templateRequest } = await import("../src/seo.js");
  const r = templateRequest(new Request("https://wp.test/invest/", { headers: { "If-None-Match": '"abc"', "If-Modified-Since": "x", "Accept": "text/html" } }));
  assert.equal(new URL(r.url).pathname, "/");
  assert.equal(r.headers.get("if-none-match"), null);
  assert.equal(r.headers.get("if-modified-since"), null);
  assert.equal(r.headers.get("accept"), "text/html");
});

test("자료를 잠깐 못 받으면 '없음(404)'이 아니라 503으로 답한다", async () => {
  now += 3600e3; // 앞 검사에서 메모한 자료가 쓰이지 않게
  mockFetch({});
  const { default: fresh } = await import("../src/worker.js?cold");
  for (const u of ["/d/2026-12-07/", "/w/2026-11-30/", "/w/2026-11/", "/s/Some_story/", "/t/war/", "/sitemap.xml", "/feed.xml"]) {
    const r = await fresh.fetch(new Request("https://wp.test" + u), env());
    assert.equal(r.status, 503, u);
  }
});
