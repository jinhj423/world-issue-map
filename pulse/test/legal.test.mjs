// 개인정보처리방침·이용약관이 코드와 어긋나지 않는지 확인한다(legal-pages 규칙).
// 코드가 새 외부 주소에서 글꼴·스크립트·자료를 받기 시작하면, 방침의 PROVIDERS에 넣기 전까지 실패한다.
import { test, beforeEach } from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { mockFetch } from "./fixture.mjs";
import { PROVIDERS, STORAGE } from "../src/legal.js";
import worker from "../src/worker.js";

const env = (extra = {}) => ({ ASSETS: { fetch: async () => new Response("", { status: 404 }) }, DATA_BASE: "https://data.test/", ...extra });
const get = (path, e = env()) => worker.fetch(new Request("https://wp.test" + path), e);
const read = (p) => readFileSync(new URL(p, import.meta.url), "utf8");
const pub = readdirSync(new URL("../public/", import.meta.url)).filter((f) => /\.(html|js)$/.test(f)).map((f) => read(`../public/${f}`));
const src = [read("../src/worker.js"), read("../src/seo.js")];
const known = new Set(PROVIDERS.flatMap((p) => p.origins));

beforeEach(() => mockFetch());

test("브라우저가 받아 오는 외부 주소는 모두 방침에 있다", () => {
  const found = new Set();
  for (const t of [...pub, ...src]) {
    // 링크(<a href>)는 방문자가 누를 때만 가므로 빼고, 화면이 스스로 받는 것(글꼴·스크립트·그림·fetch)만 센다
    for (const m of t.matchAll(/<(?:link|script|img|iframe)[^>]*?(?:href|src)="(https:\/\/[^/"]+)/g)) found.add(m[1]);
    for (const m of t.matchAll(/fetch\(\s*["'`](https:\/\/[^/"'`]+)/g)) found.add(m[1]);
  }
  for (const m of read("../src/worker.js").matchAll(/const RAW = `(https:\/\/[^/]+)/g)) found.add(m[1]);
  const missing = [...found].filter((o) => !known.has(o));
  assert.deepEqual(missing, [], `방침에 없는 외부 주소: ${missing.join(", ")}`);
});

test("브라우저 저장 키는 모두 방침에 있다", () => {
  const keys = new Set();
  for (const t of pub) for (const m of t.matchAll(/localStorage\.(?:getItem|setItem)\(\s*"([^"]+)"/g)) keys.add(m[1]);
  assert.ok(keys.size > 0);
  for (const k of keys) assert.ok(STORAGE.some((s) => s.key === k), `방침에 없는 저장 키: ${k}`);
});

test("개인정보처리방침: 업체·저장 키·시행일, 빈 칸 없음", async () => {
  const r = await get("/privacy/");
  assert.equal(r.status, 200);
  const h = await r.text();
  for (const p of PROVIDERS.filter((x) => !x.analytics)) assert.ok(h.includes(p.name), p.name); // 방문 집계는 켤 때만(weekly-stories.test.mjs)
  for (const s of STORAGE) assert.ok(h.includes(s.key), s.key);
  assert.match(h, /시행일/);
  assert.ok(!h.includes("{{"), "채우지 않은 자리 표시가 남아 있으면 안 된다");
  assert.ok(!/광고 쿠키를 사용합니다/.test(h), "광고를 붙이기 전에는 광고 쿠키를 말하지 않는다");
});

test("문의 메일은 변수로 정할 때만 보인다", async () => {
  let h = await (await get("/privacy/")).text();
  assert.ok(!h.includes("mailto:"), "받는 메일함이 없으면 주소를 싣지 않는다");
  h = await (await get("/privacy/", env({ CONTACT_EMAIL: "hello@example.com" }))).text();
  assert.match(h, /mailto:hello@example\.com/);
});

test("이용약관과 바닥글·sitemap 연결", async () => {
  const t = await get("/terms/");
  assert.equal(t.status, 200);
  const h = await t.text();
  for (const w of ["투자 권유", "CC BY-SA", "대한민국"]) assert.ok(h.includes(w), w);
  const home = read("../public/index.html");
  for (const u of ["/privacy/", "/terms/"]) {
    assert.ok(home.includes(`href="${u}"`), `홈 바닥글 ${u}`);
    assert.ok(h.includes(`href="${u}"`), `다른 페이지 바닥글 ${u}`);
  }
  const x = await (await get("/sitemap.xml")).text();
  assert.ok(x.includes("/privacy/") && x.includes("/terms/"));
  for (const [a, b] of [["/privacy", "/privacy/"], ["/terms", "/terms/"]]) assert.equal(new URL((await get(a)).headers.get("location")).pathname, b);
});
