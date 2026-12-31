// 첫 화면 '지도 무대'(2026-12-31 사용자 선택 A-1): 어두운 머리에 지도·첫 뉴스, 흰 숫자판, 이어지는 본문
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pulse } from "./fixture.mjs";
import { sayHTML, briefBody, koreaBand, lineRows } from "../src/worker.js";

const read = (f) => readFileSync(new URL(`../public/${f}`, import.meta.url), "utf8");
const home = read("index.html");
const br = {
  world: { items: [{ k: "분쟁·안보", t: "첫 뉴스 문장입니다.", c: ["US", "KR"] }, { k: "재난·사고", t: "둘째 뉴스 문장입니다.", c: ["KR"] }] },
  countries: { KR: { s: "한국 요약입니다.", pts: ["한국 이슈 하나", "<b>둘</b>"] }, US: { s: "미국 요약입니다." } },
};

test("무대 안에 머리줄·지도·첫 뉴스·숫자판이 있고, 분야 단추는 무대 바로 아래", () => {
  const stage = home.slice(home.indexOf('<div class="stage'), home.indexOf("<main"));
  for (const id of ["map", "legend", "say", "kpis", "ilead", "imkt", "theme", "q"]) assert.ok(stage.includes(`id="${id}"`), id);
  assert.ok(home.indexOf('id="chips"') > home.indexOf("<main"));
  for (const id of ["map", "kpis", "ilead", "chips", "korea", "lines"]) assert.equal(home.split(`id="${id}"`).length, 2, id);
});

test("일반판: 첫 뉴스는 머리에 크게, 아래 목록은 둘째 뉴스부터", () => {
  const s = sayHTML(pulse, br);
  assert.match(s, /분쟁·안보/);
  assert.match(s, /class="bl-t[^"]*">첫 뉴스 문장입니다\./);
  const b = briefBody(pulse, br, "general");
  assert.doesNotMatch(b, /첫 뉴스/);
  assert.match(b, /둘째 뉴스/);
});

test("투자자판: 머리는 시장 요약이라 브리핑 목록에 첫 뉴스도 남긴다", () => {
  assert.match(briefBody(pulse, br, "invest"), /첫 뉴스[\s\S]*둘째 뉴스/);
});

test("한국은 지금: 이슈 목록까지 서버에서 그리고 글자를 안전하게 바꾼다", () => {
  const k = koreaBand(pulse, br, "general");
  assert.match(k, /한국 이슈 하나/);
  assert.match(k, /&lt;b&gt;둘/);
});

test("나라별 한 줄: 한국과 브리핑에 이미 나온 나라는 뺀다", () => {
  assert.equal(lineRows(pulse, br, "general"), "");
  assert.match(lineRows(pulse, { ...br, world: { items: [] } }, "general"), /\/c\/us\/[\s\S]*미국 요약입니다\./);
});

test("상태 막대 색은 밝은·어두운 화면 모두 어두운 머리와 같다", async () => {
  const { default: worker } = await import("../src/worker.js");
  const { mockFetch } = await import("./fixture.mjs");
  mockFetch();
  const page = await (await worker.fetch(new Request("https://wp.test/about/"), { DATA_BASE: "https://data.test/" })).text();
  for (const h of [home, page]) assert.match(h, /<meta name="theme-color" content="#17181C">/);
  assert.doesNotMatch(read("theme.js"), /theme-color/);
});
