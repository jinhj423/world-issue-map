// 투자자판 맨 위 한 화면(2026-12-13 A안): 숫자 띠(다음 중요 일정·위험 신호)와 세 칸 틀
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { pulse } from "./fixture.mjs";
import { kpiStrip } from "../src/worker.js";

Date.now = () => Date.parse("2026-12-13T22:00+09:00");
const home = readFileSync(new URL("../public/index.html", import.meta.url), "utf8");
const cal = { items: [
  { id: "a", date: "2026-12-15", time: "22:30", country: "US", cat: "econ", title: "미국 생산자물가(PPI)", imp: 2 },
  { id: "b", date: "2026-12-17", time: "22:15", country: "EU", cat: "policy", title: "유럽중앙은행 금리 결정", imp: 3 },
] };
const P = { ...pulse, rank: { ...pulse.rank, alert: ["KR"] } };
const kpis = (ed, c) => kpiStrip(P, ed, c);

test("투자자판 숫자 띠: 다음 중요 일정(D-날)과 위험 신호 나라 수", () => {
  const k = kpis("invest", cal);
  assert.match(k, /다음 중요 일정/);
  assert.match(k, /유럽중앙은행 금리 결정 <small>D-4<\/small>/);
  assert.match(k, /위험 신호 나라<\/span><span class="kv">1곳/);
  assert.doesNotMatch(k, /24시간 전 세계 기사/);
});

test("일반판 숫자 띠는 그대로", () => {
  const k = kpis("general", cal);
  assert.match(k, /24시간 전 세계 기사/);
  assert.doesNotMatch(k, /다음 중요 일정/);
});

test("일정 자료가 없어도 투자자판이 열린다", () => {
  const k = kpis("invest", null);
  assert.match(k, /다음 중요 일정<\/span><span class="kv">받는 중/);
});

test("세 칸 틀: 이슈·일정·위험 신호가 투자자판 전용(.inv) 안에 있고, 옛 아래쪽 칸은 없다", () => {
  const top = (home.match(/<section class="card full inv invtop"[\s\S]*?\n  <\/section>/) || [""])[0];
  for (const id of ["iss", "cal-list", "alerts", "risk", "ilead"]) assert.match(top, new RegExp(`id="${id}"`), id);
  assert.equal((home.match(/id="cal-list"/g) || []).length, 1);
  assert.equal((home.match(/id="alerts"/g) || []).length, 1);
});

test("시장 분야 기사 어제 대비: 늘었음 / 비슷함 / 모두 줄었음을 맞게 쓴다", () => {
  const mk = (a, b) => ({ ...P, invest_cats: ["conflict"], global: { ...P.global, hs: { conflict: [...Array(24).fill(b), ...Array(24).fill(a)] } } });
  assert.match(kpiStrip(mk(12, 10), "invest", cal), /어제보다 가장 늘어난 시장 분야.*1\.2배/);
  assert.match(kpiStrip(mk(102, 100), "invest", cal), /어제와 비슷/);
  assert.doesNotMatch(kpiStrip(mk(102, 100), "invest", cal), /덜 준/);
  assert.match(kpiStrip(mk(7, 10), "invest", cal), /늘어난 분야 없음.*가장 덜 준/);
});
