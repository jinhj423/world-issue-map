// 테스트용 작은 가짜 자료: 기사 많은 KR·US(AI 요약 있음), 기사 적은 FJ(AI 요약 없음), 자료 없는 TV(meta만 있음).
export const ASOF = "2026-12-08T22:00+09:00";
const days = ["2026-12-02", "2026-12-03", "2026-12-04", "2026-12-05", "2026-12-06", "2026-12-07", "2026-12-08"];
const country = (n, g) => ({ n, b: Math.round(n / 1.1), r: 1.1, g, i: Math.round(n / 2), ib: 10, ir: 1.0, gi: g, t: -0.2, dt: 0.1,
  c: { conflict: Math.round(n / 3), politics: Math.round(n / 4) }, h: [1, 3, 2, 5], hi: [1, 2], s: [5, 6, 7, 8, 9, 10, n], si: [1, 2, 3, 4, 5, 6, 7], e: [["talks", 20, 1.6, 10]], ra: [], rs: 50 });

export const pulse = {
  v: 1, updated: "2026-12-08T22:44+09:00", asof: ASOF, baseline_days: 7, days,
  cats: { conflict: "분쟁·안보", politics: "정치·선거" }, general_cats: ["conflict", "politics"], invest_cats: ["politics"],
  evk: { talks: "회담", protest: "시위·파업", ban: "규제·금지 조치" }, evd: { talks: "정상·장관 회담" }, ev_days: 7,
  global: { n: 50000, c: { conflict: 9000, politics: 7000 }, hs: { conflict: [3, 5, 4, 6, 8, 7], politics: [2, 2, 3, 2, 4, 3] } },
  rank: { general: ["US", "KR", "FJ"], invest: ["US", "KR"], surge: ["KR"], risk: [], alert: [] },
  countries: { US: country(20000, 90), KR: country(6000, 62), FJ: country(12, 3) },
  meta: { US: { ko: "미국", en: "United States" }, KR: { ko: "한국", en: "South Korea" }, FJ: { ko: "피지", en: "Fiji" }, TV: { ko: "투발루", en: "Tuvalu" } },
  source: "GDELT",
};

export const brief = {
  v: 4, at: "2026-12-08T21:54+09:00", asof: ASOF,
  countries: {
    KR: { s: "한국에서 사이버 공격 보도가 이어졌습니다.", pts: ["공장 가동이 멈췄다는 보도가 나왔습니다."], k: ["사이버 공격"], m: 25 },
    US: { s: "미국 의회 예산 협상 보도가 많았습니다.", pts: [], k: [], m: 25 },
  },
  world: { items: [{ t: "호르무즈 해협 유조선 피격 보도가 이어졌습니다.", c: ["US"], k: "분쟁·안보" }, { t: "한국 사이버 공격 보도.", c: ["KR"], k: "과학·기술" }] },
};

export const detail = { countries: { KR: { p: [["lee", 3]], l: [["seoul", 5]], src: [["yna.co.kr", 9]], a: [] } }, ev: {} };
export const news = { days: [{ date: "2026-12-07", items: [{ text: "Korea event", ko: "한국 국회가 예산안을 처리했습니다.", c: ["KR"], src: [["Yonhap", "https://en.yna.co.kr/x"]] }] }] };
// 최근 7일 흐름: 날짜별 두드러진 사건(week.json)과 날짜별 AI 요약 기록(hist.json)
export const week = { asof: ASOF, days, countries: { KR: { e: [[], [["talks", 30, 2.5], ["protest", 12, 1.0]], [], [], [], [["ban", 40, 14.2]], []] } } };
// 날짜별 세계 이슈 기록(days.json): 지난 기록 하루. 오늘(12-08)은 brief.json·pulse.json으로 바로 만든다.
export const daysj = { v: 1, days: { "2026-12-07": { items: [{ t: "지난날 브리핑 첫 줄입니다.", c: ["US"], k: "외교" }], top: [["US", 88, 1.0, 19000], ["KR", 60, 1.2, 5000]], surge: [["KR", 1.7, 5000]], n: 48000, at: "2026-12-07T23:54+09:00", asof: "2026-12-07T23:00+09:00" } } };
export const hist = { v: 1, days: { "2026-12-07": { KR: { s: "예산안 처리 보도가 많았습니다.", k: ["예산"] } }, "2026-12-08": { KR: { s: "공장 가동이 멈췄다는 보도가 이어졌습니다.", k: ["사이버 공격", "공장"] } } } };

// data()가 부르는 raw 주소를 가짜 자료로 바꿔 준다. now를 주면 Date.now도 그 시각으로 고정한다.
export function mockFetch(files = { "pulse.json": pulse, "brief.json": brief, "detail.json": detail, "news.json": news, "week.json": week, "hist.json": hist, "days.json": daysj }) {
  globalThis.fetch = async (u) => {
    const name = String(u).split("/").pop();
    if (!(name in files)) return new Response("no", { status: 404 });
    return new Response(JSON.stringify(files[name]), { headers: { "content-type": "application/json" } });
  };
}
