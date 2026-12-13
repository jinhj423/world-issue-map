// 경제 일정 캘린더 구독(.ics): 휴대폰·PC 캘린더 앱에 투자자판 일정을 넣는다(2026-12-13 회차 2)
import { test } from "node:test";
import assert from "node:assert/strict";
import { calIcs } from "../src/worker.js";

const now = Date.parse("2026-12-13T22:00+09:00");
const cal = { items: [
  { id: "a", date: "2026-12-15", time: "22:30", country: "US", cat: "econ", title: "미국 생산자물가(PPI)", imp: 2, period: "2026년 11월", prev: "전월비 0.3%", about: "생산자가 받는 판매 가격의 변화입니다." },
  { id: "b", date: "2026-12-18", time: "—", country: "JP", cat: "policy", title: "일본은행 금리 결정", imp: 3, src: "https://www.boj.or.jp/en/mopo/mpmsche_minu/index.htm" },
  { id: "c", date: "2026-12-16", time: "22:30", country: "US", cat: "econ", title: "미국 주택 착공", imp: 1 },
  { id: "d", date: "2026-12-25", country: "US", cat: "market", title: "미국 증시 휴장(성탄절)", imp: 2 },
  { id: "old", date: "2026-11-01", time: "09:00", country: "KR", cat: "econ", title: "한국 수출입동향", imp: 2 },
] };

test("시각이 있는 일정은 UTC 시각, 없는 일정은 하루 종일", () => {
  const s = calIcs(cal, now, "https://x.dev");
  assert.match(s, /^BEGIN:VCALENDAR\r\n/);
  assert.match(s, /END:VCALENDAR\r\n$/);
  assert.match(s, /UID:a@world-pulse\r\nDTSTAMP:20261213T130000Z\r\nDTSTART:20261215T133000Z\r\nDTEND:20261215T140000Z\r\n/);
  assert.match(s, /UID:b@world-pulse\r\nDTSTAMP:\d{8}T\d{6}Z\r\nDTSTART;VALUE=DATE:20261218\r\nDTEND;VALUE=DATE:20261219\r\n/);
  assert.match(s, /SUMMARY:★ 일본은행 금리 결정 \(일본\)/);
  assert.match(s, /SUMMARY:미국 생산자물가\(PPI\) 2026년 11월 \(미국\)/);
});

test("중요도 1 일정과 30일 넘게 지난 일정은 뺀다, 휴장은 넣는다", () => {
  const s = calIcs(cal, now, "https://x.dev");
  assert.doesNotMatch(s, /주택 착공/);
  assert.doesNotMatch(s, /UID:old@/);
  assert.match(s, /휴장\(성탄절\)/);
});

test("설명에 정의·이전 값·출처 주소, 쉼표·줄바꿈은 ics 규칙대로", () => {
  const s = calIcs(cal, now, "https://x.dev"), u = s.replace(/\r\n /g, "");
  assert.match(u, /DESCRIPTION:생산자가 받는 판매 가격의 변화입니다\.\\n이전 전월비 0\.3%\\n월드펄스 투자자판 https:\/\/x\.dev\/invest\//);
  assert.match(u, /SUMMARY:미국 생산자물가\(PPI\) 2026년 11월 \(미국\)/);
  assert.match(calIcs({ items: [{ id: "z", date: "2026-12-20", time: "—", country: "US", imp: 2, title: "a, b; c" }] }, now, "o"), /SUMMARY:a\\, b\\; c/);
  assert.match(s, /URL:https:\/\/www\.boj\.or\.jp/);
  for (const line of s.split("\r\n")) assert.ok(new TextEncoder().encode(line).length <= 75, line);
});

test("구독 주소 거르기: ?c=JP,KR은 그 나라만, ?hi=1은 ★ 일정만(휴장은 나라 거르기만 따름)", () => {
  const j = calIcs(cal, now, "o", { c: ["JP"] });
  assert.match(j, /일본은행/);
  assert.doesNotMatch(j, /생산자물가|휴장/);
  const h = calIcs(cal, now, "o", { hi: true });
  assert.match(h, /일본은행/);
  assert.doesNotMatch(h, /생산자물가/);
  assert.match(h, /휴장\(성탄절\)/);
  assert.match(h, /X-WR-CALNAME:월드펄스 경제 일정 \(★만\)/);
  assert.match(calIcs(cal, now, "o", { c: ["JP", "US"] }), /X-WR-CALNAME:월드펄스 경제 일정 \(일본·미국\)/);
});

test("calFilter: 주소 값 읽기 — 모르는 나라 코드는 버린다", async () => {
  const { icsOpts } = await import("../src/worker.js");
  assert.deepEqual(icsOpts(new URLSearchParams("c=kr,JP,XX&hi=1")), { c: ["KR", "JP"], hi: true });
  assert.deepEqual(icsOpts(new URLSearchParams("")), { c: [], hi: false });
});

test("금리 결정 일정 설명에 지금 금리(markets.json이 있을 때)", () => {
  const c2 = { items: [{ id: "f", date: "2026-12-17", time: "04:00", country: "US", cat: "policy", title: "FOMC 금리 결정", imp: 3 },
    { id: "g", date: "2026-12-18", time: "21:00", country: "GB", cat: "policy", title: "영국 중앙은행 금리 결정", imp: 3 }] };
  const mk = { fed: { lo: 4, hi: 4.25 }, boe: { v: 4 } };
  const u = calIcs(c2, now, "o", {}, mk).replace(/\r\n /g, "");
  assert.match(u, /DESCRIPTION:지금 목표 범위 4\.00~4\.25%\\n/);
  assert.match(u, /DESCRIPTION:지금 기준금리 4\.00%\\n/);
  assert.doesNotMatch(calIcs(c2, now, "o").replace(/\r\n /g, ""), /지금/);
});

test("지난 금리 결정은 설명에 결과(인상·인하·동결)", () => {
  const c3 = { items: [{ id: "f", date: "2026-12-10", time: "04:00", country: "US", cat: "policy", title: "FOMC 금리 결정", imp: 3 },
    { id: "e", date: "2026-12-11", time: "22:15", country: "EU", cat: "policy", title: "유럽중앙은행 금리 결정", imp: 3 }] };
  const mk = { fed: { lo: 4, hi: 4.25, d: "2026-12-12", chg: 0.25, cd: "2026-12-11" }, ecb: { v: 2.5, d: "2026-12-12", chg: 0.25, cd: "2025-09-16" } };
  const u = calIcs(c3, now, "o", {}, mk).replace(/\r\n /g, "");
  assert.match(u, /DESCRIPTION:결과 인상 0\.25%p → 목표 범위 4\.00~4\.25%\\n/);
  assert.doesNotMatch(u, /유럽중앙은행[\s\S]*DESCRIPTION:결과 동결/); // 결정 뒤 자료가 아직 하루뿐이면(창 8일 안) 결과를 쓰지 않는다
});
