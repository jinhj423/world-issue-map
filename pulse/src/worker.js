// 월드펄스 Worker — 자료 중계와 서버에서 그리는 페이지(나라·방법과 출처·sitemap).
// 자료: 같은 저장소 pulse-data 브랜치(GitHub Actions '월드펄스 수집'이 15분 단위 GDELT 파일로 만든다).
// 비밀값·D1 없음. 공개 저장소의 raw 주소를 60초 메모해 쓴다.
import { privacyBody, termsBody, LAST_UPDATED } from "./legal.js";
import { REGIONS, REGION_OF } from "./regions.js";
import { DAY_RE, dow, md, allDays, feedXml, BRIEF_CAT, catOrder, shareTop, titleOf, storyPath, storyKey, activeStories, mdRange, firstReportDay } from "./archive.js";
import { templateRequest, esc, clip, originOf, isThin, rankedCountries, neighbors, robotsTxt, sitemapXml, shareTags, ldScript, siteNodes, breadcrumb, pageNode, crumbsNav, health, beaconTag } from "./seo.js";

const REPO = "jinhj423/world-issue-map";
const RAW = `https://raw.githubusercontent.com/${REPO}/pulse-data/`;
const FILES = new Set(["pulse.json", "detail.json", "calendar.json", "markets.json", "news.json", "brief.json"]);
const memo = new Map();

let BASE = RAW; // 로컬 시험 때만 env.DATA_BASE로 바꾼다
async function data(name) {
  const hit = memo.get(name);
  if (hit && Date.now() - hit.t < 60_000) return hit.v;
  try {
    const r = await fetch(BASE + name, { cf: { cacheTtl: 60, cacheEverything: true } });
    if (!r.ok) throw new Error(String(r.status));
    const v = await r.json();
    memo.set(name, { t: Date.now(), v });
    return v;
  } catch (e) {
    if (hit) return hit.v;
    return null;
  }
}

const fmt = (n) => (n == null ? "없음" : Number(n).toLocaleString("ko-KR"));
// 받침에 따라 조사(을/를, 이/가)를 붙인다
const josa = (w, a, b) => { const c = (w || "").charCodeAt((w || "").length - 1); return w + (c >= 0xac00 && c <= 0xd7a3 && (c - 0xac00) % 28 ? a : b); };

const ED = {
  general: { path: "/", h1: "세계가 많이 다룬 이슈", mapT: "세계 보도 지수", rankT: "지금 많이 다루는 나라", topT: "가장 많이 다룬 나라",
    lead: "최근 24시간 기사 수와 평소 대비 변화로 매긴 0~100 점수입니다.", key: "g", n: "n", r: "r", hk: "h", rank: "general", cats: "general_cats" },
  invest: { path: "/invest/", h1: "투자자가 볼 세계 이슈", mapT: "시장 보도 지수", rankT: "시장 보도가 몰린 나라", topT: "시장 기사가 가장 많은 나라",
    lead: "경제·시장·에너지·무역 기사만 세어 매긴 0~100 점수입니다. 투자 권유가 아닙니다.", key: "gi", n: "i", r: "ir", hk: "hi", rank: "invest", cats: "invest_cats" },
};
// 평소 기사가 적던 사건은 배수가 수십 배로 튄다: 10배 넘으면 배수 대신 평소 건수 (app.js evRatio와 같음)
const evRatio = (r, b) => (r == null ? "" : b != null && b < 1 ? "평소엔 거의 없음" : r >= 10 && b != null ? `평소 ${fmt(Math.round(b))}건` : `평소의 ${r.toFixed(1)}배`);
const GLOBE = `<svg class="globe" viewBox="0 0 20 15" aria-hidden="true"><circle cx="10" cy="7.5" r="6.5"/><ellipse cx="10" cy="7.5" rx="2.8" ry="6.5"/><line x1="3.5" y1="7.5" x2="16.5" y2="7.5"/></svg>`;
// 인물 이름은 GDELT가 소문자로 주므로 낱말 첫 글자만 대문자로
const titled = (s) => String(s).replace(/(^|[\s\-'.])(\p{Ll})/gu, (m, a, c) => a + c.toUpperCase());
const flag = (iso, lazy = true) => `<img class="flag" src="/flags/${iso.toLowerCase()}.svg" alt="" width="24" height="18"${lazy ? ' loading="lazy"' : ""}>`;
// 화면에 보이는 소수 한 자리 값으로 판단한다(1.06은 "1.1배"로 보이므로 오른 쪽으로 친다)
const upDown = (r) => (r == null ? "" : Math.round(r * 10) >= 11 ? "up" : Math.round(r * 10) <= 9 ? "down" : "");
const clockKo = (iso) => (iso ? `${+iso.slice(5, 7)}월 ${+iso.slice(8, 10)}일 ${iso.slice(11, 16)}` : "알 수 없음");

const dd = (d) => `${+d.slice(5, 7)}.${d.slice(8, 10)}`;
const safeUrl = (u) => (/^https?:\/\//.test(u) ? u : "#");
// 위키백과 출처 이름에 남은 {{small|…}} 같은 서식을 지운다(이미 쌓인 기록용, 새 기록은 collect/wiki.py가 지움)
const srcName = (l) => String(l).replace(/\{\{[^{}]*\}\}/g, "").trim() || "출처";
const srcLinks = (src) => (src || []).map(([l, u]) => ` <a class="srcl" href="${esc(safeUrl(u))}" rel="nofollow noopener" target="_blank">${esc(srcName(l))}</a>`).join("");

// 무슨 일이 있었나: GDELT 사건 묶음(예시 기사 링크) + 위키백과 주요 사건 중 이 나라 (app.js whatHTML과 같은 모양)
// 위키백과 주제 이름: 이슈 문서가 있으면 이어지는 이슈 페이지로
const topicHTML = (it) => { const t = it.topic ? esc(it.kp || it.topic) : "", k = titleOf(it.wt); return t ? (k ? `<a class="topic" href="${esc(storyPath(k))}">${t}</a>` : `<span class="topic">${t}</span>`) : ""; };

function whatHTML(p, n, iso, det, br) {
  const es = (p.countries[iso] || {}).e || [];
  const ai = br && (br.countries || {})[iso];
  const aiHTML = ai ? `<div class="aisum"><p><span class="ait">AI 요약</span>${esc(ai.s)}</p>${ai.pts && ai.pts.length ? `<ul class="aipts">${ai.pts.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}${ai.k && ai.k.length ? `<p class="aik">${ai.k.map((k) => `<span class="tag">${esc(k)}</span>`).join("")}</p>` : ""}</div>` : "";
  const ratio = evRatio;
  const chips = es.map(([g, k, r, b]) => `<span class="evc"><b>${esc((p.evk || {})[g] || g)}</b> ${fmt(k)}건${r != null ? ` <i class="${r >= 1.5 ? "up" : r <= 0.67 ? "down" : ""}">${ratio(r, b)}</i>` : ""}</span>`).join("");
  // 사건 종류마다 뜻과 예시 기사(평소의 1.5배 넘게 늘어난 종류만) — 펼쳐 보기
  const exOf = (g) => { const x = ((det && det.ev) || {})[g]; return x ? (Array.isArray(x[0]) ? x : [x]) : []; };
  const evAll = es.length ? `<details class="evall"><summary>사건 종류 뜻과 예시 기사 보기</summary><ul>${es.map(([g, k, r, b]) => `<li><b>${esc((p.evk || {})[g] || g)}</b>: ${esc((p.evd || {})[g] || "")}. 24시간 ${fmt(k)}건${b != null ? `, 평소 약 ${fmt(Math.round(b))}건` : ""}.${exOf(g).map(([u, dom]) => ` <a class="srcl" href="${esc(safeUrl(u))}" rel="nofollow noopener" target="_blank">${esc(dom)}</a>`).join("")}</li>`).join("")}</ul></details>` : "";
  const wl = [];
  for (const d of (n && n.days) || []) for (const it of d.items) if ((it.c || []).includes(iso)) wl.push([d.date, it]);
  if (!ai && !chips && !wl.length) return `<div class="what"><h2 class="subh">무슨 일이 있었나</h2><p class="hint">두드러진 사건이 아직 잡히지 않았습니다.</p></div>`;
  return `<div class="what"><h2 class="subh">무슨 일이 있었나</h2>${aiHTML}${chips ? `<div class="evs">${chips}</div>${evAll}` : ""}${wl.length ? `<ul class="wl">${wl.slice(0, 5).map(([d, it]) => `<li><span class="wd">${dd(d)}</span><span>${topicHTML(it)}${esc(it.ko || it.text)}${it.ko ? ` <details class="origd"><summary>원문</summary>${esc(it.text)}</details>` : ""}${srcLinks(it.src)}${it.bg ? `<details class="wbg"><summary>배경 보기</summary><p>${esc(it.bgk || it.bg)}</p>${it.wu ? `<a href="${esc(safeUrl(it.wu))}" rel="noopener" target="_blank">위키백과 문서: ${esc(it.wt)}</a>` : ""}</details>` : ""}</span></li>`).join("")}</ul>` : ""}<p class="note">${ai ? `AI 요약은 이 나라를 다룬 기사 제목 ${ai.m}개와 위키백과 사건을 Claude가 읽고 새로 쓴 문장(${String(br.at).slice(11, 16)} 기준)이라 틀릴 수 있습니다. ` : ""}${chips ? "사건 종류는 GDELT가 기사 첫머리 문장을 기계로 분류한 것이라 틀릴 수 있습니다. 숫자는 그 사건을 다룬 기사 수입니다." : ""}${wl.length ? `${chips ? " " : ""}문장은 위키백과 주요 사건(CC BY-SA 4.0)${wl.some(([, it]) => it.ko) ? "을 AI로 옮긴 것" : "의 영어 원문"}입니다.` : ""}</p></div>`;
}

// 선 그래프 경로(app.js line과 같은 계산)
function line(vals, w, h, { area = false, pad = 3, cls = "spk", label = "" } = {}) {
  const n = (vals || []).length;
  if (n < 2) return "";
  const max = Math.max(1, ...vals), min = area ? 0 : Math.min(...vals);
  const d = vals.map((v, i) => `${i ? "L" : "M"}${((i / (n - 1)) * w).toFixed(1)},${(h - pad - ((v - min) / Math.max(1, max - min)) * (h - pad * 2)).toFixed(1)}`).join("");
  const a = label ? `role="img" aria-label="${esc(label)}"` : 'aria-hidden="true"';
  return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" ${a}>${area ? `<path class="${cls}-ar" d="${d}L${w},${h}L0,${h}Z"/>` : ""}<path class="${cls}" d="${d}"/></svg>`;
}

function surgeOf(p, ed) {
  if (ed === "general") return p.rank.surge || [];
  return Object.keys(p.countries).filter((i) => p.countries[i].ir != null && p.countries[i].ir >= 1.6 && p.countries[i].i >= 50)
    .sort((a, b) => p.countries[b].ir - p.countries[a].ir);
}

// 관심 나라 단추(public/fav.js가 눌린 상태를 맞춘다)
const STAR = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.55 5.17 5.7.83-4.13 4.02.98 5.68L12 16.62l-5.1 2.68.98-5.68L3.75 9.6l5.7-.83z"/></svg>`;
// 공유 단추(public/share.js: 휴대폰은 공유창, 아니면 주소 복사)
const SHARE = `<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 15V3M7 8l5-5 5 5M5 13v6a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2v-6"/></svg>`;
const shareBtn = (title) => `<button type="button" class="share" data-title="${esc(title)}" aria-label="이 페이지 공유하기">${SHARE}<span>공유</span></button>`;
const favBtn = (iso, name, label = false) => `<button type="button" class="fav${label ? " lbl" : ""}" data-iso="${iso}" data-name="${esc(name)}" aria-pressed="false" aria-label="${esc(name)} 관심 나라에 추가">${STAR}${label ? "<span>관심 나라 추가</span>" : ""}</button>`;

const arrow = (r) => ({ up: "▲ ", down: "▼ " }[upDown(r)] || "");
const rtxt = (r) => (r == null ? "계산 중" : `${arrow(r)}${r.toFixed(1)}배`);

// 순위 줄 — app.js renderRank와 같은 모양(평소 대비 화살표)
function rankRows(p, ed, limit = 10) {
  const e = ED[ed];
  return (p.rank[e.rank] || []).slice(0, limit).map((iso, k) => {
    const c = p.countries[iso], m = p.meta[iso] || {};
    return `<li data-iso="${iso}"><span class="rn">${k + 1}</span><span class="nm">${flag(iso)}<a href="/c/${iso.toLowerCase()}/">${esc(m.ko || iso)}</a></span><span class="ix">${c[e.key]}</span><span class="rt ${upDown(c[e.r])}">${rtxt(c[e.r])}</span></li>`;
  }).join("");
}

// 이 나라에서 가장 크게 늘어난 사건 묶음(기사 10건 넘고 평소의 1.5배 이상, 기사 수 × 배수가 가장 큰 것)
function evTop(p, iso) {
  let best = null;
  const sc = (x) => x[1] * Math.min(5, x[2]);
  for (const x of (p.countries[iso] || {}).e || []) if (x[1] >= 10 && x[2] != null && x[2] >= 1.5 && (!best || sc(x) > sc(best))) best = x;
  return best;
}
const evNm = (p, g) => (p.evk || {})[g] || g;
const koName = (p, iso) => esc((p.meta[iso] || {}).ko || iso);

// 요약 띠 네 칸 — app.js renderKpis와 같은 모양
// 투자자판 맨 위 숫자 띠 — public/app.js renderKpis(투자자판)와 같은 모양
function investKpi(p, cal) {
  const today = new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const end = new Date(Date.now() + (9 + 24 * 21) * 3600e3).toISOString().slice(0, 10);
  const nb = ((cal && cal.items) || []).find((x) => x.imp >= 3 && x.date >= today && x.date <= end);
  const n = nb ? Math.round((Date.parse(`${nb.date}T00:00:00+09:00`) - Date.parse(`${today}T00:00:00+09:00`)) / 864e5) : 0;
  const hs = p.global.hs || {};
  const mv = p.invest_cats.map((k) => { const v = hs[k] || []; if (v.length < 48) return null; const a = v.slice(-24).reduce((x, y) => x + y, 0), b = v.slice(-48, -24).reduce((x, y) => x + y, 0); return b > 0 ? [k, a / b] : null; })
    .filter(Boolean).sort((x, y) => y[1] - x[1])[0];
  const top = (p.rank.invest || [])[0];
  const cell = (l, v) => `<div class="kc"><span class="kl">${esc(l)}</span>${v}</div>`;
  return [
    cell("다음 중요 일정", nb ? `<a class="kv" href="#cal-${esc(nb.id)}">${esc(nb.title)} <small>${n === 0 ? "오늘" : n === 1 ? "내일" : `D-${n}`}</small></a>` : `<span class="kv">${cal ? "3주 안에 없음" : "받는 중"}</span>`),
    cell(ED.invest.topT, top ? `<a class="kv" href="/c/${top.toLowerCase()}/">${koName(p, top)} <small>${fmt(p.countries[top].i)}건</small></a>` : `<span class="kv">없음</span>`),
    !mv ? cell("어제보다 가장 늘어난 시장 분야", `<span class="kv">계산 중</span>`)
      : mv[1] >= 1.05 ? cell("어제보다 가장 늘어난 시장 분야", `<span class="kv">${esc(p.cats[mv[0]])} <small class="up">${mv[1].toFixed(1)}배</small></span>`)
      : mv[1] >= 0.95 ? cell("시장 분야 기사, 어제 대비", `<span class="kv">어제와 비슷 <small>가장 높은 ${esc(p.cats[mv[0]])} ${mv[1].toFixed(2)}배</small></span>`)
      : cell("시장 분야 기사, 어제 대비", `<span class="kv">늘어난 분야 없음 <small>가장 덜 준 ${esc(p.cats[mv[0]])} ${mv[1].toFixed(1)}배</small></span>`),
    cell("위험 신호 나라", `<span class="kv">${p.rank.alert ? `${p.rank.alert.length}곳` : "계산 중"} <small>위험 사건 평소의 2배 넘음</small></span>`),
  ].join("");
}

export function kpiStrip(p, ed, cal) {
  if (ed === "invest") return investKpi(p, cal);
  const e = ED[ed];
  const top = (p.rank[e.rank] || [])[0], sgs = surgeOf(p, ed);
  const cats = p[e.cats].map((k) => [k, p.global.c[k] || 0]).sort((a, b) => b[1] - a[1]);
  const who = (iso, tail) => `<a class="kv" href="/c/${iso.toLowerCase()}/">${koName(p, iso)}${tail}</a>`;
  const cell = (l, v) => `<div class="kc"><span class="kl">${esc(l)}</span>${v}</div>`;
  return [
    cell("24시간 전 세계 기사", `<span class="kv">${fmt(p.global.n)}</span>`),
    cell(e.topT, top ? who(top, ` <small>${fmt(p.countries[top][e.n])}건</small>`) : `<span class="kv">없음</span>`),
    cell("평소보다 크게 늘어난 나라", p.baseline_days < 3 ? `<span class="kv"><small>평소 수준 계산 중</small></span>` : `<span class="kv">${sgs.length}곳 <small>평소의 1.6배 넘음</small></span>`),
    cell("가장 많이 다룬 분야", cats[0] ? `<span class="kv">${esc(p.cats[cats[0][0]])} <small>기사의 ${Math.round((100 * cats[0][1]) / Math.max(1, p.global.n))}%</small></span>` : `<span class="kv">없음</span>`),
  ].join("");
}

// 머리의 첫 뉴스(일반판) — app.js renderSay와 같은 모양. 숫자는 그 나라 전체 기사 기준.
export function sayHTML(p, br) {
  const it = br.world.items[0];
  const iso = (it.c || []).find((x) => p.countries[x]);
  const c = iso && p.countries[iso], ev = iso && evTop(p, iso);
  const chips = c ? `<p class="bl-c"><a class="bl-chip" href="/c/${iso.toLowerCase()}/">${koName(p, iso)} ${fmt(c.n)}건</a><span class="bl-chip">평소 <b class="${upDown(c.r)}">${rtxt(c.r)}</b></span>${ev ? `<span class="bl-chip">${esc(evNm(p, ev[0]))} <b class="up">${ev[3] != null && (ev[3] < 1 || ev[2] >= 10) ? `${fmt(ev[1])}건, ${evRatio(ev[2], ev[3])}` : rtxt(ev[2])}</b></span>` : ""}</p>` : "";
  return `<p class="say-k">${(it.c || []).slice(0, 2).map((i) => flag(i, false)).join("")}<span>${it.k ? `${esc(it.k)}, ` : ""}오늘 가장 많이 보도된 일</span></p><p class="bl-t${it.t.length > 48 ? " long" : ""}">${esc(it.t)}</p>${chips}`;
}

// AI 브리핑 목록 — 서버에서 그려 둔다(검색·광고 심사가 읽는 우리 글). app.js renderBrief와 같은 모양.
// 일반판은 첫 뉴스가 머리에 있으므로 둘째부터, 투자자판은 머리가 시장 요약이라 처음부터.
export function briefBody(p, br, ed) {
  const fl = (x) => (x.c || []).slice(0, 2).map((i) => flag(i, false)).join("") || GLOBE;
  return `<ul class="bl-l">${br.world.items.slice(ed === "invest" ? 0 : 1).map((x) => {
    const j = (x.c || []).find((y) => p.countries[y]);
    return `<li><span class="bl-f">${fl(x)}${x.k ? `<span class="bl-k">${esc(x.k)}</span>` : ""}</span>${j ? `<a href="/c/${j.toLowerCase()}/">${esc(x.t)}</a>` : esc(x.t)}</li>`;
  }).join("")}</ul>`;
}

// 나라별 한 줄(순위 순 6곳, 한국·브리핑에 나온 나라는 빼고) — app.js renderLines와 같은 모양
export function lineRows(p, br, ed) {
  const used = new Set(["KR", ...((br && br.world && br.world.items) || []).flatMap((x) => x.c || [])]);
  const cs = (br && br.countries) || {};
  return (p.rank[ED[ed].rank] || []).filter((i) => !used.has(i) && (cs[i] || {}).s).slice(0, 6)
    .map((i) => `<li>${flag(i, false)}<span><a href="/c/${i.toLowerCase()}/">${koName(p, i)}</a> ${esc(cs[i].s)}</span></li>`).join("");
}

// 평소보다 크게 늘어난 곳 — app.js renderSurge와 같은 모양
function surgeRows(p, ed) {
  const e = ED[ed], xs = surgeOf(p, ed).slice(0, 6);
  if (!xs.length) return "";
  return xs.map((iso) => {
    const c = p.countries[iso], ev = evTop(p, iso);
    return `<li data-iso="${iso}"><a class="sg-r" href="/c/${iso.toLowerCase()}/">${flag(iso, false)}<span class="sg-n">${koName(p, iso)}</span><b class="up">${rtxt(c[e.r])}</b></a><p class="sg-w">${ev ? `${esc(evNm(p, ev[0]))} 늘어남, ` : ""}${ed === "invest" ? "시장 기사" : "기사"} ${fmt(c[e.n])}건</p></li>`;
  }).join("");
}

// 한국은 지금 — app.js renderKorea와 같은 모양
export function koreaBand(p, br, ed) {
  const e = ED[ed], c = p.countries.KR;
  const rk = (p.rank[e.rank] || []).indexOf("KR");
  const ai = br && (br.countries || {}).KR;
  return `<h2 id="h-kr">한국은 지금</h2><p class="hint">${rk >= 0 ? `보도 순위 ${rk + 1}위` : "순위 밖"}, 평소 <b class="${upDown(c[e.r])}">${rtxt(c[e.r])}</b></p><p class="kb-t">${ai && ai.s ? esc(ai.s) : "AI 요약을 준비하는 중입니다."}</p>${ai && (ai.pts || []).length ? `<ul class="kb-p">${ai.pts.map((x) => `<li>${esc(x)}</li>`).join("")}</ul>` : ""}<a class="kb-go" href="/c/kr/">한국 페이지</a>`;
}

async function homePage(req, env, ed) {
  const res = await env.ASSETS.fetch(templateRequest(req));
  const [p, br, cal] = await Promise.all([data("pulse.json"), data("brief.json"), ed === "invest" ? data("calendar.json") : null]);
  const hasW = !!(p && br && br.world && (br.world.items || []).length);
  const hasK = !!(p && p.countries.KR);
  const day = p ? `${+p.asof.slice(5, 7)}월 ${+p.asof.slice(8, 10)}일, ` : "";
  const e = ED[ed];
  const top = p && p.rank[e.rank] && p.rank[e.rank][0];
  const topName = top ? (p.meta[top] || {}).ko : null;
  const title = ed === "invest" ? "투자자가 볼 세계 이슈 — 시장 보도 지수 | 월드펄스 투자자판" : "오늘의 세계 이슈 — AI 브리핑과 나라별 보도 지수 | 월드펄스";
  const lead = hasW ? br.world.items[0].t : "";
  const desc = clip(lead ? `${clockKo(p.asof)} 기준 오늘 세계 언론이 많이 다룬 일: ${lead}` : topName ? `${clockKo(p.asof)} 기준 ${e.rankT} 1위는 ${topName}입니다. GDELT 전 세계 기사 수로 15분마다 다시 셉니다.` : e.lead, 155);
  const origin = originOf(req, env);
  const ld = ldScript([...siteNodes(origin), pageNode(origin, e.path, "WebPage", title, desc, p && p.asof)]);
  const rw = new HTMLRewriter()
    .on("head", { element(el) { el.append(ld, { html: true }); } })
    .on('meta[property="og:url"]', { element(el) { el.setAttribute("content", origin + e.path); } })
    .on('meta[property="og:image"]', { element(el) { el.setAttribute("content", `${origin}/og.png`); } })
    .on("body", { element(el) { el.setAttribute("data-ed", ed); const b = beaconTag(env); if (b) el.append(b, { html: true }); } })
    .on("title", { element(el) { el.setInnerContent(title); } })
    .on('meta[name="description"]', { element(el) { el.setAttribute("content", desc); } })
    .on('meta[property="og:title"]', { element(el) { el.setAttribute("content", title); } })
    .on('meta[property="og:description"]', { element(el) { el.setAttribute("content", desc); } })
    .on('link[rel="canonical"]', { element(el) { el.setAttribute("href", origin + e.path); } })
    .on("#h-board", { element(el) { el.setInnerContent(day + e.h1); } })
    .on("#h-map", { element(el) { el.setInnerContent(e.mapT); } })
    .on("#h-rank", { element(el) { el.setInnerContent(e.rankT); } })
    .on("#lead", { element(el) { el.setInnerContent(e.lead); } })
    .on(`.tabs a[data-ed="${ed}"]`, { element(el) { el.setAttribute("aria-current", "page"); } })
    .on("#asof", { element(el) { if (p) el.setInnerContent(`${clockKo(p.asof)} 기준`); } })
    .on("#kpis", { element(el) { if (p) el.setInnerContent(kpiStrip(p, ed, cal), { html: true }); } })
    .on("#brief-body", { element(el) { if (hasW) el.setInnerContent(briefBody(p, br, ed), { html: true }); } })
    .on("#h-brief", { element(el) { if (ed === "invest") el.setInnerContent("오늘 많이 보도된 일"); } })
    .on("#say", { element(el) { if (hasW && ed === "general") el.setInnerContent(sayHTML(p, br), { html: true }); } })
    .on("#lines", { element(el) { if (p) el.setInnerContent(lineRows(p, br, ed), { html: true }); } })
    .on("#brief-at", { element(el) { if (hasW && br.at) el.setInnerContent(`AI 정리 ${String(br.at).slice(11, 16)}`); } })
    .on("#surge", { element(el) { const r = p && surgeRows(p, ed); if (r) el.setInnerContent(r, { html: true }); } })
    .on("#korea", { element(el) { if (hasK) { el.removeAttribute("hidden"); el.setInnerContent(koreaBand(p, br, ed), { html: true }); } } })
    .on("#rank", { element(el) { if (p) el.setInnerContent(rankRows(p, ed), { html: true }); } });
  const out = rw.transform(res);
  const h = new Headers(out.headers);
  h.set("cache-control", "public, max-age=60");
  h.delete("etag"); h.delete("last-modified"); // 자료를 채운 화면이라 틀의 검증값은 맞지 않는다
  return new Response(out.body, { status: 200, headers: h });
}

// 바닥글 링크 줄 — public/index.html 바닥글과 같아야 한다(test/worker.test.mjs가 확인)
const FOOT_LINKS = `<p>보도량 통계이며 투자 권유가 아닙니다. <a href="/about/">세는 방법과 출처</a> · <a href="/c/">모든 나라</a> · <a href="/t/">분야별</a> · <a href="/d/">날짜별 기록</a> · <a href="/w/">주간 리포트</a> · <a href="/s/">이어지는 이슈</a> · <a href="/privacy/">개인정보처리방침</a> · <a href="/terms/">이용약관</a></p>`;

// 나라·목록·안내 페이지의 공통 틀. robots로 검색 제외, ld로 구조화 데이터를 붙인다.
// 머리 탭(public/index.html과 같은 순서·이름 — test/nav.test.mjs)
const TABS = [["/", "일반"], ["/invest/", "투자자"], ["/c/", "모든 나라"], ["/t/", "분야별"], ["/d/", "날짜별"], ["/w/", "주간", "주간 리포트"]];

// 페이지 머리(어두운 띠): 경로·제목·단추, 그 아래 설명 한 문단. shell에는 [머리, 본문]으로 넘긴다
const phead = (trail, h1, { pre = "", tools = "", lead = "", more = "" } = {}) => `<header class="phead night">${trail ? crumbsNav(trail) : ""}<div class="dh">${pre}<h1>${h1}</h1>${tools}</div>${lead ? `<p class="lead">${lead}</p>` : ""}${more}</header>`;
const legalHead = (h1) => phead([["월드펄스", "/"], [h1, null]], h1, { lead: `시행일 ${LAST_UPDATED}` });

function shell(req, env, title, desc, body, canonical, { status = 200, robots = "", ld = [], scripts = [] } = {}) {
  const origin = originOf(req, env), [head, rest] = body;
  return new Response(`<!doctype html><html lang="ko"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<title>${esc(title)}</title><meta name="description" content="${esc(desc)}"><link rel="canonical" href="${esc(origin + canonical)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(desc)}"><meta property="og:type" content="website">${shareTags(origin, canonical, robots)}<meta name="theme-color" content="#17181C">${ld.length ? ldScript(ld) : ""}
<script>try{document.documentElement.dataset.theme=localStorage.getItem("wp-theme")||(matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light")}catch(e){}</script>
<link rel="icon" href="/icon.svg" type="image/svg+xml"><link rel="manifest" href="/manifest.webmanifest"><link rel="apple-touch-icon" href="/icons/apple-touch-icon.png"><meta name="apple-mobile-web-app-title" content="월드펄스"><meta name="mobile-web-app-capable" content="yes"><link rel="preconnect" href="https://fonts.googleapis.com"><link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=IBM+Plex+Sans+KR:wght@300;400;500;600&family=IBM+Plex+Sans:wght@300;400;500;600&display=swap">
<link rel="stylesheet" href="/app.css"><script src="/theme.js" defer></script><script src="/pwa.js" defer></script><script src="/fav.js" defer></script><script src="/share.js" defer></script><link rel="alternate" type="application/rss+xml" title="월드펄스 날짜별 세계 이슈" href="/feed.xml">${scripts.map((x) => `<script src="${x}" defer></script>`).join("")}</head><body class="page">
<header class="top night"><div class="bar"><a class="brand" href="/">월드<b>펄스</b></a><nav class="tabs" aria-label="화면 고르기">${TABS.map(([h, l, t]) => `<a href="${h}"${t ? ` title="${t}"` : ""}${canonical === h || (h === "/w/" && /^\/w\//.test(canonical || "")) ? ' aria-current="page"' : ""}>${l}</a>`).join("")}</nav><div class="tools"><a class="about" href="/about/">방법과 출처</a><button type="button" class="theme inst" id="install" aria-label="앱으로 설치" title="앱으로 설치" hidden><svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3v12M7 10l5 5 5-5M5 20h14"/></svg></button><button type="button" class="theme" id="theme" aria-label="어두운 화면으로 바꾸기" title="어두운 화면으로 바꾸기"><svg class="moon" viewBox="0 0 24 24" aria-hidden="true"><path d="M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z"/></svg><svg class="sun" viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/></svg></button></div></div></header>
<main>${head}<div class="wrap">${rest}</div></main>
<footer class="foot"><p>보도량 자료 <a href="https://www.gdeltproject.org/">The GDELT Project</a>. 기사 수와 분야는 GDELT가 분류한 값을 월드펄스가 다시 센 것입니다. 사건 종류 GDELT 사건 자료, 주요 사건 문장 위키백과(CC BY-SA 4.0). 국기 그림 <a href="https://github.com/lipis/flag-icons">flag-icons</a>(MIT), 지도 Natural Earth.</p>${FOOT_LINKS}</footer>
${beaconTag(env)}</body></html>`, { status, headers: { "content-type": "text/html; charset=utf-8", "cache-control": "public, max-age=120" } });
}

// 최근 7일 흐름: 날짜마다 기사량 막대 + 그날 AI 한 줄·핵심어(hist.json) + 두드러진 사건(week.json) + 위키백과 사건(news.json), 최신 날짜부터
const DOW = "일월화수목금토";
function weekHTML(p, iso, wk, hi, nws, wsum = "") {
  const c = p.countries[iso];
  if (!c || !(c.s || []).length) return "";
  const days = p.days, max = Math.max(1, ...c.s), today = p.asof.slice(0, 10); // 자정을 넘긴 기준 시각이면 마지막 날은 오늘이 아니다
  const wd = (wk && wk.days) || [], we = ((wk && wk.countries) || {})[iso];
  const wiki = {};
  for (const d of (nws && nws.days) || []) for (const it of d.items || []) if ((it.c || []).includes(iso)) (wiki[d.date] = wiki[d.date] || []).push(it);
  // 평소의 1.5배 넘은 사건만 배수를 쓰고(10배 넘으면 '평소엔 드묾'), 평소 수준은 건수만
  const evTxt = ([g, k, r]) => `<span class="wk-ev"><b>${esc(evNm(p, g))}</b> ${fmt(k)}건${r == null || r < 1.5 ? "" : ` <i>${r >= 10 ? "평소엔 드묾" : `평소의 ${r.toFixed(1)}배`}</i>`}</span>`;
  let aiDays = 0;
  const rows = days.map((d, i) => {
    const n = (c.s || [])[i] || 0;
    const ev = (we && we.e[wd.indexOf(d)]) || [];
    const ai = (((hi && hi.days) || {})[d] || {})[iso];
    if (ai) aiDays++;
    const wl = (wiki[d] || []).slice(0, 3);
    const body = (ai ? `<p class="wk-s">${esc(ai.s)}</p>${(ai.k || []).length ? `<p class="wk-k">${ai.k.map((k) => `<span class="tag">${esc(k)}</span>`).join("")}</p>` : ""}` : "")
      + (ev.length ? `<p class="wk-e">${ev.map(evTxt).join("")}</p>` : "")
      + (wl.length ? `<ul class="wk-w">${wl.map((it) => `<li>${esc(it.ko || it.text)}${srcLinks(it.src)}</li>`).join("")}</ul>` : "");
    const md = `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일`;
    return `<li class="wk-d" data-day="${d}"><div class="wk-h"><span class="wk-date">${+d.slice(5, 7)}.${d.slice(8, 10)} <small>${DOW[new Date(`${d}T12:00:00+09:00`).getUTCDay()]}</small>${d === today ? " <em>오늘</em>" : ""}</span><span class="wk-bar" role="img" aria-label="${md} 기사 ${fmt(n)}건"><i style="width:${((100 * n) / max).toFixed(1)}%"></i></span><span class="wk-n">${fmt(n)}건</span></div>${body ? `<div class="wk-b">${body}</div>` : `<p class="wk-none">두드러진 사건이 없었습니다.</p>`}</li>`;
  }).reverse().join("");
  const note = `기사 수는 그날(한국 시간) ${esc(josa((p.meta[iso] || {}).ko || iso, "을", "를"))} 다룬 전 세계 기사이고 마지막 날은 ${clockKo(p.asof)}까지입니다. 사건 종류는 GDELT 기계 분류이며 '평소'는 최근 7일 중앙값과 비교했습니다.`
    + (aiDays ? " 날짜별 AI 요약은 그날 마지막으로 쓴 것입니다." : "") + (aiDays < days.length ? " AI 요약은 날마다 쌓이는 중이라 앞 날짜는 사건 종류만 보입니다." : "");
  return `<section class="card wk" aria-labelledby="h-wk"><div class="ch"><h2 id="h-wk">최근 7일 흐름</h2><span class="hint">최신 날짜부터</span></div>${wsum}<ol class="wk-l">${rows}</ol><p class="note">${note}</p></section>`;
}

async function countryPage(req, env, iso) {
  const [p, d, nws, br, wk, hi, wj] = await Promise.all([data("pulse.json"), data("detail.json"), data("news.json"), data("brief.json"), data("week.json"), data("hist.json"), weeklyData()]);
  if (!p) return shell(req, env, "월드펄스", "자료를 받지 못했습니다.", [phead(null, "자료를 받지 못했습니다", { lead: `잠시 뒤 다시 열어 주세요.` }), ""], "/", { status: 503, robots: "noindex" });
  const m = p.meta[iso];
  if (!m) return shell(req, env, "없는 나라 | 월드펄스", "월드펄스에 없는 나라 코드입니다.", [phead(null, "없는 나라 코드입니다", { lead: `주소를 확인하거나 <a href="/c/">모든 나라</a>에서 나라를 골라 주세요.` }), ""], "/c/", { status: 404, robots: "noindex" });
  const c = p.countries[iso];
  const name = m.ko;
  const path = `/c/${iso.toLowerCase()}/`;
  const trail = [["월드펄스", "/"], ["모든 나라", "/c/"], [name, null]];
  const origin = originOf(req, env);
  const robots = isThin(p, br, iso) ? "noindex,follow" : "";
  const nb = neighbors(p, iso);
  const nbHTML = `<section class="card"><h2 class="subh">순위가 가까운 나라</h2><ol class="plain">${nb.map((x) => `<li><span>${flag(x)}<a href="/c/${x.toLowerCase()}/">${koName(p, x)}</a></span><span class="v">보도 지수 ${p.countries[x].g}</span></li>`).join("")}</ol><p class="note"><a href="/c/">모든 나라 보도 지수 보기</a></p></section>`;
  if (!c) {
    const title = `${name} 뉴스 보도 흐름 | 월드펄스`, desc = `${josa(name, "을", "를")} 다룬 최근 24시간 전 세계 기사 수와 분야`;
    return shell(req, env, title, desc,
      [phead(trail, esc(name), { pre: flag(iso, false), tools: favBtn(iso, name, true), lead: `최근 24시간 동안 ${esc(josa(name, "을", "를"))} 다룬 기사가 적어 지수를 매기지 않았습니다.` }), nbHTML], path,
      { robots, ld: [breadcrumb(origin, trail), pageNode(origin, path, "WebPage", title, desc, p.asof)] });
  }
  const gi = p.rank.general.indexOf(iso), ii = p.rank.invest.indexOf(iso);
  const cats = Object.entries(c.c || {}).sort((a, b) => b[1] - a[1]);
  const topCat = cats[0];
  const sent = [
    `${clockKo(p.asof)}까지 24시간 동안 전 세계 언론 기사 ${fmt(c.n)}건이 ${josa(name, "을", "를")} 다뤘습니다.`,
    c.r != null ? `평소 몫대로라면 약 ${fmt(c.b)}건이 나올 시간이라 평소의 ${c.r.toFixed(1)}배입니다.` : `평소 수준은 3일치 자료가 모이면 계산합니다.`,
    topCat ? `가장 많이 다룬 분야는 ${p.cats[topCat[0]]}(${fmt(topCat[1])}건)입니다.` : "",
  ].filter(Boolean).join(" ");
  const det = (d && d.countries && d.countries[iso]) || { p: [], l: [], src: [], a: [] };
  const maxCat = Math.max(1, ...cats.map((x) => x[1]));
  const list = (xs, unit) => xs.length ? `<ol class="plain">${xs.map(([k, v]) => `<li><span>${esc(k)}</span><span class="v">${fmt(v)}${unit}</span></li>`).join("")}</ol>` : `<p class="state">아직 없습니다.</p>`;
  const safe = (u) => (/^https?:\/\//.test(u) ? u : "#");
  const arts = det.a.length ? `<ul class="arts">${det.a.map(([t, u, s, ks]) => `<li><span class="t">${esc(String(t).replace("-", "."))}</span><span class="s"><span class="src">${esc(s)}</span>${ks.length ? `<span class="tags">${ks.slice(0, 3).map((k) => `<span class="tag">${esc(p.cats[k] || k)}</span>`).join("")}</span>` : ""}</span><a href="${esc(safe(u))}" rel="nofollow noopener" target="_blank">원문 보기</a></li>`).join("")}</ul>` : `<p class="state">아직 없습니다.</p>`;
  const h48 = c.h && c.h.length > 1
    ? `<div class="chart">${line(c.h, 700, 150, { area: true, pad: 6, cls: "big", label: `최근 48시간 시간별 기사 수, 가장 많은 시간 ${fmt(Math.max(...c.h))}건` })}</div><div class="axis"><span>48시간 전</span><span>24시간 전</span><span>${p.asof.slice(11, 16)}</span></div>`
    : `<div class="chart"><div class="empty">기사가 적어 시간별 흐름은 그리지 않습니다</div></div>`;
  const head = phead(trail, esc(name), {
    pre: flag(iso, false), tools: `${favBtn(iso, name, true)}${shareBtn(`${name} 오늘의 이슈 — 월드펄스`)}`, lead: esc(sent), more: `
  <p class="ranks"><span>일반 ${gi >= 0 ? gi + 1 + "위" : "순위 밖"}</span><span>투자자 ${ii >= 0 ? ii + 1 + "위" : "순위 밖"}</span></p>
  <div class="dnum">
    <div><span class="dv">${c.g}</span><span class="dl">보도 지수</span></div>
    <div><span class="dv">${fmt(c.n)}</span><span class="dl">24시간 기사${c.b == null ? "" : `, 평소 약 ${fmt(c.b)}건`}</span></div>
    <div><span class="dv">${fmt(c.i)}</span><span class="dl">시장 관련 기사</span></div>
    <div><span class="dv">${c.t == null ? "없음" : c.t.toFixed(1)}</span><span class="dl">논조${c.dt == null ? "" : Math.abs(c.dt) < 0.05 ? ", 평소와 같음" : `, 평소보다 ${c.dt > 0 ? "+" : ""}${c.dt.toFixed(1)}`}</span></div>
  </div>` });
  const body = [head, `<section class="card">
  ${whatHTML(p, nws, iso, det, br)}
</section>
${weekHTML(p, iso, wk, hi, nws, weekSum(p, wj, iso))}
<section class="card">
  <div class="det">
    <div>
      <h2 class="subh">최근 48시간 시간별 기사 수</h2>${h48}
    </div>
    <div>
      <h2 class="subh">분야별 기사</h2>
      <ul class="cats">${cats.map(([k, v]) => `<li><span>${esc(p.cats[k])}</span><span class="cb" aria-hidden="true"><i style="width:${((v / maxCat) * 100).toFixed(1)}%"></i></span><span class="cv">${fmt(v)}</span></li>`).join("")}</ul>
      <p class="note">한 기사가 여러 분야에 들 수 있습니다. 논조는 GDELT가 단어로 계산한 평균이며 0보다 작으면 부정적인 단어가 많다는 뜻입니다.</p>
    </div>
  </div>
</section>
<section class="card">
  <div class="extra flat">
    <div><h2 class="subh">많이 나온 인물</h2>${list(det.p.map(([k, v]) => [titled(k), v]), "건")}</div>
    <div><h2 class="subh">많이 나온 장소</h2>${list(det.l, "회")}</div>
    <div><h2 class="subh">많이 다룬 언론</h2>${list(det.src, "건")}</div>
    <div class="artsbox">${det.a.length ? `<details class="artsd"><summary>최근 기사 원문 링크 ${det.a.length}개</summary>${arts}</details>` : `<h2 class="subh">최근 기사</h2>${arts}`}<p class="note">기사 제목은 언론사 저작물이라 싣지 않고 원문으로 연결합니다.</p></div>
  </div>
</section>
${nbHTML}`];
  const ai = br && (br.countries || {})[iso];
  const title = ai ? `${name} 뉴스 이슈 요약 · 보도 지수 | 월드펄스` : `${name} 뉴스 보도 흐름 · 보도 지수 | 월드펄스`;
  const desc = clip(ai && ai.s ? `${ai.s} ${clockKo(p.asof)} 기준 24시간 기사 ${fmt(c.n)}건${c.r != null ? `, 평소의 ${c.r.toFixed(1)}배` : ""}.` : sent, 155);
  return shell(req, env, title, desc, body, path, { robots, ld: [breadcrumb(origin, trail), pageNode(origin, path, "WebPage", title, desc, p.asof)] });
}

// 모든 나라 목록(허브) — 나라 페이지마다 홈에서 두 번 안에 닿게 한다.
// 서버가 전체 줄을 그리고(검색엔진용), public/list.js가 찾기·정렬·지역 필터를 붙인다.
async function hubPage(req, env) {
  const [p, br] = await Promise.all([data("pulse.json"), data("brief.json")]);
  if (!p) return shell(req, env, "월드펄스", "자료를 받지 못했습니다.", [phead(null, "자료를 받지 못했습니다", { lead: `잠시 뒤 다시 열어 주세요.` }), ""], "/c/", { status: 503, robots: "noindex" });
  const origin = originOf(req, env);
  const trail = [["월드펄스", "/"], ["모든 나라", null]];
  const list = rankedCountries(p);
  const rest = Object.keys(p.meta).filter((i) => !p.countries[i]).sort((a, b) => p.meta[a].ko.localeCompare(p.meta[b].ko, "ko"));
  const total = list.length + rest.length;
  const attrs = (iso, c, k) => `data-iso="${iso}" data-ko="${esc((p.meta[iso] || {}).ko || iso)}" data-en="${esc((p.meta[iso] || {}).en || "")}" data-reg="${REGION_OF[iso] || ""}" data-g="${c ? c.g : -1}" data-r="${c && c.r != null ? c.r : ""}" data-n="${c ? c.n : 0}" data-rank="${k}"`;
  const rows = list.map((iso, k) => {
    const c = p.countries[iso], ai = br && (br.countries || {})[iso];
    return `<li ${attrs(iso, c, k + 1)}><span class="rn">${k + 1}</span>${favBtn(iso, (p.meta[iso] || {}).ko || iso)}<span class="nm">${flag(iso)}<a href="/c/${iso.toLowerCase()}/">${koName(p, iso)}</a></span><span class="ix">${c.g}</span><span class="rt ${upDown(c.r)}">${rtxt(c.r)}</span>${ai && ai.s ? `<p class="s">${esc(ai.s)}</p>` : ""}</li>`;
  }).join("") + rest.map((iso) => `<li ${attrs(iso, null, "")}><span class="rn"></span>${favBtn(iso, p.meta[iso].ko)}<span class="nm">${flag(iso)}<a href="/c/${iso.toLowerCase()}/">${koName(p, iso)}</a></span><span class="ix">–</span><span class="rt">기사 적음</span></li>`).join("");
  const nReg = (k) => [...list, ...rest].filter((i) => REGION_OF[i] === k).length;
  const chip = (k, label, n) => `<button type="button" class="chip" data-reg="${k}" aria-pressed="${k === "all"}">${label}${n === "" ? ` <small id="fav-n"></small>` : ` <small>${n}</small>`}</button>`;
  const title = "모든 나라 보도 지수와 AI 요약 | 월드펄스";
  const desc = `${clockKo(p.asof)} 기준 ${list.length}개 나라를 최근 24시간 전 세계 기사 수로 매긴 보도 지수 순서로 보여 줍니다. 나라마다 AI가 쓴 한 줄 요약을 함께 싣습니다.`;
  const body = [phead(trail, "모든 나라", { lead: `${esc(clockKo(p.asof))} 기준 최근 24시간 전 세계 기사로 매긴 보도 지수(0~100)와 평소 대비 변화입니다. ☆를 누르면 홈 위쪽 '내 관심 나라'에 고정됩니다.` }), `<section class="card lst">
  <div class="ltools">
    <div class="lrow">
      <label class="lsearch"><svg viewBox="0 0 20 20" aria-hidden="true"><circle cx="9" cy="9" r="6"/><line x1="13.5" y1="13.5" x2="18" y2="18"/></svg><input id="lq" type="search" placeholder="나라 이름으로 찾기 (한글·영어)" aria-label="나라 이름으로 찾기" autocomplete="off" spellcheck="false"></label>
      <div class="seg" role="group" aria-label="정렬"><button type="button" data-sort="g" aria-pressed="true">보도 지수</button><button type="button" data-sort="r" aria-pressed="false">늘어난 순</button><button type="button" data-sort="ko" aria-pressed="false">가나다</button></div>
    </div>
    <div class="chips rchips" role="group" aria-label="지역">${chip("all", "전체", total)}${chip("fav", "☆ 관심", "")}${REGIONS.map(([k, ko]) => chip(k, ko, nReg(k))).join("")}</div>
    <p class="lcount" id="lcount" aria-live="polite">${total}곳</p>
  </div>
  <ol class="allc" id="allc">${rows}</ol>
  <p class="state lnone" id="lnone" hidden></p>
  <p class="note">순위 숫자는 보도 지수 순위입니다. 한 줄 요약은 그 나라를 다룬 기사 제목과 위키백과 사건을 Claude(AI)가 읽고 새로 쓴 문장이라 틀릴 수 있습니다. <a href="/about/">세는 방법과 출처</a></p>
</section>`];
  return shell(req, env, title, desc, body, "/c/", { scripts: ["/alias.js", "/list.js"], ld: [breadcrumb(origin, trail), pageNode(origin, "/c/", "CollectionPage", title, desc, p.asof)] });
}

// ── 날짜별 세계 이슈 기록 ──
const rankLi = (p, [iso, g, r], k) => `<li><span><i class="no">${k + 1}</i>${flag(iso)}<a href="/c/${iso.toLowerCase()}/">${koName(p, iso)}</a></span><span class="v">지수 ${g ?? "–"} <b class="${upDown(r)}">${rtxt(r)}</b></span></li>`;
const briefLis = (p, items) => items.map((x) => {
  const cs = (x.c || []).filter((i) => p.meta[i]);
  return `<li>${x.k ? `<span class="tag">${esc(x.k)}</span> ` : ""}${esc(x.t)}${cs.length ? ` <span class="dl-c">${cs.map((i) => `<a href="/c/${i.toLowerCase()}/">${flag(i)}${koName(p, i)}</a>`).join("")}</span>` : ""}</li>`;
}).join("");

// 자료를 잠깐 못 받은 것과 기록이 없는 것은 다르다: 404로 답하면 검색에서 멀쩡한 주소가 지워진다
const noData = (req, env, path) => shell(req, env, "월드펄스", "자료를 받지 못했습니다.", [phead(null, "자료를 받지 못했습니다", { lead: `잠시 뒤 다시 열어 주세요.` }), ""], path, { status: 503, robots: "noindex" });

async function dayIndex(req, env) {
  const [p, br, dj] = await Promise.all([data("pulse.json"), data("brief.json"), data("days.json")]);
  const origin = originOf(req, env), days = p ? allDays(dj, br, p) : {};
  const keys = Object.keys(days).sort().reverse();
  const trail = [["월드펄스", "/"], ["날짜별 기록", null]];
  const title = "날짜별 세계 이슈 기록 | 월드펄스", desc = "그날 전 세계 언론이 많이 다룬 일을 AI가 정리한 브리핑과 많이 다룬 나라를 날짜별로 모았습니다.";
  const rows = keys.map((d) => `<li><a href="/d/${d}/"><span class="di-d">${+d.slice(5, 7)}.${d.slice(8, 10)} <small>${dow(d)}</small></span><span class="di-t">${esc((days[d].items[0] || {}).t || "")}</span><span class="di-n">${days[d].items.length}줄</span></a></li>`).join("");
  const body = [phead(trail, "날짜별 세계 이슈 기록", { lead: `그날 마지막으로 정리한 AI 브리핑과 많이 다룬 나라입니다. 하루가 지날 때마다 한 줄씩 쌓입니다. 한 주를 묶어 본 글은 <a href="/w/">주간 리포트</a>에서, 여러 날 이어진 사건은 <a href="/s/">이어지는 이슈</a>에서 볼 수 있습니다.` }), `<section class="card"><ol class="dindex">${rows || `<li class="state">아직 기록이 없습니다.</li>`}</ol></section>
<section class="card rssn"><h2 class="subh">RSS로 받아 보기</h2><p>Feedly·Inoreader 같은 RSS 앱에 아래 주소를 넣으면 새 날짜 기록이 올라올 때마다 앱에서 받아 볼 수 있습니다. 주소를 브라우저에서 바로 열면 앱용 코드가 보입니다.</p><p class="rss-u"><span>${esc(origin)}/feed.xml</span><button type="button" class="share copy" data-url="/feed.xml" data-copy aria-label="RSS 주소 복사하기"><span>주소 복사</span></button></p></section>`];
  return shell(req, env, title, desc, body, "/d/", { ld: [breadcrumb(origin, trail), pageNode(origin, "/d/", "CollectionPage", title, desc, p && p.asof)] });
}

async function dayPage(req, env, day) {
  const [p, br, dj] = await Promise.all([data("pulse.json"), data("brief.json"), data("days.json")]);
  const days = p ? allDays(dj, br, p) : {}, e = days[day];
  if (!e && !(p && br && dj)) return noData(req, env, "/d/");
  if (!e) return shell(req, env, "기록이 없는 날 | 월드펄스", "이 날짜의 기록이 없습니다.", [phead(null, "이 날짜의 기록이 없습니다", { lead: `<a href="/d/">날짜별 기록</a>에서 날짜를 골라 주세요.` }), ""], "/d/", { status: 404, robots: "noindex" });
  const origin = originOf(req, env), keys = Object.keys(days).sort(), at = keys.indexOf(day);
  const prev = keys[at - 1], next = keys[at + 1];
  const path = `/d/${day}/`, trail = [["월드펄스", "/"], ["날짜별 기록", "/d/"], [md(day), null]];
  const h1 = `${day.slice(0, 4)}년 ${md(day)} 세계 이슈`;
  const title = `${h1} — AI 브리핑과 많이 다룬 나라 | 월드펄스`;
  const desc = clip(`${md(day)} 전 세계 언론이 많이 다룬 일: ${e.items.map((x) => x.t).join(" ")}`, 155);
  const body = [phead(trail, `${h1}`, { tools: `${shareBtn(`${md(day)} 세계 이슈 — 월드펄스`)}`, lead: `${e.at ? `AI 정리 ${String(e.at).slice(11, 16)}` : ""}${e.n ? ` · 그때까지 24시간 전 세계 기사 ${fmt(e.n)}건` : ""}` }), `<section class="card dayp">
  <h2 class="subh gap">AI 브리핑</h2><ol class="dlist">${briefLis(p, e.items)}</ol>
  <div class="cols2 gap">
    <div><h2 class="subh">많이 다룬 나라</h2><ol class="plain">${(e.top || []).map((x, k) => rankLi(p, x, k)).join("")}</ol></div>
    <div><h2 class="subh">평소보다 크게 늘어난 곳</h2><ol class="plain">${(e.surge || []).length ? e.surge.map(([iso, r, n]) => `<li><span>${flag(iso)}<a href="/c/${iso.toLowerCase()}/">${koName(p, iso)}</a></span><span class="v">기사 ${fmt(n)}건 <b class="up">${rtxt(r)}</b></span></li>`).join("") : `<li><span class="v">평소의 1.6배를 넘은 곳이 없었습니다.</span></li>`}</ol></div>
  </div>
  <nav class="dnav" aria-label="다른 날짜">${prev ? `<a rel="prev" href="/d/${prev}/">← ${md(prev)}</a>` : "<span></span>"}<a href="/d/">모든 날짜</a>${next ? `<a rel="next" href="/d/${next}/">${md(next)} →</a>` : "<span></span>"}</nav>
  <p class="note">AI 브리핑은 그날 마지막으로 정리한 것으로, 전 세계 기사 제목과 위키백과 사건을 Claude(AI)가 읽고 새로 쓴 문장이라 틀릴 수 있습니다. 숫자는 GDELT 기사 수입니다. <a href="/about/">세는 방법과 출처</a></p>
</section>`];
  return shell(req, env, title, desc, body, path, { ld: [breadcrumb(origin, trail), { ...pageNode(origin, path, "WebPage", title, desc, e.at), datePublished: e.at || day }] });
}

// ── 분야별 ──
async function catIndex(req, env) {
  const p = await data("pulse.json");
  if (!p) return shell(req, env, "월드펄스", "자료를 받지 못했습니다.", [phead(null, "자료를 받지 못했습니다"), ""], "/t/", { status: 503, robots: "noindex" });
  const origin = originOf(req, env), gl = p.global || {}, trail = [["월드펄스", "/"], ["분야별", null]];
  const rows = catOrder(p).map((k) => `<li><a class="ci-t" href="/t/${k}/">${esc(p.cats[k])}</a><span class="ci-n">${fmt((gl.c || {})[k])}건 <small>${Math.round((100 * ((gl.c || {})[k] || 0)) / Math.max(1, gl.n))}%</small></span><span class="ci-s">${line((gl.hs || {})[k] || [], 160, 30, { area: true, cls: "mln" })}</span><span class="ci-c">${shareTop(p, k, 3).map(([i, f]) => `${flag(i)}${koName(p, i)} <small>${Math.round(100 * f)}%</small>`).join(" · ")}</span></li>`).join("");
  const title = "분야별 세계 보도 — 분쟁·정치·경제·에너지 | 월드펄스", desc = `${clockKo(p.asof)} 기준 최근 24시간 전 세계 기사를 분야별로 세어, 분야마다 많이 다뤄진 나라를 보여 줍니다.`;
  const body = [phead(trail, "분야별", { lead: `${esc(clockKo(p.asof))} 기준 최근 24시간 전 세계 기사를 분야별로 셌습니다. 분야마다 자기 나라 기사 중 이 분야 비중이 큰 나라 세 곳을 함께 적었습니다. 한 기사가 여러 분야에 들 수 있습니다.` }), `<section class="card"><ol class="cindex">${rows}</ol></section>`];
  return shell(req, env, title, desc, body, "/t/", { ld: [breadcrumb(origin, trail), pageNode(origin, "/t/", "CollectionPage", title, desc, p.asof)] });
}

async function catPage(req, env, key) {
  const [p, br] = await Promise.all([data("pulse.json"), data("brief.json")]);
  if (!p) return noData(req, env, "/t/");
  if (!(p.cats || {})[key]) return shell(req, env, "없는 분야 | 월드펄스", "월드펄스에 없는 분야입니다.", [phead(null, "없는 분야입니다", { lead: `<a href="/t/">분야별</a>에서 골라 주세요.` }), ""], "/t/", { status: p ? 404 : 503, robots: "noindex" });
  const origin = originOf(req, env), name = p.cats[key], gl = p.global || {}, n = (gl.c || {})[key] || 0;
  const path = `/t/${key}/`, trail = [["월드펄스", "/"], ["분야별", "/t/"], [name, null]];
  const list = Object.keys(p.countries).filter((i) => (p.countries[i].c || {})[key] >= 5).sort((a, b) => p.countries[b].c[key] - p.countries[a].c[key]).slice(0, 30);
  const max = Math.max(1, ...list.map((i) => p.countries[i].c[key]));
  const items = ((br && br.world && br.world.items) || []).filter((x) => (BRIEF_CAT[x.k] || []).includes(key));
  const h1 = `${name} 보도가 많은 나라`;
  const title = `${name} 뉴스 — 나라별 보도 순위와 48시간 흐름 | 월드펄스`;
  const desc = `${clockKo(p.asof)} 기준 최근 24시간 전 세계 ${name} 기사 ${fmt(n)}건 중 가장 많이 다뤄진 나라는 ${list[0] ? koName(p, list[0]) : "없음"}입니다.`;
  const rows = list.map((i, k) => { const c = p.countries[i], v = c.c[key];
    return `<li><span class="rn">${k + 1}</span><span class="nm">${flag(i)}<a href="/c/${i.toLowerCase()}/">${koName(p, i)}</a></span><span class="cb" aria-hidden="true"><i style="width:${((100 * v) / max).toFixed(1)}%"></i></span><span class="cv">${fmt(v)}건</span><span class="cp">그 나라 기사의 ${Math.round((100 * v) / Math.max(1, c.n))}%</span></li>`; }).join("");
  const body = [phead(trail, `${h1}`, { tools: `${shareBtn(`${name} 보도가 많은 나라 — 월드펄스`)}`, lead: `${esc(clockKo(p.asof))} 기준 최근 24시간 전 세계 ${esc(name)} 기사 ${fmt(n)}건, 전체 기사의 ${Math.round((100 * n) / Math.max(1, gl.n))}%입니다.` }), `<section class="card catp">
  <h2 class="subh gap">최근 48시간 ${esc(name)} 기사 흐름</h2>
  <div class="chart">${line((gl.hs || {})[key] || [], 700, 150, { area: true, pad: 6, cls: "big", label: `최근 48시간 시간별 ${name} 기사 수` }) || `<div class="empty">흐름을 그릴 자료가 아직 없습니다</div>`}</div><div class="axis"><span>48시간 전</span><span>24시간 전</span><span>${p.asof.slice(11, 16)}</span></div>
  ${items.length ? `<h2 class="subh gap">오늘 AI 브리핑 중 이 분야</h2><ol class="dlist">${briefLis(p, items)}</ol>` : ""}
  <h2 class="subh gap">이 분야 비중이 큰 나라</h2><p class="hint">그 나라를 다룬 기사 중 ${esc(name)} 기사 비율이 높은 곳입니다(이 분야 기사가 적은 나라는 뺌).</p><ol class="plain shr">${shareTop(p, key).map(([i, f]) => `<li><span>${flag(i)}<a href="/c/${i.toLowerCase()}/">${koName(p, i)}</a></span><span class="v">${fmt(p.countries[i].c[key])}건 <b>${Math.round(100 * f)}%</b></span></li>`).join("")}</ol>
  <h2 class="subh gap">기사 수 순위</h2><ol class="catr">${rows || `<li class="state">이 분야 기사가 아직 적습니다.</li>`}</ol>
  <h2 class="subh gap">다른 분야</h2><div class="chips cother">${catOrder(p).filter((k) => k !== key).map((k) => `<a class="chip" href="/t/${k}/">${esc(p.cats[k])}</a>`).join("")}</div>
  <p class="note">분야는 GDELT가 기사에 붙인 주제 코드를 월드펄스가 묶은 것이고, 한 기사가 여러 분야에 들 수 있습니다. 보도량 통계이며 투자 권유가 아닙니다.</p>
</section>`];
  return shell(req, env, title, desc, body, path, { ld: [breadcrumb(origin, trail), pageNode(origin, path, "CollectionPage", title, desc, p.asof)] });
}

function aboutPage(req, env) {
  const trail = [["월드펄스", "/"], ["방법과 출처", null]];
  const body = [phead(trail, "방법과 출처", { lead: "월드펄스는 전 세계 언론 기사를 나라별로 세어, 어느 나라가 지금 많이 다뤄지는지 보여 줍니다." }), `<section class="card prose">
<h2>무엇을 세나요</h2>
<p>GDELT 프로젝트가 15분마다 공개하는 기사 목록(영어 기사와 65개 언어 번역 기사)에서, 본문에 나라가 나온 기사를 셉니다. 한 기사에 여러 나라가 나오면 나라마다 한 번씩 셉니다.</p>
<p>GDELT 파일은 보통 1시간쯤 늦게 올라와서, 화면의 기준 시각도 그만큼 늦습니다. 기준 시각은 두 기사 목록이 모두 들어온 마지막 정시입니다.</p>
<h2>보도 지수</h2>
<p>최근 24시간 기사 수(65%)와 평소 대비 변화(35%)를 합친 0~100 점수입니다. 평소 수준은 지난 7일 동안 전체 기사 중 그 나라 몫의 중앙값으로 계산해, 주말처럼 전체 기사가 줄어드는 날에도 비교가 흔들리지 않게 했습니다.</p>
<p>투자자판은 경제·시장·금리·에너지·무역·제재 분야 기사만 세어 같은 방식으로 계산합니다.</p>
<h2>지도 색</h2>
<p>지도 색은 지수 값이 아니라 나라끼리의 순위입니다. 기사가 있는 나라를 7단계로 나눠 밝을수록 위쪽이고, 가장 밝은 색은 위에서 약 8%까지입니다. 기사가 적은 나라는 바탕과 비슷한 어두운 색입니다.</p>
<h2>분야와 논조</h2>
<p>분야는 GDELT가 기사에 붙인 주제 코드를 월드펄스가 묶은 것입니다. 한 기사가 여러 분야에 들 수 있습니다.</p>
<p>논조는 GDELT가 기사 단어로 계산한 값의 평균입니다. 0보다 작으면 부정적인 단어가 많다는 뜻이고, 사건의 좋고 나쁨을 판단한 값은 아닙니다.</p>
<h2>무슨 일이 있었나</h2>
<p>나라마다 붙는 사건 종류(교전, 체포·기소, 시위·파업, 협정 서명 등)는 GDELT가 기사 첫머리 문장을 기계로 읽어 분류한 사건 자료를 묶은 것입니다. 숫자는 그 사건을 다룬 기사 수이고, 평소 대비는 지난 7일 동안 전체 사건 중 그 몫의 중앙값과 비교합니다. 기계 분류라 틀리게 잡히는 경우가 있습니다.</p>
<p>"세계에서 있었던 일"은 위키백과 편집자들이 날마다 정리하는 주요 사건(Portal:Current events)을 링크와 서식만 빼고 Claude(AI)로 한국어로 옮긴 것입니다. 기계 번역이라 어색할 수 있어 '원문' 단추로 영어 문장을 함께 보여 줍니다. 이 문장들은 원문과 같은 CC BY-SA 4.0 라이선스를 따릅니다.</p>
<h2>투자 위험 신호</h2>
<p>투자자판의 "투자 위험 신호"는 사건 종류 중 무력 충돌(교전·공습·폭탄 공격 등), 정치 불안(시위·폭동·폭력 진압 등), 제재와 관계 악화, 사이버 공격 기사가 10건 넘고 평소의 2배를 넘게 늘어난 나라를 고른 것입니다. 늘어난 기사 수와 배수로 순서를 매깁니다. 보도량 신호이며 투자 권유가 아닙니다.</p>
<h2>앱으로 설치</h2>
<p>휴대폰 홈 화면에 앱처럼 둘 수 있습니다. 안드로이드 크롬·삼성 인터넷은 위쪽의 내려받기 단추(또는 브라우저 메뉴의 "앱 설치"·"홈 화면에 추가")를 누르면 됩니다. 아이폰 사파리는 아래쪽 공유 단추 → "홈 화면에 추가"를 누릅니다. 설치한 뒤에는 인터넷이 끊겨도 마지막으로 본 화면이 열립니다.</p>
<h2>AI 요약</h2>
<p>나라마다 붙는 "AI 요약"은 그 나라를 다룬 여러 언어의 기사 제목 표본(최근 24시간, 최대 25개)과 위키백과 주요 사건, 평소보다 늘어난 사건 종류를 Claude(AI)가 함께 읽고 새로 쓴 한 줄 요약과 이슈 2~3줄입니다. 첫 화면의 "AI 브리핑"은 이 나라별 요약과 위키백과 사건, 보도가 크게 늘어난 나라를 다시 읽고 오늘의 큰 흐름 5~6가지를 골라 분야를 붙인 것입니다. 첫 줄 아래 숫자(기사 수, 평소 대비)는 AI가 아니라 GDELT 기사 수로 센 값입니다. 둘 다 2시간마다 다시 씁니다.</p>
<p>여러 제목에서 되풀이되는 사실만 뽑아 직접 쓴 문장이며, 기사 제목 문장은 화면에 옮기지 않습니다(한국어 제목과 15자 넘게 겹치는 문장은 자동으로 버립니다). 원인 추측·평가·전망은 쓰지 않지만, AI가 쓴 글이라 틀리거나 빠뜨린 내용이 있을 수 있습니다. 한국·북한·미국·중국·일본·러시아·우크라이나·대만·이스라엘·이란은 늘 요약합니다.</p>
<h2>투자자판 '시장에 닿는 이슈'</h2>
<p>투자자판 맨 위의 이슈는 Claude(AI)가 위의 나라별 요약, 시장 관련 기사 통계, 위험 사건 통계, 앞으로 3주 경제 일정을 읽고 시장과 맞닿은 일 3~5개를 고른 것입니다. 이슈마다 보도된 사실, 닿는 시장 분야(정해 둔 목록에서만), 그 일이 번지거나 가라앉을 때 앞으로 나올 수 있는 보도의 종류, 이어지는 일정을 적습니다. 가격이 오르거나 내릴지, 사거나 팔지는 쓰지 않으며, 그런 표현이 들어간 답은 자동으로 버립니다. 판단은 읽는 분의 몫이고, 투자 권유가 아닙니다.</p>
<h2>싣지 않는 것</h2>
<p>기사 제목과 본문은 언론사 저작물이라 싣지 않습니다. 언론사 이름과 원문 주소만 남깁니다.</p>
<h2 id="src">출처</h2>
<ul class="plain">
<li><span>보도량·분야·논조·사건 종류</span><a href="https://www.gdeltproject.org/">The GDELT Project</a></li>
<li><span>세계에서 있었던 일</span><a href="https://en.wikipedia.org/wiki/Portal:Current_events">위키백과 Portal:Current events(CC BY-SA 4.0)</a></li>
<li><span>경제 일정</span><span class="v">미국 연준·경제분석국·인구조사국·노동통계국, 유럽중앙은행, 영국 중앙은행, 일본은행, 한국은행, 산업통상자원부, NYSE, 미 에너지정보청(EIA) 공개 일정</span></li>
<li><span>지표 이전·결과 수치</span><a href="https://www.bls.gov/developers/">미 노동통계국(BLS) 공개 API</a></li>
<li><span>미 국채 금리·수익률 곡선·실질금리</span><a href="https://home.treasury.gov/resource-center/data-chart-center/interest-rates">미 재무부 Daily Treasury Par Yield Curve·Real Yield Curve(기대 인플레는 명목 − 실질로 계산)</a></li>
<li><span>미 기준금리 목표 범위·실효 연방기금금리</span><a href="https://www.newyorkfed.org/markets/reference-rates/effr">뉴욕 연준 Reference Rates. The Effective Federal Funds Rate is subject to the Terms of Use posted at newyorkfed.org.</a></li>
<li><span>ECB 예금금리</span><a href="https://data.ecb.europa.eu/data/datasets/FM">출처: ECB 통계(ECB Data Portal, 값 그대로)</a></li>
<li><span>영국 기준금리(Bank Rate)</span><a href="https://www.bankofengland.co.uk/boeapps/database/">영란은행 데이터베이스(IUDBEDR). Contains public sector information licensed under the Open Government Licence v3.0.</a></li>
<li><span>유로 기준 환율(달러·엔·원)</span><a href="https://www.ecb.europa.eu/stats/policy_and_exchange_rates/euro_reference_exchange_rates/html/index.en.html">출처: ECB 통계(ECB 값 그대로, 교차 계산 없음)</a></li>
<li><span>원/달러·한국 기준금리·소비자물가</span><a href="https://ecos.bok.or.kr/">한국은행 ECOS(공공데이터). 소비자물가는 통계청 작성, 전년 대비는 지수로 계산</a></li>
<li><span>지도</span><span class="v">Natural Earth(퍼블릭 도메인), world-atlas</span></li>
<li><span>국기 그림</span><a href="https://github.com/lipis/flag-icons">flag-icons(MIT)</a></li>
</ul>
<h2>주의</h2>
<p>보도량 통계이며 투자 권유가 아닙니다. 기사 수가 많다는 것은 많이 다뤄진다는 뜻일 뿐, 좋고 나쁨을 뜻하지 않습니다.</p>
</section>`];
  const title = "방법과 출처 | 월드펄스", desc = "월드펄스가 기사를 세는 방법, 보도 지수 계산, AI 요약 방식과 자료 출처";
  const origin = originOf(req, env);
  return shell(req, env, title, desc, body, "/about/", { ld: [breadcrumb(origin, trail), pageNode(origin, "/about/", "AboutPage", title, desc)] });
}

// ── 이어지는 이슈(위키백과 사건을 문서별로, collect/stories.py) ──
const STORY_MIN = 3; // 사건 줄이 이보다 적은 이슈는 검색 제외(얇은 페이지)
const storyName = (k, v) => (v.k || k).replace(/(\d{4})[–-]present\b/, "$1년~현재");
function topCountries(items, n) {
  const c = {};
  for (const x of items || []) for (const iso of x.c || []) c[iso] = (c[iso] || 0) + 1;
  return Object.keys(c).sort((a, b) => c[b] - c[a]).slice(0, n);
}
const wikiUrl = (k) => `https://en.wikipedia.org/wiki/${encodeURIComponent(k.replace(/ /g, "_"))}`;

async function storyIndex(req, env) {
  const [p, st] = await Promise.all([data("pulse.json"), data("stories.json")]);
  const origin = originOf(req, env);
  const today = p ? p.asof.slice(0, 10) : new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const trail = [["월드펄스", "/"], ["이어지는 이슈", null]];
  const title = "이어지는 세계 이슈 — 사건 흐름을 날짜별로 | 월드펄스";
  const desc = "위키백과 편집자들이 날마다 정리하는 세계 주요 사건을 같은 이슈끼리 묶어, 전쟁·선거·재난이 어떻게 이어지는지 날짜별로 보여 줍니다.";
  const rows = activeStories(st, today).slice(0, 80).map(({ k, v, n, dn }) => `<li><a href="${esc(storyPath(k))}"><span class="si-n">${esc(storyName(k, v))}</span><span class="si-m">${md(v.f)}부터 · 최근 2주 ${dn}일 ${n}건</span><span class="si-t">${esc(((v.i || [])[0] || {}).t || "")}</span></a><span class="si-f">${topCountries(v.i, 3).map((iso) => flag(iso)).join("")}</span></li>`).join("");
  const body = [phead(trail, "이어지는 이슈", { lead: `위키백과 편집자들이 날마다 정리하는 주요 사건을 같은 이슈끼리 묶었습니다. 최근 2주 안에 새 소식이 있는 이슈를, 소식이 있었던 날이 많은 순서로 보여 줍니다.` }), `<section class="card"><ol class="sindex">${rows || `<li class="state">아직 모인 이슈가 없습니다.</li>`}</ol><p class="note">같은 위키백과 문서가 붙은 사건 줄을 한 이슈로 묶었습니다. 문장은 위키백과 'Portal:Current events'(CC BY-SA 4.0)를 Claude(AI)로 한국어로 옮긴 것입니다.</p></section>`];
  return shell(req, env, title, desc, body, "/s/", { ld: [breadcrumb(origin, trail), pageNode(origin, "/s/", "CollectionPage", title, desc, p && p.asof)] });
}

async function storyPage(req, env, seg, url) {
  const [p, st] = await Promise.all([data("pulse.json"), data("stories.json")]);
  const k = storyKey(seg), v = k && st && st.s ? st.s[k] : null;
  if (!st) return noData(req, env, "/s/");
  if (!v) return shell(req, env, "찾는 이슈가 없습니다 | 월드펄스", "이 이슈 기록이 없습니다.", [phead(null, "찾는 이슈가 없습니다", { lead: `<a href="/s/">이어지는 이슈</a>에서 골라 주세요. 180일 넘게 새 소식이 없는 이슈는 지워집니다.` }), ""], "/s/", { status: 404, robots: "noindex" });
  const path = storyPath(k);
  if (url.pathname !== path) return Response.redirect(new URL(path, url).href, 301);
  const origin = originOf(req, env), name = storyName(k, v), items = v.i || [];
  const dates = [...new Set(items.map((x) => x.d))];
  const nm = (iso) => (p ? koName(p, iso) : esc(iso));
  const trail = [["월드펄스", "/"], ["이어지는 이슈", "/s/"], [name, null]];
  const title = `${name} — 날짜별 흐름 | 월드펄스`;
  const desc = clip(`${name}: ${(items[0] || {}).t || ""} ${md(v.f)}부터 ${dates.length}일 동안의 사건을 날짜별로 정리했습니다.`, 155);
  const groups = dates.map((d) => `<li><h2 class="st-d">${md(d)} <small>${dow(d)}</small></h2><ul>${items.filter((x) => x.d === d).map((x) => `<li>${esc(x.t)}${srcLinks(x.s)}</li>`).join("")}</ul></li>`).join("");
  const cs = topCountries(items, 8);
  const body = [phead(trail, `${esc(name)}`, { tools: `${shareBtn(`${name} — 월드펄스`)}`, lead: `${mdRange(v.f, v.l)} · 소식이 있었던 날 ${dates.length}일, 사건 ${items.length}건 · 위키백과 문서 <a href="${esc(safeUrl(v.wu || wikiUrl(k)))}" rel="noopener" target="_blank">${esc(k)}</a>` }), `<section class="card storyp">
  ${cs.length ? `<p class="st-c">${cs.map((iso) => `<a href="/c/${iso.toLowerCase()}/">${flag(iso)}${nm(iso)}</a>`).join("")}</p>` : ""}
  ${v.bg ? `<h2 class="subh gap">배경</h2><p class="st-bg">${esc(v.bg)}</p>` : ""}
  <h2 class="subh gap">날짜별 흐름 <span class="hint">최신부터</span></h2>
  <ol class="stl">${groups}</ol>
  <p class="note">같은 위키백과 문서가 붙은 사건 줄을 한 이슈로 묶었습니다. 문장과 배경은 위키백과 'Portal:Current events'와 문서 첫 문단(CC BY-SA 4.0)을 Claude(AI)로 한국어로 옮긴 것이라 어색할 수 있습니다. 날짜는 위키백과 기준(UTC)이고, 180일 넘은 줄은 지웁니다.</p>
</section>`];
  return shell(req, env, title, desc, body, path, { robots: items.length < STORY_MIN ? "noindex,follow" : "", ld: [breadcrumb(origin, trail), pageNode(origin, path, "WebPage", title, desc, v.l)] });
}

// ── 주간 리포트(collect/report.py, 월요일마다 지난주) ──
// 화면용 weeks.json(지난 주들의 나라별 문단을 뺀 것)을 먼저, 없으면 원본 weekly.json
const weeklyData = async () => (await data("weeks.json")) || data("weekly.json");
// 자료 기준 해와 다른 해의 주에는 연도를 붙인다
const weekRange = (w, p) => (p && w.start.slice(0, 4) !== p.asof.slice(0, 4) ? `${w.start.slice(0, 4)}년 ` : "") + mdRange(w.start, w.end);
const weeksOf = (wj) => Object.values((wj && wj.weeks) || {}).sort((a, b) => (a.start < b.start ? -1 : 1));
const lastMonday = (asof) => { const t = new Date(`${asof.slice(0, 10)}T12:00:00Z`); t.setUTCDate(t.getUTCDate() - ((t.getUTCDay() + 6) % 7) - 7); return t.toISOString().slice(0, 10); };
// 나라 페이지 '최근 7일 흐름' 위: 가장 최근 주간 리포트의 그 나라 문단(2주 넘게 지난 것은 보이지 않음)
function weekSum(p, wj, iso) {
  const w = weeksOf(wj).pop();
  if (!w || !(w.cw || {})[iso]) return "";
  if (p && Date.parse(`${w.end}T23:59:59+09:00`) < Date.parse(p.asof) - 14 * 864e5) return "";
  const label = p && w.start === lastMonday(p.asof) ? "지난주 흐름" : "한 주 흐름";
  return `<p class="wk-sum"><b>${label}</b> <span class="hint">${mdRange(w.start, w.end)} · AI 정리</span><br>${esc(w.cw[iso])} <a href="/w/${w.start}/">주간 리포트</a></p>`;
}

// 달별 묶음(최근 달 먼저, [달, 그 달의 주들(최근 주 먼저)]). 그 주 목요일이 든 달로 센다(달을 걸친 주는 더 많은 날이 든 달로 간다)
const weekMonth = (w) => { const t = new Date(`${w.start}T12:00:00Z`); t.setUTCDate(t.getUTCDate() + 3); return t.toISOString().slice(0, 7); };
function weekMonths(wj) {
  const months = [];
  for (const w of weeksOf(wj).reverse()) { const m = weekMonth(w); if (!months.length || months[months.length - 1][0] !== m) months.push([m, []]); months[months.length - 1][1].push(w); }
  return months;
}
const weekMonthPath = (months, m) => (months[0] && months[0][0] === m ? "/w/" : `/w/${m}/`); // 최근 달은 /w/ 한 주소로

// 주간 리포트 목록: 한 달이 한 페이지. month가 없으면 최근 달
async function weekIndex(req, env, month) {
  const [p, wj, dj, br] = await Promise.all([data("pulse.json"), weeklyData(), data("days.json"), data("brief.json")]);
  const months = weekMonths(wj), i = month ? months.findIndex(([m]) => m === month) : 0;
  if (month && !wj) return noData(req, env, "/w/");
  if (i < 0) return shell(req, env, "주간 리포트가 없는 달 | 월드펄스", "이 달의 주간 리포트가 없습니다.", [phead(null, "이 달의 리포트가 없습니다", { lead: `<a href="/w/">주간 리포트</a>에서 골라 주세요.` }), ""], "/w/", { status: 404, robots: "noindex" });
  const [m, ws] = months[i] || ["", []], path = i ? `/w/${m}/` : "/w/", origin = originOf(req, env);
  const mo = (x) => `${Number(x.slice(5))}월`, ym = (x) => `${x.slice(0, 4)}년 ${mo(x)}`;
  const trail = i ? [["월드펄스", "/"], ["주간 리포트", "/w/"], [ym(m), null]] : [["월드펄스", "/"], ["주간 리포트", null]];
  const title = i ? `${ym(m)} 주간 리포트 — 세계 이슈 정리 | 월드펄스` : "주간 리포트 — 지난주 세계 이슈 정리 | 월드펄스";
  const desc = `${i ? `${ym(m)} 주간 리포트 ${ws.length}편. ` : ""}매주 월요일, 지난 한 주(월~일) 전 세계 언론이 많이 다룬 일과 이어진 이슈, 많이 다룬 나라를 AI가 정리합니다.`;
  const first = firstReportDay(Object.keys(p ? allDays(dj, br, p) : (dj && dj.days) || {}));
  const row = (w) => `<li><a href="/w/${w.start}/"><span class="wi-d">${mdRange(w.start, w.end)}</span><span class="wi-t">${esc(w.title)}</span><span class="wi-l">${esc(clip(w.lead, 90).replace(/\.+…$/, "…"))}</span></a></li>`;
  const pick = months.length > 1 ? `<nav class="wjump" aria-label="달 고르기">${[...new Set(months.map(([x]) => x.slice(0, 4)))].map((y) => `<p class="wy">${months.map(([x], k) => [x, k]).filter(([x]) => x.startsWith(y)).map(([x, k], j) => `<a href="${weekMonthPath(months, x)}"${k === i ? ' aria-current="page"' : ""}>${j ? mo(x) : ym(x)}</a>`).join("")}</p>`).join("")}</nav>` : "";
  const prev = months[i + 1], next = months[i - 1];
  const turn = prev || next ? `<nav class="dnav" aria-label="다른 달">${prev ? `<a rel="prev" href="${weekMonthPath(months, prev[0])}">← ${ym(prev[0])}</a>` : "<span></span>"}${next ? `<a rel="next" href="${weekMonthPath(months, next[0])}">${ym(next[0])} →</a>` : "<span></span>"}</nav>` : "";
  const list = ws.length ? `<h2 class="subh wmon">${ym(m)} <span class="hint">${ws.length}주</span></h2><ol class="windex">${ws.map(row).join("")}</ol>`
    : `<ol class="windex"><li class="state">매주 월요일 아침에 지난주(월~일) 리포트가 올라옵니다.${first ? ` 첫 리포트는 ${md(first)}(월)에 나옵니다.` : ""}</li></ol>`;
  const body = [phead(trail, "주간 리포트", { lead: `매주 월요일 아침, 지난 한 주(월~일)를 한 편으로 정리합니다. 그 주의 큰 이슈 다섯 가지, 많이 다룬 나라와 지난주 대비, 평소보다 크게 늘었던 곳, 이어진 이슈가 들어갑니다.` }), `<section class="card">${pick}${list}${turn}</section>`];
  return shell(req, env, title, desc, body, path, { ld: [breadcrumb(origin, trail), pageNode(origin, path, "CollectionPage", title, desc, ws[0] && ws[0].at)] });
}

async function weekPage(req, env, start) {
  const [p, wj, dj, br, st] = await Promise.all([data("pulse.json"), weeklyData(), data("days.json"), data("brief.json"), data("stories.json")]);
  const ws = weeksOf(wj), w = ws.find((x) => x.start === start);
  if (!wj) return noData(req, env, "/w/");
  if (!w) return shell(req, env, "주간 리포트가 없는 주 | 월드펄스", "이 주의 리포트가 없습니다.", [phead(null, "이 주의 리포트가 없습니다", { lead: `<a href="/w/">주간 리포트</a>에서 골라 주세요.` }), ""], "/w/", { status: 404, robots: "noindex" });
  const i = ws.indexOf(w), prev = ws[i - 1], next = ws[i + 1];
  const origin = originOf(req, env), range = weekRange(w, p), path = `/w/${w.start}/`;
  const trail = [["월드펄스", "/"], ["주간 리포트", "/w/"], [range, null]];
  const title = `${range} 세계 이슈 주간 리포트 — ${w.title} | 월드펄스`;
  const desc = clip(`${range} 한 주 세계 이슈: ${w.lead}`, 155);
  const nm = (iso) => (p ? koName(p, iso) : esc(iso));
  const cl = (iso) => `<a href="/c/${iso.toLowerCase()}/">${flag(iso)}${nm(iso)}</a>`;
  const vs = (r) => (r == null ? "" : Math.abs(r - 1) < 0.005 ? ' <b>비슷</b>' : ` <b class="${r > 1 ? "up" : "down"}">${r > 1 ? "▲" : "▼"} ${Math.abs(Math.round((r - 1) * 100))}%</b>`);
  const s = w.stats || {};
  const issues = (w.issues || []).map((x) => `<li><h3>${esc(x.h)}</h3><p>${esc(x.t)}</p>${x.k || (x.c || []).length ? `<p class="wr-m">${x.k ? `<span class="tag">${esc(x.k)}</span>` : ""}${(x.c || []).map(cl).join("")}</p>` : ""}</li>`).join("");
  const top = (s.top || []).map(([iso, n, r], k) => `<li><span><i class="no">${k + 1}</i>${cl(iso)}</span><span class="v">${fmt(n)}건${vs(r)}</span></li>`).join("");
  const surge = (s.surge || []).map(([iso, dn, r]) => `<li><span>${cl(iso)}</span><span class="v">${dn}일 · 최대 <b class="up">${Number(r).toFixed(1)}배</b></span></li>`).join("") || `<li><span class="v">평소의 1.6배를 넘은 곳이 없었습니다.</span></li>`;
  const sts = (s.stories || []).map(([k, name, n]) => { const v = st && st.s && st.s[k]; return `<li>${v ? `<a href="${esc(storyPath(k))}">${esc(v.k || name)}</a>` : esc(name)} <span class="hint">이 주 ${n}건</span></li>`; }).join("");
  const days = p ? allDays(dj, br, p) : (dj && dj.days) || {};
  const dl = (s.dates || []).filter((d) => days[d]).map((d) => `<a href="/d/${d}/">${md(d)} <small>${dow(d)}</small></a>`).join("");
  const body = [phead(trail, `${esc(w.title)}`, { tools: `${shareBtn(`${range} 주간 리포트 — 월드펄스`)}`, lead: `${esc(w.lead)}` }), `<article class="card weekp">
  <h2 class="subh gap">이번 주 큰 이슈</h2><ol class="wr-i">${issues}</ol>
  <div class="cols2 gap">
    <div><h2 class="subh">많이 다룬 나라 <span class="hint">주간 기사 수 · 지난주 대비</span></h2><ol class="plain">${top}</ol></div>
    <div><h2 class="subh">평소보다 크게 늘었던 곳 <span class="hint">늘어난 날 · 최대 배수</span></h2><ol class="plain">${surge}</ol></div>
  </div>
  ${sts ? `<h2 class="subh gap">이 주 이어진 이슈</h2><ul class="plain wr-s">${sts}</ul>` : ""}
  ${dl ? `<h2 class="subh gap">날짜별 브리핑</h2><p class="wr-d">${dl}</p>` : ""}
  <nav class="dnav" aria-label="다른 주">${prev ? `<a rel="prev" href="/w/${prev.start}/">← ${weekRange(prev, p)}</a>` : "<span></span>"}<a href="${weekMonthPath(weekMonths(wj), weekMonth(w))}">${Number(weekMonth(w).slice(5))}월 목록</a>${next ? `<a rel="next" href="/w/${next.start}/">${weekRange(next, p)} →</a>` : "<span></span>"}</nav>
  <p class="note">제목·흐름·큰 이슈는 Claude(AI)가 이 주의 날짜별 AI 브리핑과 보도 통계, 위키백과 사건을 읽고 새로 쓴 글이라 틀릴 수 있습니다. 기사 수는 GDELT 전 세계 기사(한국 날짜 월~일)이고, 지난주 대비는 하루 평균끼리 비교했습니다. 투자 권유가 아닙니다.${w.days < 7 ? ` 이 주는 기록이 있는 ${w.days}일만 반영했습니다.` : ""}${w.bf ? ` 이 주는 날마다 기록하기 전이라 ${md(w.bf)}에 GDELT 원자료와 위키백과를 다시 받아 같은 방법으로 정리했습니다(날짜별 브리핑은 남기지 않았습니다).` : ""} <a href="/about/">세는 방법과 출처</a></p>
</article>`];
  return shell(req, env, title, desc, body, path, { ld: [breadcrumb(origin, trail), { ...pageNode(origin, path, "WebPage", title, desc, w.at), datePublished: w.at || w.end }] });
}

async function sitemap(req, env) {
  const [p, br, dj, st, wj] = await Promise.all([data("pulse.json"), data("brief.json"), data("days.json"), data("stories.json"), weeklyData()]);
  if (!(p && dj && st && wj)) return new Response("unavailable", { status: 503 }); // 반쪽 목록을 주면 검색에서 빠진다
  const today = p.asof.slice(0, 10);
  const weeks = Object.values((wj && wj.weeks) || {}).sort((a, b) => (a.start < b.start ? 1 : -1)).map((w) => [`/w/${w.start}/`, w.at ? w.at.slice(0, 10) : w.end]);
  const wmonths = weekMonths(wj).slice(1).map(([m, ws]) => [`/w/${m}/`, ws[0].at ? ws[0].at.slice(0, 10) : ws[0].end]);
  const sts = Object.entries((st && st.s) || {}).filter(([, v]) => (v.i || []).length >= STORY_MIN).map(([k, v]) => [storyPath(k), v.l]);
  const days = p ? Object.keys(allDays(dj, br, p)).sort().reverse().map((d) => [`/d/${d}/`, d]) : [];
  const cats = p ? catOrder(p).map((k) => [`/t/${k}/`, today]) : [];
  return new Response(sitemapXml(originOf(req, env), p, br, ["/", "/invest/", "/c/", ["/t/", today], ...cats, ["/d/", today], ...days, ["/w/", weeks.length ? weeks[0][1] : today], ...wmonths, ...weeks, ["/s/", today], ...sts, "/about/", "/privacy/", "/terms/"]), { headers: { "content-type": "application/xml" } });
}

// 슬래시 없는 주소·옛 주소는 정규 주소로 보낸다(같은 화면이 두 주소로 잡히지 않게)
const CANON = { "/invest": "/invest/", "/about": "/about/", "/index.html": "/", "/c": "/c/", "/privacy": "/privacy/", "/terms": "/terms/", "/d": "/d/", "/t": "/t/", "/w": "/w/", "/s": "/s/" };
function canonRedirect(url) {
  let to = CANON[url.pathname];
  const m = url.pathname.match(/^\/c\/([A-Za-z]{2})\/?$/);
  if (!to && m && url.pathname !== `/c/${m[1].toLowerCase()}/`) to = `/c/${m[1].toLowerCase()}/`;
  const dt = url.pathname.match(/^\/(d\/\d{4}-\d{2}-\d{2}|t\/[a-z]+|w\/\d{4}-\d{2}(?:-\d{2})?|s\/[^/]+)$/);
  if (!to && dt) to = `/${dt[1]}/`;
  return to ? Response.redirect(new URL(to + url.search, url).href, 301) : null;
}

// 경제 일정 캘린더 구독(.ics, RFC 5545): 중요도 2 이상 + 휴장, 30일 전부터 calendar.json에 있는 날까지.
// 시각은 한국 시간 → UTC. 시각이 없는 일정은 하루 종일. 정의(about)·이전·결과 수치와 출처 주소를 설명에 넣는다.
const CAL_CTRY = { US: "미국", KR: "한국", EU: "유로존", GB: "영국", JP: "일본", CN: "중국" };
function icsText(t) { return String(t).replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n"); }
function icsFold(line) {
  const enc = new TextEncoder(), out = [];
  let cur = "", n = 0;
  for (const ch of line) {
    const b = enc.encode(ch).length;
    if (n + b > (out.length ? 74 : 75)) { out.push(cur); cur = ""; n = 0; }
    cur += ch; n += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}
const icsUtc = (ms) => new Date(ms).toISOString().replace(/[-:]/g, "").slice(0, 15) + "Z";
// 구독 주소 거르기 값: ?c=US,KR(나라), ?hi=1(★ 일정만). 모르는 나라 코드는 버린다.
export function icsOpts(q) {
  const c = String(q.get("c") || "").toUpperCase().split(",").filter((k) => CAL_CTRY[k]);
  return { c, hi: q.get("hi") === "1" };
}

// 금리 결정 일정에 붙일 지금 금리(markets.json, 화면 nowRate와 같은 규칙)
function icsRate(x, m) {
  if (!m) return "";
  if (/FOMC 금리 결정/.test(x.title) && m.fed) return `지금 목표 범위 ${m.fed.lo.toFixed(2)}~${m.fed.hi.toFixed(2)}%`;
  if (/유럽중앙은행 금리 결정/.test(x.title) && m.ecb) return `지금 예금금리 ${m.ecb.v.toFixed(2)}%`;
  if (/영국 중앙은행 금리 결정/.test(x.title) && m.boe) return `지금 기준금리 ${m.boe.v.toFixed(2)}%`;
  if (/한국은행.*기준금리/.test(x.title) && m.kr && m.kr.rate) return `지금 기준금리 ${m.kr.rate.v.toFixed(2)}%`;
  return "";
}

// 지난 금리 결정 결과(화면 rateDone과 같은 규칙): 마지막 변경일이 결정 뒤 창(연준 2일·ECB 8일·영국 1일) 안이면 인상·인하, 자료가 창 뒤까지 있으면 동결
function icsDone(x, m) {
  if (!m) return "";
  const gap = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
  let r = null, win = 0, lab = "";
  if (/FOMC 금리 결정/.test(x.title) && m.fed) { r = m.fed; win = 2; lab = `목표 범위 ${r.lo.toFixed(2)}~${r.hi.toFixed(2)}%`; }
  else if (/유럽중앙은행 금리 결정/.test(x.title) && m.ecb) { r = m.ecb; win = 8; lab = `예금금리 ${r.v.toFixed(2)}%`; }
  else if (/영국 중앙은행 금리 결정/.test(x.title) && m.boe) { r = m.boe; win = 1; lab = `기준금리 ${r.v.toFixed(2)}%`; }
  if (!r || !r.d) return "";
  if (r.cd && gap(r.cd, x.date) >= 0 && gap(r.cd, x.date) <= win) return `결과 ${r.chg > 0 ? "인상" : "인하"} ${Math.abs(r.chg).toFixed(2)}%p → ${lab}`;
  if (gap(r.d, x.date) > win) return `결과 동결 ${lab}`;
  return "";
}

export function calIcs(cal, now, origin, opt = {}, mkt = null) {
  const from = new Date(now + 9 * 3600e3 - 30 * 864e5).toISOString().slice(0, 10);
  const cs = opt.c || [], tag = [cs.map((k) => CAL_CTRY[k] || k).join("·"), opt.hi ? "★만" : ""].filter(Boolean).join(", ");
  const L = ["BEGIN:VCALENDAR", "VERSION:2.0", "PRODID:-//World Pulse//Invest Calendar//KO", "CALSCALE:GREGORIAN", "METHOD:PUBLISH",
    `X-WR-CALNAME:월드펄스 경제 일정${tag ? ` (${tag})` : ""}`, "X-WR-TIMEZONE:Asia/Seoul", "REFRESH-INTERVAL;VALUE=DURATION:PT6H", "X-PUBLISHED-TTL:PT6H"];
  for (const x of (cal && cal.items) || []) {
    if (!x.date || x.date < from || (x.cat !== "market" && !(x.imp >= 2))) continue;
    if (cs.length && !cs.includes(x.country)) continue;
    if (opt.hi && x.cat !== "market" && !(x.imp >= 3)) continue; // 휴장은 ★만에도 남긴다
    L.push("BEGIN:VEVENT", `UID:${x.id}@world-pulse`, `DTSTAMP:${icsUtc(now)}`);
    if (/^\d{2}:\d{2}$/.test(x.time || "")) {
      const t = Date.parse(`${x.date}T${x.time}:00+09:00`);
      L.push(`DTSTART:${icsUtc(t)}`, `DTEND:${icsUtc(t + 30 * 60e3)}`);
    } else {
      const d = x.date.replace(/-/g, ""), d2 = new Date(Date.parse(`${x.date}T00:00:00Z`) + 864e5).toISOString().slice(0, 10).replace(/-/g, "");
      L.push(`DTSTART;VALUE=DATE:${d}`, `DTEND;VALUE=DATE:${d2}`, "TRANSP:TRANSPARENT");
    }
    L.push(`SUMMARY:${icsText(`${x.imp >= 3 ? "★ " : ""}${x.title}${x.period ? ` ${x.period}` : ""} (${CAL_CTRY[x.country] || x.country})`)}`);
    const desc = [x.date >= new Date(now + 9 * 3600e3).toISOString().slice(0, 10) ? icsRate(x, mkt) : icsDone(x, mkt), x.about, x.actual ? `결과 ${x.actual}` : "", x.prev ? `이전 ${x.prev}` : "", `월드펄스 투자자판 ${origin}/invest/`].filter(Boolean).join("\n");
    L.push(`DESCRIPTION:${icsText(desc)}`);
    if (/^https?:\/\//.test(x.src || "")) L.push(`URL:${x.src}`);
    L.push("END:VEVENT");
  }
  L.push("END:VCALENDAR");
  return L.map(icsFold).join("\r\n") + "\r\n";
}

export default {
  async fetch(req, env) {
    if (env.DATA_BASE) BASE = env.DATA_BASE;
    const url = new URL(req.url);
    const path = url.pathname;
    if (path.startsWith("/data/")) {
      const name = path.slice(6);
      if (!FILES.has(name)) return new Response("not found", { status: 404 });
      const v = await data(name);
      if (!v) return new Response(JSON.stringify({ error: "unavailable" }), { status: 503, headers: { "content-type": "application/json" } });
      return new Response(JSON.stringify(v), { headers: { "content-type": "application/json; charset=utf-8", "cache-control": "public, max-age=60" } });
    }
    const rd = canonRedirect(url);
    if (rd) return rd;
    if (path === "/") return homePage(req, env, "general");
    if (path === "/invest/") return homePage(req, env, "invest");
    if (path === "/c/") return hubPage(req, env);
    const m = path.match(/^\/c\/([a-z]{2})\/$/);
    if (m) return countryPage(req, env, m[1].toUpperCase());
    if (path === "/about/") return aboutPage(req, env);
    if (path === "/d/") return dayIndex(req, env);
    const dm = path.match(/^\/d\/(\d{4}-\d{2}-\d{2})\/$/);
    if (dm && DAY_RE.test(dm[1])) return dayPage(req, env, dm[1]);
    if (path === "/t/") return catIndex(req, env);
    const tm = path.match(/^\/t\/([a-z]+)\/$/);
    if (tm) return catPage(req, env, tm[1]);
    if (path === "/w/") return weekIndex(req, env);
    const wm = path.match(/^\/w\/(\d{4}-\d{2}-\d{2})\/$/);
    if (wm) return weekPage(req, env, wm[1]);
    const wmo = path.match(/^\/w\/(\d{4}-\d{2})\/$/);
    if (wmo) return weekIndex(req, env, wmo[1]);
    if (path === "/s/") return storyIndex(req, env);
    const sm = path.match(/^\/s\/([^/]+)\/$/);
    if (sm) return storyPage(req, env, sm[1], url);
    if (path === "/invest/calendar.ics") {
      const [cal, mkt] = await Promise.all([data("calendar.json"), data("markets.json").catch(() => null)]);
      if (!cal) return new Response("unavailable", { status: 503 });
      return new Response(calIcs(cal, Date.now(), originOf(req, env), icsOpts(url.searchParams), mkt), { headers: { "content-type": "text/calendar; charset=utf-8", "cache-control": "public, max-age=1800", "content-disposition": "inline; filename=worldpulse-calendar.ics" } });
    }
    if (path === "/feed.xml") {
      const [p, br, dj] = await Promise.all([data("pulse.json"), data("brief.json"), data("days.json")]);
      if (!p) return new Response("unavailable", { status: 503 });
      return new Response(feedXml(originOf(req, env), allDays(dj, br, p)), { headers: { "content-type": "application/rss+xml; charset=utf-8", "cache-control": "public, max-age=600" } });
    }
    if (path === "/privacy/") return shell(req, env, "개인정보처리방침 | 월드펄스", "월드펄스가 접속 정보를 어디에 어떻게 전달하고 브라우저에 무엇을 저장하는지", [legalHead("개인정보처리방침"), privacyBody(env.CONTACT_EMAIL, { analytics: !!beaconTag(env) })], "/privacy/");
    if (path === "/terms/") return shell(req, env, "이용약관 | 월드펄스", "월드펄스 이용 조건, 정보의 성격, 저작권과 출처", [legalHead("이용약관"), termsBody(env.CONTACT_EMAIL)], "/terms/");
    if (path === "/sitemap.xml") return sitemap(req, env);
    if (path === "/robots.txt") return new Response(robotsTxt(originOf(req, env)), { headers: { "content-type": "text/plain" } });
    if (path === "/health") {
      const [p, br] = await Promise.all([data("pulse.json"), data("brief.json")]);
      const h = health(p, br, Date.now());
      return new Response(JSON.stringify(h.body), { status: h.status, headers: { "content-type": "application/json; charset=utf-8", "cache-control": "no-store" } });
    }
    return env.ASSETS.fetch(req);
  },
};
