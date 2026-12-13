// 월드펄스 첫 화면(A2안 한 화면 대시보드, 2026-11-19). 자료: /data/pulse.json(나라별 지수·사건 묶음), /data/brief.json(AI 세계 브리핑·나라별 요약),
// /data/news.json(위키백과 주요 사건, CC BY-SA 4.0), /data/calendar.json(투자자판 경제 일정).
// 숫자 출처: GDELT 15분 파일(GKG·사건)을 월드펄스 수집기(pulse/collect)가 센 값. 시세·기사 제목은 쓰지 않는다.
(() => {
  "use strict";
  const ED = location.pathname.startsWith("/invest") ? "invest" : "general";
  document.body.dataset.ed = ED;
  const CFG = {
    general: { key: "g", n: "n", r: "r", b: "b", s: "s", h: "h", rank: "general", cats: "general_cats", all: "전체", metric: "보도 지수",
      h1: "세계가 많이 다룬 이슈", mapT: "세계 보도 지수", rankT: "지금 많이 다루는 나라", topT: "가장 많이 다룬 나라",
      lead: "최근 24시간 기사 수와 평소 대비 변화로 매긴 0~100 점수입니다.", art: "기사" },
    invest: { key: "gi", n: "i", r: "ir", b: "ib", s: "si", h: "hi", rank: "invest", cats: "invest_cats", all: "시장 전체", metric: "시장 보도 지수",
      h1: "투자자가 볼 세계 이슈", mapT: "시장 보도 지수", rankT: "시장 보도가 몰린 나라", topT: "시장 기사가 가장 많은 나라",
      lead: "경제·시장·에너지·무역 기사만 세어 매긴 0~100 점수입니다. 투자 권유가 아닙니다.", art: "시장 기사" },
  }[ED];
  const STEPS = 7;
  const SHOW = 10;
  const $ = (s, r = document) => r.querySelector(s);
  const params = new URLSearchParams(location.search);
  let P = null, N = null, B = null, paths = null, expanded = false, newsDay = null, newsAll = false;
  let sel = (params.get("c") || "").toUpperCase() || null;
  let cat = params.get("cat") || "all";

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const fmt = (n) => (n == null ? "없음" : Number(n).toLocaleString("ko-KR"));
  const sign = (x) => (x > 0 ? "+" : "") + x.toFixed(1);
  const clock = (iso) => (iso ? `${+iso.slice(5, 7)}월 ${+iso.slice(8, 10)}일 ${iso.slice(11, 16)}` : "알 수 없음");
  const DOW = "일월화수목금토";
  const dow = (d) => DOW[new Date(`${d}T12:00:00+09:00`).getUTCDay()];
  const name = (iso) => (P.meta[iso] || {}).ko || iso;
  const safeUrl = (u) => (/^https?:\/\//.test(u) ? u : "#");
  const flag = (iso) => `<img class="flag" src="/flags/${iso.toLowerCase()}.svg" alt="" width="24" height="18" loading="lazy">`;
  // 화면에 보이는 소수 한 자리 값으로 판단한다(1.06은 "1.1배"로 보이므로 오른 쪽으로 친다)
  const upDown = (r) => (r == null ? "" : Math.round(r * 10) >= 11 ? "up" : Math.round(r * 10) <= 9 ? "down" : "");
  const cname = (iso) => `<span class="nm">${flag(iso)}<a href="/c/${iso.toLowerCase()}/">${esc(name(iso))}</a></span>`;
  const evName = (g) => (P.evk || {})[g] || g;
  // 평소 기사가 적던 사건은 배수가 수십 배로 튄다: 10배 넘으면 배수 대신 평소 건수를 보여 준다
  const evRatio = (r, b) => (r == null ? "" : b != null && b < 1 ? "평소엔 거의 없음" : r >= 10 && b != null ? `평소 ${fmt(Math.round(b))}건` : `평소의 ${r.toFixed(1)}배`);
  // '왜 늘었나' 한 줄: 기사 10건 넘고 평소의 1.5배를 넘은 사건 묶음 중 기사 수 × 배수(5배까지)가 가장 큰 것
  function why(iso) {
    let best = null;
    const sc = (e) => e[1] * Math.min(5, e[2]);
    for (const e of (P.countries[iso] || {}).e || []) if (e[1] >= 10 && e[2] != null && e[2] >= 1.5 && (!best || sc(e) > sc(best))) best = e;
    return best ? `${evName(best[0])} 늘어남` : "";
  }
  // 나라가 안 붙은 브리핑 줄(세계 경제 등)에 국기 대신 넣는 지구 표시
  const GLOBE = `<svg class="globe" viewBox="0 0 20 15" aria-hidden="true"><circle cx="10" cy="7.5" r="6.5"/><ellipse cx="10" cy="7.5" rx="2.8" ry="6.5"/><line x1="3.5" y1="7.5" x2="16.5" y2="7.5"/></svg>`;
  const dd = (d) => `${+d.slice(5, 7)}.${d.slice(8, 10)}`;

  async function getJSON(u) {
    const r = await fetch(u, { cache: "no-cache" });
    if (!r.ok) throw new Error(`${u} ${r.status}`);
    return r.json();
  }

  // 선 그래프(경로). area면 0부터, 아니면 최솟값~최댓값으로 모양만 보여 준다.
  function line(vals, w, h, { area = false, pad = 3, cls = "spk" } = {}) {
    const n = vals.length;
    if (n < 2) return "";
    const max = Math.max(1, ...vals), min = area ? 0 : Math.min(...vals);
    const ys = vals.map((v) => h - pad - ((v - min) / Math.max(1, max - min)) * (h - pad * 2));
    const d = ys.map((y, i) => `${i ? "L" : "M"}${((i / (n - 1)) * w).toFixed(1)},${y.toFixed(1)}`).join("");
    return { ys, svg: `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true">${area ? `<path class="${cls}-ar" d="${d}L${w},${h}L0,${h}Z"/>` : ""}<path class="${cls}" d="${d}"/></svg>` };
  }

  function setURL() {
    const q = new URLSearchParams();
    if (sel) q.set("c", sel);
    if (cat !== "all") q.set("cat", cat);
    history.replaceState(null, "", location.pathname + (q.toString() ? `?${q}` : ""));
  }

  // 지금 고른 분야의 값과 순서
  function value(iso) {
    const c = P.countries[iso];
    if (!c) return null;
    return cat === "all" ? c[CFG.key] : (c.c || {})[cat] || 0;
  }
  function order() {
    if (cat === "all") return P.rank[CFG.rank] || [];
    return Object.keys(P.countries).filter((i) => ((P.countries[i].c || {})[cat] || 0) >= 5)
      .sort((a, b) => P.countries[b].c[cat] - P.countries[a].c[cat]).slice(0, 80);
  }
  function surgeList() {
    if (ED === "general") return P.rank.surge || [];
    return Object.keys(P.countries).filter((i) => P.countries[i].ir != null && P.countries[i].ir >= 1.6 && P.countries[i].i >= 50)
      .sort((a, b) => P.countries[b].ir - P.countries[a].ir).slice(0, 15);
  }
  // 지도 색: 값이 있는 나라들 사이의 순위(분위)로 7단계 — 큰 나라 몇 곳에 색이 몰리지 않게
  let LV = {};
  function computeLevels() {
    LV = {};
    const min = cat === "all" ? (ED === "invest" ? 10 : 20) : 5;
    const xs = Object.keys(P.countries).filter((i) => (cat === "all" ? P.countries[i][CFG.n] : (P.countries[i].c || {})[cat] || 0) >= min)
      .sort((a, b) => value(a) - value(b));
    xs.forEach((iso, k) => { LV[iso] = Math.min(STEPS - 1, Math.floor((STEPS * k) / Math.max(1, xs.length))); });
  }

  // 분야 단추
  function renderChips() {
    const keys = ["all", ...P[CFG.cats]];
    $("#chips").innerHTML = keys.map((k) => `<button type="button" class="chip" data-cat="${k}" aria-pressed="${k === cat}">${esc(k === "all" ? CFG.all : P.cats[k])}</button>`).join("");
  }

  function renderLegend() {
    const what = cat === "all" ? CFG.metric : `${P.cats[cat]} 기사 수`;
    const base = P.baseline_days >= 7 ? "색은 나라끼리 순위입니다" : `평소 수준은 ${P.baseline_days}일치로 계산 중입니다`;
    $("#legend").innerHTML = `<span class="lg">${esc(what)}</span><span class="lg">낮음<span class="ramp" aria-hidden="true">${Array.from({ length: STEPS }, (_, i) => `<i class="m${i}"></i>`).join("")}</span>높음</span><span class="lg"><i class="ndsw" aria-hidden="true"></i>기사 적음</span><span class="base">${esc(base)}</span>`;
  }

  // 지도
  async function drawMap() {
    const box = $("#map");
    try {
      const topo = await getJSON("/vendor/countries-110m.json");
      const feats = topojson.feature(topo, topo.objects.countries).features.filter((f) => f.properties.name !== "Antarctica");
      const byId = {};
      for (const [iso, m] of Object.entries(P.meta)) if (m.id) byId[m.id] = iso;
      for (const f of feats) f.iso = byId[f.id] || (f.properties.name === "Kosovo" ? "XK" : null);
      const W = 1000, H = 500;
      const proj = d3.geoEqualEarth().fitExtent([[6, 6], [W - 6, H - 6]], { type: "FeatureCollection", features: feats });
      const path = d3.geoPath(proj);
      box.innerHTML = "";
      const svg = d3.select(box).append("svg").attr("viewBox", `0 0 ${W} ${H}`).attr("role", "img")
        .attr("aria-label", "나라별 지수 지도. 나라를 누르면 그 나라 페이지로 갑니다. 오른쪽 순위에서 같은 내용을 볼 수 있습니다.");
      const g = svg.append("g");
      CEN = {};
      for (const f of feats) if (f.iso) { const [x, y] = path.centroid(f); if (isFinite(x)) CEN[f.iso] = [+(x / 10).toFixed(2), +(y / 5).toFixed(2)]; }
      paths = g.selectAll("path").data(feats).join("path").attr("d", path).attr("class", "cty nd").attr("data-iso", (f) => f.iso)
        .on("click", (e, f) => { if (f.iso && P.countries[f.iso]) go(f.iso, e); })
        .on("mousemove", (e, f) => tip(e, f.iso, f.properties.name))
        .on("mouseleave", () => { $("#tip").hidden = true; });
      const z = d3.zoom().scaleExtent([1, 8]).translateExtent([[0, 0], [W, H]])
        .filter((e) => (e.type.startsWith("touch") ? e.touches && e.touches.length > 1 : e.type === "wheel" ? e.ctrlKey || e.metaKey : !e.button))
        .on("zoom", (e) => { g.attr("transform", e.transform); box.classList.toggle("zoomed", e.transform.k > 1.01); });
      svg.call(z).on("dblclick.zoom", null);
      paintMap();
      renderPins();
    } catch (err) {
      box.innerHTML = `<p class="state err">지도를 그리지 못했습니다. 순위는 그대로 쓸 수 있습니다.</p>`;
    }
  }
  function paintMap() {
    if (!paths) return;
    paths.attr("class", (f) => `cty ${f.iso && f.iso in LV ? `m${LV[f.iso]}` : "nd"}${f.iso && f.iso === sel ? " sel" : ""}`);
    paths.filter((f) => f.iso === sel).raise();
  }
  function tip(e, iso, en) {
    const t = $("#tip");
    const c = iso && P.countries[iso];
    const w = c && why(iso);
    t.textContent = c ? `${name(iso)}  ${cat === "all" ? CFG.metric : P.cats[cat]} ${fmt(value(iso))}${w ? `, ${w}` : ""}` : `${iso ? name(iso) : en}  기사 적음`;
    t.hidden = false;
    const x = Math.min(e.clientX + 14, innerWidth - t.offsetWidth - 8);
    t.style.transform = `translate(${x}px, ${e.clientY + 16}px)`;
  }

  // 순위
  function renderRank() {
    const ord = order();
    const ol = $("#rank");
    ol.classList.toggle("cat", cat !== "all");
    $("#h-rank").textContent = cat === "all" ? CFG.rankT : `${P.cats[cat]} 기사가 많은 나라`;
    $("#rank-hint").textContent = cat === "all" ? "지수, 평소 대비" : "기사, 그 나라 기사 중 비중";
    const more = $("#more");
    if (!ord.length) {
      ol.innerHTML = `<li class="state">${cat === "all" ? "첫 자료를 모으는 중입니다. GDELT 파일은 15분마다 나옵니다." : "이 분야 기사가 아직 적습니다."}</li>`;
      more.hidden = true;
      return;
    }
    more.hidden = ord.length <= SHOW;
    more.textContent = expanded ? "순위 접기" : `순위 더 보기 (${ord.length}곳)`;
    more.setAttribute("aria-expanded", expanded);
    const selAt = ord.indexOf(sel);
    // 접힌 상태에서 고른 나라가 순위 밖이면 그 줄만 아래에 덧붙인다
    ol.innerHTML = (expanded ? ord : ord.slice(0, SHOW)).map(rankRow).join("")
      + (!expanded && selAt >= SHOW ? `<li class="gap" aria-hidden="true"></li>${rankRow(sel, selAt)}` : "");
  }
  function rankRow(iso, k) {
    const c = P.countries[iso];
    const v = cat === "all" ? c[CFG.key] : fmt(c.c[cat]);
    const rt = cat === "all" ? `<span class="rt ${upDown(c[CFG.r])}">${rtxt(c[CFG.r])}</span>` : `<span class="rt">${Math.round((100 * c.c[cat]) / Math.max(1, c.n))}%</span>`;
    return `<li data-iso="${iso}" aria-selected="${iso === sel}"><span class="rn">${k + 1}</span>${cname(iso)}<span class="ix">${v}</span>${rt}</li>`;
  }

  // 나라 페이지로 간다(Ctrl·⌘이면 새 탭)
  function go(iso, e) {
    const url = `/c/${iso.toLowerCase()}/`;
    if (e && (e.metaKey || e.ctrlKey)) window.open(url, "_blank", "noopener"); else location.href = url;
  }
  function bindGo(el) {
    el.addEventListener("click", (e) => {
      const li = e.target.closest("[data-iso]");
      if (!li || !el.contains(li) || e.target.closest("a")) return;
      go(li.dataset.iso, e);
    });
  }
  // 평소 대비: 늘면 ▲ 빨강, 줄면 ▼ 파랑(색을 못 봐도 화살표로 구분)
  const arrow = (r) => ({ up: "▲ ", down: "▼ " }[upDown(r)] || "");
  const rtxt = (r) => (r == null ? "계산 중" : `${arrow(r)}${r.toFixed(1)}배`);
  // 이 나라에서 가장 크게 늘어난 사건 묶음(기사 10건 넘고 평소의 1.5배 이상, 기사 수 × 배수가 가장 큰 것)
  function evTop(iso) {
    let best = null;
    const sc = (e) => e[1] * Math.min(5, e[2]);
    for (const e of (P.countries[iso] || {}).e || []) if (e[1] >= 10 && e[2] != null && e[2] >= 1.5 && (!best || sc(e) > sc(best))) best = e;
    return best;
  }

  // 요약 띠 네 칸 — worker.js kpiStrip과 같은 모양
  function renderKpis() {
    const top = (P.rank[CFG.rank] || [])[0], sgs = surgeList();
    const cats = P[CFG.cats].map((k) => [k, P.global.c[k] || 0]).sort((a, b) => b[1] - a[1]);
    const who = (iso, tail) => `<a class="kv" href="/c/${iso.toLowerCase()}/">${flag(iso)}${esc(name(iso))}${tail}</a>`;
    const cell = (l, v) => `<div class="kc"><span class="kl">${esc(l)}</span>${v}</div>`;
    if (ED === "invest") {
      const nb = nextBig()[0], mv = mktMove()[0], al = (P.rank.alert || []).length;
      $("#kpis").innerHTML = [
        cell("다음 중요 일정", nb ? `<a class="kv" href="#cal-${esc(nb.id)}">${esc(nb.title.replace(/^미국 /, "미국 "))} <small>${untilText(nb) || `${dLabel(nb.date)}${/^\d{2}:\d{2}$/.test(nb.time || "") ? ` · ${nb.time}` : ""}`}</small></a>` : `<span class="kv">${CAL ? "3주 안에 없음" : "받는 중"}</span>`),
        cell(CFG.topT, top ? who(top, ` <small>${fmt(P.countries[top][CFG.n])}건</small>`) : `<span class="kv">없음</span>`),
        !mv ? cell("어제보다 가장 늘어난 시장 분야", `<span class="kv">계산 중</span>`)
          : mv[1] >= 1.05 ? cell("어제보다 가장 늘어난 시장 분야", `<span class="kv">${esc(P.cats[mv[0]])} <small class="up">${mv[1].toFixed(1)}배</small></span>`)
          : mv[1] >= 0.95 ? cell("시장 분야 기사, 어제 대비", `<span class="kv">어제와 비슷 <small>가장 높은 ${esc(P.cats[mv[0]])} ${mv[1].toFixed(2)}배</small></span>`)
      : cell("시장 분야 기사, 어제 대비", `<span class="kv">늘어난 분야 없음 <small>가장 덜 준 ${esc(P.cats[mv[0]])} ${mv[1].toFixed(1)}배</small></span>`),
        cell("위험 신호 나라", `<span class="kv">${P.rank.alert ? `${al}곳` : "계산 중"} <small>위험 사건 평소의 2배 넘음</small></span>`),
      ].join("");
      return;
    }
    $("#kpis").innerHTML = [
      cell("24시간 전 세계 기사", `<span class="kv">${fmt(P.global.n)}</span>`),
      cell(CFG.topT, top ? who(top, ` <small>${fmt(P.countries[top][CFG.n])}건</small>`) : `<span class="kv">없음</span>`),
      cell("평소보다 크게 늘어난 나라", P.baseline_days < 3 ? `<span class="kv"><small>평소 수준 계산 중</small></span>` : `<span class="kv">${sgs.length}곳 <small>평소의 1.6배 넘음</small></span>`),
      cell("가장 많이 다룬 분야", cats[0] ? `<span class="kv">${esc(P.cats[cats[0][0]])} <small>기사의 ${Math.round((100 * cats[0][1]) / Math.max(1, P.global.n))}%</small></span>` : `<span class="kv">없음</span>`),
    ].join("");
  }
  // AI 브리핑: 첫 줄은 크게, 그 나라 기사 수·평소 대비·가장 늘어난 사건을 붙이고, 나머지는 국기와 한 줄씩.
  // 숫자는 늘 일반판 기준(그 나라 전체 기사)이다. worker.js briefBody와 같은 모양.
  function renderBrief() {
    const box = $("#brief-body");
    const xs = (B && B.world && B.world.items) || [];
    $("#brief-at").textContent = B && B.at ? `AI 정리 ${B.at.slice(11, 16)}` : "";
    if (!xs.length) {
      if (!box.querySelector(".bl-t")) box.innerHTML = `<p class="state">${B ? "AI 브리핑을 준비하는 중입니다. 2시간마다 새로 씁니다." : "AI 브리핑을 받는 중"}</p>`;
      return;
    }
    const [it, ...rest] = xs;
    const iso = (it.c || []).find((x) => P.countries[x]);
    const c = iso && P.countries[iso], ev = iso && evTop(iso);
    const chips = c ? `<div class="bl-c"><a class="bl-chip" href="/c/${iso.toLowerCase()}/">${flag(iso)}${esc(name(iso))} ${fmt(c.n)}건</a><span class="bl-chip ${upDown(c.r)}">평소 ${rtxt(c.r)}</span>${ev ? `<span class="bl-chip up">${esc(evName(ev[0]))} ${ev[3] != null && (ev[3] < 1 || ev[2] >= 10) ? `${fmt(ev[1])}건, ${evRatio(ev[2], ev[3])}` : rtxt(ev[2])}</span>` : ""}</div>` : "";
    const fl = (x) => (x.c || []).slice(0, 2).map((i) => flag(i)).join("") || GLOBE;
    box.innerHTML = `${it.k ? `<span class="bl-k">${esc(it.k)}</span>` : ""}<p class="bl-t">${esc(it.t)}</p>${chips}<ul class="bl-l">${rest.map((x) => {
      const j = (x.c || []).find((y) => P.countries[y]);
      return `<li><span class="bl-f">${fl(x)}</span><span>${x.k ? `<span class="bl-k">${esc(x.k)}</span>` : ""}${j ? `<a href="/c/${j.toLowerCase()}/">${esc(x.t)}</a>` : esc(x.t)}</span></li>`;
    }).join("")}</ul>`;
  }
  // 한국은 지금: 순위·평소 대비 한 줄과 한국 AI 요약
  function renderKorea() {
    const box = $("#korea"), c = P.countries.KR;
    if (!c) { box.hidden = true; return; }
    const rk = (P.rank[CFG.rank] || []).indexOf("KR");
    const ai = B && (B.countries || {}).KR;
    box.hidden = false;
    box.innerHTML = `<div class="kb-h">${flag("KR")}<h2 id="h-kr">한국은 지금</h2><span class="kb-n">${rk >= 0 ? `${rk + 1}위` : "순위 밖"} <b class="${upDown(c[CFG.r])}">${rtxt(c[CFG.r])}</b></span></div><p class="kb-t">${ai && ai.s ? esc(ai.s) : "AI 요약을 준비하는 중입니다."}</p><a class="kb-go" href="/c/kr/">한국 페이지</a>`;
  }
  // 내 관심 나라(public/fav.js가 이 기기에 저장): 홈 위쪽 한 줄 띠. 없으면 고르는 법만 짧게.
  const STAR = `<svg class="star" viewBox="0 0 24 24" aria-hidden="true"><path d="M12 3.6l2.55 5.17 5.7.83-4.13 4.02.98 5.68L12 16.62l-5.1 2.68.98-5.68L3.75 9.6l5.7-.83z"/></svg>`;
  // 지난번 본 뒤 달라진 점: 관심 나라의 순위·평소 대비만 이 기기에 남겨 두고(wp-seen) 다음에 열 때 비교한다
  let seen = null;
  try { seen = JSON.parse(localStorage.getItem("wp-seen") || "null"); } catch (e) { seen = null; }
  const favList = () => (self.WPFav ? self.WPFav.list() : []).filter((i) => P && P.meta[i]);
  function saveSeen() {
    if (!P) return;
    const rk = P.rank[CFG.rank] || [], c = {};
    for (const i of favList()) if (P.countries[i]) c[i] = [rk.indexOf(i) + 1 || null, P.countries[i][CFG.r]];
    try { localStorage.setItem("wp-seen", JSON.stringify({ t: P.asof, ed: ED, c })); } catch (e) { /* 저장 못 하면 다음에 비교만 못 한다 */ }
  }
  addEventListener("pagehide", saveSeen);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") saveSeen(); });
  function favChange(iso) {
    if (!seen || seen.ed !== ED || seen.t === P.asof || !seen.c || !seen.c[iso] || !P.countries[iso]) return "";
    const [pr, prr] = seen.c[iso], now = (P.rank[CFG.rank] || []).indexOf(iso) + 1 || null, r = P.countries[iso][CFG.r];
    const out = [];
    if (pr && now && pr !== now) out.push(`<span class="fv-ch ${now < pr ? "up" : "down"}">순위 ${now < pr ? "▲" : "▼"}${Math.abs(pr - now)}</span>`);
    if (r != null && r >= 1.6 && (prr == null || prr < 1.6)) out.push(`<span class="fv-ch up">보도 급증</span>`);
    return out.join("");
  }
  function renderFavs() {
    const box = $("#favs");
    if (!box || !P) return;
    const l = favList();
    box.hidden = false;
    box.classList.toggle("empty", !l.length);
    if (!l.length) {
      box.innerHTML = `<p class="fv-empty">${STAR}<span>자주 보는 나라를 <a href="/c/">모든 나라</a>나 나라 페이지에서 ☆로 고르면 여기에 고정됩니다.</span></p>`;
      return;
    }
    const ch = Object.fromEntries(l.map((i) => [i, favChange(i)]));
    const since = Object.values(ch).some(Boolean) ? `<span class="fv-since">지난번 본 ${clock(seen.t)} 이후</span>` : "";
    box.innerHTML = `<div class="fv-h"><h2>${STAR}내 관심 나라</h2>${since}<a href="/c/?reg=fav">편집</a></div><ul class="fv">${l.map((iso) => {
      const c = P.countries[iso], ai = B && (B.countries || {})[iso];
      const v = c ? `<span class="fv-v"><b>${c[CFG.key]}</b><span class="rt ${upDown(c[CFG.r])}">${rtxt(c[CFG.r])}</span></span>` : `<span class="fv-v"><span class="rt">기사 적음</span></span>`;
      return `<li data-iso="${iso}">${cname(iso)}${v}${ch[iso] ? `<p class="fv-chs">${ch[iso]}</p>` : ""}${ai && ai.s ? `<p class="fv-s">${esc(ai.s)}</p>` : ""}</li>`;
    }).join("")}</ul>`;
  }
  // 평소보다 크게 늘어난 곳: 배수 막대 + 늘어난 사건과 기사 수 한 줄
  function renderSurge() {
    const xs = surgeList().slice(0, 6), ol = $("#surge");
    if (!xs.length) {
      ol.innerHTML = `<li class="state">${P.baseline_days < 3 ? `평소 수준을 계산할 자료가 ${P.baseline_days}일치뿐이라 아직 고르지 않습니다.` : `${ED === "invest" ? "시장 기사 50건" : "기사 100건"} 넘는 나라 중 평소의 1.6배를 넘은 곳이 없습니다.`}</li>`;
      return;
    }
    ol.innerHTML = xs.map(surgeRow).join("");
  }
  function surgeRow(iso) {
    const c = P.countries[iso], w = why(iso), max = P.countries[surgeList()[0]][CFG.r] || 1;
    return `<li data-iso="${iso}"><a class="sg-r" href="/c/${iso.toLowerCase()}/">${flag(iso)}<span class="sg-n">${esc(name(iso))}</span><span class="sg-b" aria-hidden="true"><i style="width:${((100 * c[CFG.r]) / max).toFixed(1)}%"></i></span><b class="up">${rtxt(c[CFG.r])}</b></a><p class="sg-w">${w ? `${esc(w)}, ` : ""}${esc(CFG.art)} ${fmt(c[CFG.n])}건</p></li>`;
  }

  // 세 칸 높이 맞추기: 칸이 나란히 놓였을 때(PC·태블릿 가로) 가장 긴 칸 높이에 맞춰 짧은 칸에 내용을 한 줄씩 더 채운다.
  // 브리핑 → 나라별 AI 한 줄, 가운데 → 평소보다 늘어난 곳, 오른쪽 → 한국 이슈 → 순위. 넘치면 마지막 줄을 뺀다.
  // 채운 줄은 data-x로 표시해 다시 맞출 때(자료 갱신·창 크기 변경·분야 바꿈) 지우고 새로 잰다.
  function fitCols() {
    const dash = $(".dash");
    if (!dash || !P) return;
    for (const x of dash.querySelectorAll("[data-x]")) x.remove();
    if (expanded) return;
    const cols = [$("#brief"), ...dash.querySelectorAll(".dcol")];
    const tops = cols.map((c) => Math.round(c.getBoundingClientRect().top));
    if (cols.length !== 3 || Math.max(...tops) - Math.min(...tops) > 2) return;
    dash.classList.add("fit");
    const hgt = (c) => c.getBoundingClientRect().height;
    const target = Math.max(...cols.map(hgt));
    [briefMore(), surgeMore(), rightMore()].forEach((add, i) => {
      for (let n = 0; n < 30 && hgt(cols[i]) < target - 2; n++) {
        const undo = add();
        if (!undo) break;
        if (hgt(cols[i]) > target + 1) { undo(); break; }
      }
    });
    dash.classList.remove("fit");
  }
  const mark = (el) => { el.dataset.x = "1"; return el; };
  function briefMore() {
    const used = new Set(["KR"]);
    for (const it of (B && B.world && B.world.items) || []) for (const c of it.c || []) used.add(c);
    const xs = (P.rank[CFG.rank] || []).filter((iso) => !used.has(iso) && B && B.countries && (B.countries[iso] || {}).s).slice(0, 12);
    let i = 0;
    return () => {
      if (i >= xs.length) return null;
      const body = $("#brief-body");
      let ul = body.querySelector(".bl-x"), made = null;
      if (!ul) {
        made = mark(document.createElement("div"));
        made.className = "bl-xw";
        made.innerHTML = `<h3 class="bl-xh">나라별 AI 한 줄</h3><ul class="bl-x"></ul>`;
        body.appendChild(made);
        ul = made.querySelector("ul");
      }
      const iso = xs[i++];
      const li = mark(document.createElement("li"));
      li.innerHTML = `${flag(iso)}<span><a href="/c/${iso.toLowerCase()}/">${esc(name(iso))}</a> ${esc(B.countries[iso].s)}</span>`;
      ul.appendChild(li);
      return () => { li.remove(); if (made) made.remove(); i--; };
    };
  }
  function surgeMore() {
    const xs = surgeList(), ol = $("#surge");
    let i = ol.querySelectorAll("li[data-iso]").length;
    return () => {
      if (!i || i >= Math.min(xs.length, 15)) return null;
      ol.insertAdjacentHTML("beforeend", surgeRow(xs[i++]));
      const li = mark(ol.lastElementChild);
      return () => { li.remove(); i--; };
    };
  }
  function rightMore() {
    const pts = ((B && B.countries && B.countries.KR) || {}).pts || [];
    const box = $("#korea"), ol = $("#rank"), ord = order();
    let p = 0, r = ol.querySelectorAll("li[data-iso]").length;
    return () => {
      if (!box.hidden && p < pts.length) {
        let ul = box.querySelector(".kb-p"), made = null;
        if (!ul) { made = ul = mark(document.createElement("ul")); ul.className = "kb-p"; box.insertBefore(ul, box.querySelector(".kb-go")); }
        const li = document.createElement("li");
        li.textContent = pts[p++];
        ul.appendChild(li);
        return () => { li.remove(); if (made) made.remove(); p--; };
      }
      if (ol.querySelector(".gap") || r >= Math.min(ord.length, 20)) return null;
      ol.insertAdjacentHTML("beforeend", rankRow(ord[r], r));
      r++;
      const li = mark(ol.lastElementChild);
      return () => { li.remove(); r--; };
    };
  }
  // 지도 위 표시: 평소보다 가장 크게 늘어난 나라 세 곳(전체 보기에서만, 확대하면 숨김)
  let CEN = {};
  function renderPins() {
    const box = $("#map");
    for (const x of box.querySelectorAll(".pin")) x.remove();
    if (cat !== "all") return;
    // 이름표가 겹치면 뒤의 것을 점 아래로 내린다(이름표 폭은 글자 수로 어림)
    const W = box.clientWidth || 1000, H = box.clientHeight || 500, placed = [];
    box.insertAdjacentHTML("beforeend", surgeList().filter((iso) => CEN[iso]).slice(0, 3).map((iso) => {
      const [x, y] = CEN[iso];
      const label = `${name(iso)} ${rtxt(P.countries[iso][CFG.r])}`;
      const hw = ((label.length * 8 + 16) / W) * 50, hh = (34 / H) * 100;
      const hit = (dn) => placed.some((q) => Math.abs(q.x - x) < q.hw + hw && (dn ? q.dn && Math.abs(q.y - y) < hh : !q.dn && Math.abs(q.y - y) < hh));
      const dn = hit(false) && !hit(true);
      placed.push({ x, y, hw, dn });
      return `<a class="pin${dn ? " dn" : ""}" href="/c/${iso.toLowerCase()}/" style="left:${x}%;top:${y}%"><span>${esc(name(iso))} <b>${rtxt(P.countries[iso][CFG.r])}</b></span><i aria-hidden="true"></i></a>`;
    }).join(""));
    // 가장자리 나라(바누아투 등)는 이름표가 지도 밖으로 나가므로, 점은 그대로 두고 이름표만 안쪽으로 민다
    const mb = box.getBoundingClientRect();
    for (const s of box.querySelectorAll(".pin span")) {
      const r = s.getBoundingClientRect(), pad = 4;
      const dx = r.left < mb.left + pad ? mb.left + pad - r.left : r.right > mb.right - pad ? mb.right - pad - r.right : 0;
      if (dx) s.style.transform = `translateX(${dx.toFixed(1)}px)`;
    }
  }
  // 위키백과 문장: 한국어 번역(ko·kp)이 있으면 그것을, '원문' 단추로 영어를 펼친다
  const wtext = (it) => `${esc(it.ko || it.text)}${it.ko ? ` <button type="button" class="orig" aria-expanded="false">원문</button><span class="en" hidden>${esc(it.text)}</span>` : ""}`;
  // 배경: 그 사건 위키백과 문서의 첫 문단(번역이 있으면 한국어), 펼쳐 보기
  const bgHTML = (it) => (it.bg ? `<details class="wbg"><summary>배경 보기</summary><p>${esc(it.bgk || it.bg)}</p>${it.wu ? `<a href="${esc(safeUrl(it.wu))}" rel="noopener" target="_blank">위키백과 문서: ${esc(it.wt)}</a>` : ""}</details>` : "");
  const srcLinks = (src) => (src || []).map(([l, u]) => ` <a class="srcl" href="${esc(safeUrl(u))}" rel="nofollow noopener" target="_blank">${esc(l)}</a>`).join("");

  // 크게 바뀐 나라
  function miniRows(list, cols, empty) {
    if (!list.length) return `<li class="state">${esc(empty)}</li>`;
    return `<li class="h" aria-hidden="true"><span>나라</span><span class="n">${cols[0]}</span><span class="x">${cols[1]}</span></li>` + list.slice(0, 10).map((iso) => {
      const [n, x, cls] = cols[2](P.countries[iso]);
      return `<li data-iso="${iso}"><span class="nmw">${cname(iso)}</span><span class="n">${n}</span><span class="x ${cls}">${x}</span></li>`;
    }).join("");
  }
  function renderMoves() {
    renderSurge();
    $("#risk").innerHTML = miniRows(P.rank.risk || [], ["시장 기사", "논조 변화", (c) => [fmt(c.i), sign(c.dt), "down"]],
      P.baseline_days < 3 ? "평소 논조를 계산할 자료가 아직 모자랍니다." : "평소보다 논조가 나빠진 나라가 없습니다.");
  }

  // 투자자판 위험 신호(맨 위 셋째 칸): rank.alert 순서, 나라마다 가장 크게 늘어난 위험 사건 하나
  function renderAlert() {
    if (ED !== "invest" || !P) return;
    const ol = $("#alerts");
    const xs = P.rank.alert || [];
    if (!P.rank.alert) { ol.innerHTML = `<li class="state">위험 신호를 계산하는 중입니다. 다음 자료 갱신(15분 안)부터 보입니다.</li>`; return; }
    if (!xs.length) {
      ol.innerHTML = `<li class="state">${P.ev_days >= 3 ? "평소보다 크게 늘어난 위험 사건 보도가 없습니다." : "평소 수준을 계산할 사건 자료가 아직 모자랍니다."}</li>`;
      return;
    }
    // 이 나라가 '시장에 닿는 이슈'에 들어 있으면 그 이슈로 가는 짧은 고리(세 칸을 서로 잇는다)
    const iv = (B && B.inv && B.inv.items) || [], inIss = (iso) => iv.findIndex((it) => (it.c || []).includes(iso));
    ol.innerHTML = xs.slice(0, 7).map((iso) => {
      const c = P.countries[iso], [g, n, r, b] = (c.ra || [])[0] || [], k = inIss(iso);
      return `<li data-iso="${iso}">${cname(iso)}${k >= 0 ? `<a class="iil" href="#iss-${k}" title="${esc(iv[k].t)}">시장 이슈</a>` : ""}<span class="iia">${g ? `${esc(evName(g))} ${fmt(n)}건 <i class="up">${evRatio(r, b)}</i>` : ""}</span></li>`;
    }).join("");
  }

  // 분야별 48시간
  function renderMultiples() {
    const gl = P.global;
    $("#multiples").innerHTML = P[CFG.cats].map((k) => {
      const L = line(gl.hs[k] || [], 240, 40, { area: true, cls: "mln" });
      return `<div class="mult"><div class="t"><a href="/t/${k}/">${esc(P.cats[k])}</a><b>${fmt(gl.c[k])}</b></div>${L ? L.svg : ""}</div>`;
    }).join("");
  }

  // 나라별 AI 요약(기사 제목 표본을 Claude가 읽고 새로 쓴 문장, 2시간마다)
  async function loadBrief() {
    try {
      B = await getJSON("/data/brief.json");
    } catch (err) {
      B = null;
      return;
    }
    renderAlert();
    renderCal();
    if (MKT && $("#imh")) $("#imh").innerHTML = mkHist(MKT); // 다음 결정일은 일정이 온 뒤에 채운다
    renderInv();
    renderLead();
    fitInv();
    renderBrief();
    renderKorea();
    renderFavs();
    fitCols();
  }
  // 세계에서 있었던 일(위키백과 Portal:Current events, CC BY-SA 4.0)
  async function loadNews() {
    try {
      N = await getJSON("/data/news.json");
    } catch (err) {
      N = null;
      $("#news-list").innerHTML = `<p class="hint err">주요 사건을 받지 못했습니다. 잠시 뒤 새로 고쳐 주세요.</p>`;
      return;
    }
    const days = N.days || [];
    if (!newsDay || !days.some((d) => d.date === newsDay)) newsDay = (days.find((d) => d.items.length >= 4) || days.reduce((a, d) => (d.items.length > (a ? a.items.length : -1) ? d : a), null) || {}).date;
    renderNews();
  }
  // 처음 보이는 사건: 분야를 돌아가며 하나씩 골라 한 분야·한 주제·한 나라에 몰리지 않게 한다
  // (같은 주제는 하나만, 한 나라는 두 개까지). 고른 뒤에는 원래 순서대로 분야별로 보여 준다.
  function pickNews(items, lim) {
    const byCat = [];
    for (const it of items) {
      let g = byCat.find((x) => x[0] === it.cat);
      if (!g) byCat.push((g = [it.cat, []]));
      g[1].push(it);
    }
    const picked = new Set(), topics = new Set(), per = {};
    const ok = (it) => !topics.has(it.topic || it.text) && (it.c || []).every((c) => (per[c] || 0) < 2);
    for (let more = true; more && picked.size < lim;) {
      more = false;
      for (const [, xs] of byCat) {
        if (picked.size >= lim) break;
        const it = xs.find((x) => !picked.has(x) && ok(x));
        if (!it) continue;
        picked.add(it);
        topics.add(it.topic || it.text);
        for (const c of it.c || []) per[c] = (per[c] || 0) + 1;
        more = true;
      }
    }
    return items.filter((it) => picked.has(it));
  }
  // 위키백과 주제 → 이어지는 이슈 페이지(src/archive.js titleOf·storyPath와 같은 규칙)
  const titleOf = (wt) => String(wt || "").split("#")[0].replace(/_/g, " ").replace(/\s+/g, " ").trim();
  const storyHref = (k) => `/s/${encodeURIComponent(k.replace(/ /g, "_"))}/`;
  const topicHTML = (it) => {
    if (!it.topic) return "";
    const t = esc(it.kp || it.topic), k = titleOf(it.wt);
    return k ? `<a class="topic" href="${storyHref(k)}">${t}</a>` : `<span class="topic">${t}</span>`;
  };
  function renderNews() {
    const days = (N && N.days) || [];
    const day = days.find((d) => d.date === newsDay);
    $("#news-days").innerHTML = days.map((d) => `<button type="button" data-day="${d.date}" aria-pressed="${d.date === newsDay}">${dd(d.date)}</button>`).join("");
    const box = $("#news-list"), more = $("#news-more");
    if (!day || !day.items.length) {
      box.innerHTML = `<p class="hint">이날 정리된 사건이 아직 없습니다. 위키백과 편집자들이 하루 동안 채워 갑니다.</p>`;
      more.hidden = true;
    } else {
      const LIM = 8;
      const shown = newsAll ? day.items : pickNews(day.items, LIM);
      const groups = [];
      for (const it of shown) {
        let g = groups.find((x) => x[0] === it.cat);
        if (!g) groups.push((g = [it.cat, []]));
        g[1].push(it);
      }
      box.innerHTML = groups.map(([c, xs]) => `<div class="ncat"><h3 class="subh">${esc(c)}</h3><ul class="nl">${xs.map((it) => `<li>${(it.c || []).length ? `<span class="nfs">${it.c.slice(0, 3).map((iso) => `<button type="button" class="nf" data-iso="${iso}" title="${esc(name(iso))} 보기" aria-label="${esc(name(iso))} 보기">${flag(iso)}</button>`).join("")}</span>` : ""}<span class="nt">${topicHTML(it)}${wtext(it)}${srcLinks(it.src)}${bgHTML(it)}</span></li>`).join("")}</ul></div>`).join("");
      more.hidden = day.items.length <= shown.length && !newsAll;
      more.textContent = newsAll ? "접기" : `모두 보기 (${day.items.length}건)`;
      more.setAttribute("aria-expanded", newsAll);
    }
    $("#news-src").innerHTML = day ? `출처 <a href="${esc(safeUrl(day.url))}">위키백과 Portal:Current events</a>(${dd(day.date)}, 세계 표준시 날짜, 위키백과 편집자들), <a href="${esc(safeUrl((N.source || {}).license_url || "https://creativecommons.org/licenses/by-sa/4.0/"))}">CC BY-SA 4.0</a>. ${day.items.some((it) => it.ko) ? "링크와 서식을 빼고 Claude(AI)로 한국어로 옮겼습니다. 기계 번역이라 어색할 수 있어 '원문' 단추로 영어를 볼 수 있습니다." : "링크와 서식을 빼고 영어 원문 그대로 옮겼습니다."} '배경 보기'는 그 사건을 다룬 위키백과 문서의 첫 문단입니다. 이 칸의 문장은 같은 라이선스를 따릅니다. 국기를 누르면 그 나라를 봅니다.` : "";
  }

  // 경제 일정(투자자판 맨 위 가운데 칸): 2주, 날짜마다 묶고 D-날, 이전·결과 수치. 휴장일은 흐리게.
  let CAL = null, calAll = false, MKT = null;
  // 일정 거르기(나라·★만): 이 기기에 기억, 구독(.ics) 주소에도 같은 조건을 붙인다
  let calF = { c: "", hi: false };
  try { calF = Object.assign(calF, JSON.parse(localStorage.getItem("wp-calf") || "{}")); } catch (e) {}
  const calPick = (xs) => xs.filter((x) => (!calF.c || x.country === calF.c) && (!calF.hi || x.cat === "market" || x.imp >= 3));
  const kstToday = () => new Date(Date.now() + 9 * 3600e3).toISOString().slice(0, 10);
  const dUntil = (d) => Math.round((Date.parse(`${d}T00:00:00+09:00`) - Date.parse(`${kstToday()}T00:00:00+09:00`)) / 864e5);
  const dLabel = (d) => { const n = dUntil(d); return n === 0 ? "오늘" : n === 1 ? "내일" : n < 0 ? "지남" : `D-${n}`; };
  // 남은 시간: 시각이 있는 일정이 24시간 안이면 'n시간 m분 뒤', 발표 뒤 3시간까지 결과가 없으면 '발표됨 · 결과 받는 중'
  function untilText(x, now = Date.now()) {
    if (!/^\d{2}:\d{2}$/.test(x.time || "")) return "";
    const d = Date.parse(`${x.date}T${x.time}:00+09:00`) - now;
    if (d > 0 && d < 864e5) { const m = Math.ceil(d / 60e3), h = Math.floor(m / 60); return h ? `${h}시간 ${m % 60}분 뒤` : `${m}분 뒤`; }
    if (d <= 0 && d > -3 * 3600e3 && !x.actual && x.cat === "econ" && x.prev) return "발표됨 · 결과 받는 중";
    return "";
  }
  const CTRY = { US: "미국", KR: "한국", EU: "유로존", GB: "영국", JP: "일본", CN: "중국" };
  function calRows(days) {
    const today = kstToday(), end = new Date(Date.parse(`${today}T12:00:00+09:00`) + days * 864e5).toISOString().slice(0, 10);
    const y = new Date(Date.parse(`${today}T12:00:00+09:00`) - 864e5).toISOString().slice(0, 10);
    // 어제 나온 결과는 하루 더 남겨 둔다
    return ((CAL && CAL.items) || []).filter((x) => (x.date >= today && x.date <= end) || (x.date === y && x.actual));
  }
  // 공식 지표 한 줄: 미 재무부 국채 금리, ECB 기준 환율(ECB 값 그대로, 교차 계산 없음)
  function mv(a, b, dp) {
    if (b == null) return "";
    const d = a - b;
    if (Math.abs(d) < 10 ** -dp / 2) return `<small class="flat">0</small>`;
    return `<small class="${d > 0 ? "up" : "down"}">${d > 0 ? "▲" : "▼"}${Math.abs(d).toFixed(dp)}</small>`;
  }
  function renderMkt(m) {
    const el = $("#imkt");
    if (!el || !m || (!m.ust && !m.fx && !m.kr)) return;
    const md = (d) => `${+d.slice(5, 7)}.${+d.slice(8, 10)}`;
    const out = [];
    // 묶음 이름(.ik)은 따로 꺼내 둔다 — 휴대폰에서는 이름 한 줄 + 값 두 칸 격자로 보인다(app.css 600px 이하)
    const g = (...xs) => xs.map((x) => { const m = /^<span class="ik">([^<]*)<\/span>/.exec(x); return (m ? `<span class="ik">${m[1]}</span>` : "") + `<span class="ig1">${m ? x.slice(m[0].length) : x}</span>`; }).join("");
    if (m.ust) {
      const u = m.ust;
      const f = m.fed, fd = f && f.cd && dUntil(f.cd) > -45 ? `<small class="${f.chg > 0 ? "up" : "down"}">${f.chg > 0 ? "▲" : "▼"}${Math.abs(f.chg).toFixed(2)}</small><small class="id">${md(f.cd)} ${f.chg > 0 ? "인상" : "인하"}</small>` : "";
      // 연준 기준금리: 뉴욕 연준 자료(이용 약관 고지 — 출처 줄 title과 방법과 출처 페이지)
      if (f) out.push(g(`<span class="ik">미 기준금리</span><b>${f.lo.toFixed(2)}~${f.hi.toFixed(2)}%</b>${fd}`, `실효 <b>${f.effr.toFixed(2)}%</b>`, `<small class="id">${md(f.d)} · <a href="/about/#src" title="The Effective Federal Funds Rate is subject to the Terms of Use posted at newyorkfed.org.">뉴욕 연준(이용 약관)</a></small>`));
      out.push(g(`<span class="ik">미 국채</span>2년 <b>${u.y2.toFixed(2)}%</b>${mv(u.y2, u.p2, 2)}`, `10년 <b>${u.y10.toFixed(2)}%</b>${mv(u.y10, u.p10, 2)}`, `10년−2년 <b>${(u.y10 - u.y2).toFixed(2)}%p</b>`,
        ...(m.real && m.real.d === u.d ? [`실질 10년 <b>${m.real.v.toFixed(2)}%</b>${mv(m.real.v, m.real.p, 2)}`] : []), `<small class="id">${md(u.d)} · 미 재무부</small>`));
    }
    if (m.fx) {
      const f = m.fx, r = f.r, p = f.p || {};
      const n = (v, dp) => v.toLocaleString("ko-KR", { minimumFractionDigits: dp, maximumFractionDigits: dp });
      const e = m.ecb, ed = e && e.cd && dUntil(e.cd) > -45 ? `<small class="${e.chg > 0 ? "up" : "down"}">${e.chg > 0 ? "▲" : "▼"}${Math.abs(e.chg).toFixed(2)}</small>` : "";
      out.push(g(...(e ? [`<span class="ik">ECB</span>예금금리 <b>${e.v.toFixed(2)}%</b>${ed}`] : []), `${e ? "" : `<span class="ik">1유로</span>`}${e ? "1유로 " : ""}<b>${n(r.USD, 4)}</b>달러${mv(r.USD, p.USD, 4)}`, `<b>${n(r.JPY, 2)}</b>엔${mv(r.JPY, p.JPY, 2)}`, `<b>${n(r.KRW, 2)}</b>원${mv(r.KRW, p.KRW, 2)}`, `<small class="id">${md(f.d)} · 출처: ECB 통계</small>`));
    }
    const k = m.kr || {};
    if (k.fx || k.rate || k.cpi) {
      // 한국은행 ECOS(공공데이터, 출처 표기). 물가 전년 대비는 지수로 계산한 값이라 '계산'으로 밝힌다.
      const xs = [`<span class="ik">한국</span>`];
      const src = [];
      if (k.fx) { xs[0] += `원/달러 <b>${k.fx.v.toLocaleString("ko-KR", { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</b>원${mv(k.fx.v, k.fx.p, 1)}`; src.push(md(k.fx.d)); }
      if (k.rate) xs.push(`기준금리 <b>${k.rate.v.toFixed(2)}%</b>${k.rate.p != null && k.rate.p !== k.rate.v ? mv(k.rate.v, k.rate.p, 2) : ""}`);
      if (k.cpi) xs.push(`소비자물가 <b>${k.cpi.yoy > 0 ? "+" : ""}${k.cpi.yoy.toFixed(1)}%</b><small class="id">전년 대비 ${+k.cpi.d.slice(5)}월</small>`);
      if (xs[0] === `<span class="ik">한국</span>`) xs[1] = xs[0] + xs[1], xs.shift();
      xs.push(`<small class="id">${src.length ? src[0] + " · " : ""}한국은행 ECOS${k.cpi ? " · 물가 통계청(전년 대비 계산)" : ""}</small>`);
      out.push(g(...xs));
    }
    el.innerHTML = out.map((x) => `<span class="ims">${x}</span>`).join("") + (mkHist(m) ? `<button type="button" class="imb" aria-expanded="${!!$("#imh") && !$("#imh").hidden}" aria-controls="imh">최근 흐름</button>` : ""); // 5분마다 다시 그려도 펼친 상태 유지
    el.hidden = false;
    const hb = $("#imh");
    if (hb) hb.innerHTML = mkHist(m);
  }
  // 지표 최근 흐름(작은 선 그래프): 출처가 낸 값 그대로 그린다. 오름 빨강·내림 파랑은 기간 첫 값 대비.
  function spark(vals, w, h) {
    const lo = Math.min(...vals), hi = Math.max(...vals), r = hi - lo || 1, n = vals.length;
    const d = vals.map((v, i) => `${i ? "L" : "M"}${((i / (n - 1)) * w).toFixed(1)},${(h - 2 - ((v - lo) / r) * (h - 4)).toFixed(1)}`).join("");
    return `<svg viewBox="0 0 ${w} ${h}" preserveAspectRatio="none" aria-hidden="true"><path d="${d}"/></svg>`;
  }
  function mkHist(m) {
    const md = (d) => d.length > 7 ? `${+d.slice(5, 7)}.${+d.slice(8, 10)}` : `${d.slice(2, 4)}.${+d.slice(5, 7)}`;
    const k = m.kr || {}, rows = [];
    const add = (name, h, dp, unit, src) => {
      if (!h || h.length < 5) return;
      const v = h.map((x) => x[1]), a = v[0], b = v[v.length - 1], d = b - a;
      const ch = Math.abs(d) < 10 ** -dp / 2 ? `<small class="flat">변화 없음</small>` : `<small class="${d > 0 ? "up" : "down"}">${d > 0 ? "▲" : "▼"}${Math.abs(d).toFixed(dp)}${unit === "%" ? "%p" : unit}</small>`;
      rows.push(`<figure class="imf"><figcaption><span>${name}</span><b>${b.toFixed(dp)}${unit}</b>${ch}</figcaption>${spark(v, 160, 34)}<small class="imr">${md(h[0][0])}~${md(h[h.length - 1][0])} · 최저 ${Math.min(...v).toFixed(dp)} · 최고 ${Math.max(...v).toFixed(dp)} · ${src}</small></figure>`);
    };
    // 주요 중앙은행 기준금리 한눈에: 지금 값과 받은 기간 안 마지막 변경(날짜) — 지표 줄·일정과 같은 자료
    const cb = [["미국", m.fed, (r) => `${r.lo.toFixed(2)}~${r.hi.toFixed(2)}%`, /FOMC 금리 결정/], ["유로존", m.ecb, (r) => `${r.v.toFixed(2)}%`, /유럽중앙은행 금리 결정/],
      ["영국", m.boe, (r) => `${r.v.toFixed(2)}%`, /영국 중앙은행 금리 결정/], ["한국", k.rate, (r) => `${r.v.toFixed(2)}%`, /한국은행.*기준금리/]].filter((x) => x[1]);
    // 다음 결정일: 경제 일정(calendar.json)에서 오늘 이후 첫 결정 — 일정이 아직 없으면 빈칸
    const nx = (re) => { const t = kstToday(), x = CAL && (CAL.items || []).filter((y) => y.date >= t && re.test(y.title)).sort((a, b) => a.date.localeCompare(b.date))[0]; return x ? `<small class="flat inx">다음 ${dd(x.date)}</small>` : ""; };
    if (cb.length >= 2) {
      const chg = (r) => r.cd ? `<small class="${r.chg > 0 ? "up" : "down"}">${r.chg > 0 ? "▲" : "▼"}${Math.abs(r.chg).toFixed(2)} ${md(r.cd)}</small>` : r.p != null && r.p !== r.v ? mv(r.v, r.p, 2) : `<small class="flat">${r.cd === undefined ? "전월과 같음" : "변경 없음"}</small>`;
      rows.push(`<figure class="imf icb"><figcaption><span>중앙은행 기준금리</span></figcaption><dl>${cb.map(([n, r, f, re]) => `<dt>${n}</dt><dd><b>${f(r)}</b>${chg(r)}${nx(re)}</dd>`).join("")}</dl><small class="imr">미국 목표 범위(뉴욕 연준) · 유로존 예금금리(ECB 통계) · 영국 Bank Rate(영란은행, OGL) · 한국(한국은행 ECOS)</small></figure>`);
    }
    const cv = m.ust && m.ust.curve;
    if (cv && cv.v && cv.pv) {
      // 수익률 곡선: 만기별 금리를 같은 축에 — 지금(실선)과 약 한 달 전(점선)
      const L = ["3개월", "2년", "5년", "10년", "30년"], all = cv.v.concat(cv.pv), lo = Math.min(...all), hi = Math.max(...all), r = hi - lo || 1, W = 160, H = 34;
      const pth = (vs) => vs.map((v, i) => `${i ? "L" : "M"}${((i / (vs.length - 1)) * W).toFixed(1)},${(H - 2 - ((v - lo) / r) * (H - 4)).toFixed(1)}`).join("");
      const inv = cv.v[1] > cv.v[3];
      rows.push(`<figure class="imf"><figcaption><span>미 국채 곡선</span><b>${inv ? "2년>10년" : `${(cv.v[3] - cv.v[0]).toFixed(2)}%p`}</b><small class="flat">${inv ? "역전" : "10년−3개월"}</small></figcaption><svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="none" aria-hidden="true"><path class="pv" d="${pth(cv.pv)}"/><path d="${pth(cv.v)}"/></svg><small class="imr">${L.map((l, i) => `${l} ${cv.v[i].toFixed(2)}`).join(" · ")} · 점선은 ${md(cv.pd)} · 미 재무부</small></figure>`);
    }
    if (m.ust && m.ust.h) {
      add("미 국채 10년", m.ust.h.map((x) => [x[0], x[2]]), 2, "%", "미 재무부");
      add("10년−2년 금리차", m.ust.h.map((x) => [x[0], +(x[2] - x[1]).toFixed(2)]), 2, "%", "미 재무부 값으로 계산");
    }
    if (m.real && m.real.h) {
      // 실질금리(물가를 뺀 금리)와 기대 인플레(10년 명목 − 10년 실질, 같은 날 값으로 계산)
      add("미 실질금리 10년", m.real.h.map((x) => [x[0], x[1]]), 2, "%", "미 재무부");
      add("기대 인플레 10년", m.real.h.map((x) => [x[0], x[2]]), 2, "%", "명목−실질, 미 재무부 값으로 계산");
    }
    if (k.fx && k.fx.h) add("원/달러", k.fx.h, 1, "원", "한국은행 ECOS");
    if (m.fx && m.fx.h) add("1유로당 달러", m.fx.h.map((x) => [x[0], x[1]]), 4, "", "출처: ECB 통계");
    if (k.cpi && k.cpi.h) add("한국 물가(전년비)", k.cpi.h, 1, "%", "통계청(한국은행 ECOS, 계산)");
    return rows.join("");
  }
  async function loadMkt() {
    if (ED !== "invest") return;
    try { MKT = await getJSON("/data/markets.json"); renderMkt(MKT); if (CAL) { renderCal(); renderLead(); } } catch (e) { /* 지표 줄은 없어도 화면은 그대로 */ }
    fitInv();
  }

  async function loadCal() {
    if (ED !== "invest") return;
    try {
      CAL = await getJSON("/data/calendar.json");
    } catch (err) {
      CAL = null;
      $("#cal-list").innerHTML = `<li class="state err">경제 일정을 받지 못했습니다. 잠시 뒤 새로 고쳐 주세요.</li>`;
      return;
    }
    renderCal();
    if (MKT && $("#imh")) $("#imh").innerHTML = mkHist(MKT); // 다음 결정일은 일정이 온 뒤에 채운다
    renderInv();
    renderLead();
    renderKpis();
    fitInv();
  }
  function renderCal() {
    if (ED !== "invest" || !CAL) return;
    const ol = $("#cal-list"), rows = calPick(calRows(calAll ? 21 : 14)), more = $("#cal-more");
    renderCalF();
    if (!rows.length) { ol.innerHTML = `<li class="state">${calF.c || calF.hi ? "고른 조건에 맞는 일정이 없습니다." : "앞으로 2주 안에 잡힌 공개 일정이 없습니다."}</li>`; more.hidden = true; renderPast(); return; }
    const linked = {};
    ((B && B.inv && B.inv.items) || []).forEach((it, i) => (it.cal || []).forEach((id) => { if (!linked[id]) linked[id] = [i, it.t]; }));
    let last = "";
    ol.innerHTML = rows.map((x) => {
      const head = x.date !== last ? `<span class="icd"><b>${dd(x.date)}(${dow(x.date)})</b><i>${dLabel(x.date)}</i></span>` : `<span class="icd"></span>`;
      last = x.date;
      const num = x.actual ? resultHTML(x) : x.prev ? `<span class="icv">이전 ${esc(x.prev)}</span>` : nowRate(x);
      const per = x.period ? ` <small>${esc(x.period)}</small>` : "";
      const li = linked[x.id] ? `<a class="ilk" href="#iss-${linked[x.id][0]}">관련 이슈 · ${esc(linked[x.id][1])}</a>` : "";
      return `<li class="${x.cat === "market" || x.imp <= 1 ? "off" : ""}${x.imp >= 3 ? " hi" : ""}" id="cal-${esc(x.id)}">${head}<span class="ict"><span class="icn">${x.imp >= 3 ? `<span class="idot" aria-label="중요"></span>` : ""}${/^https?:\/\//.test(x.src || "") ? `<a href="${esc(x.src)}" target="_blank" rel="noopener" title="공식 일정 보기">${esc(x.title)}</a>` : esc(x.title)}${per}</span>${x.about ? `<button type="button" class="iqb" aria-expanded="false" aria-label="${esc(x.title)} 설명">?</button>` : ""}<span class="icm">${esc(CTRY[x.country] || x.country)}${x.time && x.time !== "—" ? ` · ${esc(x.time)}` : ""}<b class="icu" data-u="${esc(x.id)}">${untilText(x) ? ` · ${untilText(x)}` : ""}</b></span>${x.about ? `<span class="icx">${esc(x.about)}</span>` : ""}${num}${li}</span></li>`;
    }).join("");
    renderPast();
    const n3 = calPick(calRows(21)).length;
    more.hidden = n3 <= calPick(calRows(14)).length;
    more.textContent = calAll ? "2주만 보기" : `3주 일정 모두 보기 (${n3}건)`;
    more.setAttribute("aria-expanded", calAll);
  }

  // 거르기 줄: 전체 · 3주 안에 일정이 있는 나라(건수) · ★만
  function renderCalF() {
    const box = $("#cal-f"), n = {};
    for (const x of calRows(21)) n[x.country] = (n[x.country] || 0) + 1;
    const ks = Object.keys(CTRY).filter((k) => n[k]);
    box.hidden = ks.length < 2;
    const b = (v, on, t) => `<button type="button" data-cf="${v}" aria-pressed="${on}">${t}</button>`;
    box.innerHTML = b("", !calF.c, "전체") + ks.map((k) => b(k, calF.c === k, `${CTRY[k]} <small>${n[k]}</small>`)).join("") +
      `<span class="icfs" aria-hidden="true"></span>` + b("hi", calF.hi, "★ 중요만");
    const ics = $("#cal-ics");
    if (ics) {
      const q = [calF.c ? `c=${calF.c}` : "", calF.hi ? "hi=1" : ""].filter(Boolean).join("&");
      const base = /iPhone|iPad|Macintosh/.test(navigator.userAgent) ? `webcal://${location.host}` : "";
      ics.href = `${base}/invest/calendar.ics${q ? `?${q}` : ""}`;
      ics.textContent = q ? "이 조건으로 내 캘린더 앱에 구독(.ics)" : "내 캘린더 앱에 구독(.ics)";
    }
  }

  // 금리 결정 일정에 지금 금리(지표 줄과 같은 자료): 연준 목표 범위, ECB 예금금리, 한국은행 기준금리
  function nowRate(x) {
    const m = MKT || {};
    if (x.date < kstToday()) return rateDone(x);
    let v = "";
    if (/FOMC 금리 결정/.test(x.title) && m.fed) v = `${m.fed.lo.toFixed(2)}~${m.fed.hi.toFixed(2)}%`;
    else if (/유럽중앙은행 금리 결정/.test(x.title) && m.ecb) v = `예금금리 ${m.ecb.v.toFixed(2)}%`;
    else if (/영국 중앙은행 금리 결정/.test(x.title) && m.boe) v = `${m.boe.v.toFixed(2)}%`;
    else if (/한국은행.*기준금리/.test(x.title) && m.kr && m.kr.rate) v = `${m.kr.rate.v.toFixed(2)}%`;
    return v ? `<span class="icv">지금 ${v}</span>` : "";
  }

  // 지난 금리 결정의 결과: 금리 자료의 마지막 변경일이 결정 직후(연준 0~2일, ECB 0~8일 — 새 금리 적용일)면 인상·인하, 그 뒤 자료가 있으면 동결
  function rateDone(x) {
    const m = MKT || {}, gap = (a, b) => Math.round((Date.parse(a) - Date.parse(b)) / 864e5);
    let r = null, win = 0, lab = "";
    if (/FOMC 금리 결정/.test(x.title) && m.fed) { r = m.fed; win = 2; lab = `${r.lo.toFixed(2)}~${r.hi.toFixed(2)}%`; }
    else if (/유럽중앙은행 금리 결정/.test(x.title) && m.ecb) { r = m.ecb; win = 8; lab = `예금금리 ${r.v.toFixed(2)}%`; }
    else if (/영국 중앙은행 금리 결정/.test(x.title) && m.boe) { r = m.boe; win = 1; lab = `${r.v.toFixed(2)}%`; } // 영국은 결정 당일 적용
    if (!r) return "";
    if (r.cd && gap(r.cd, x.date) >= 0 && gap(r.cd, x.date) <= win) return `<span class="icv"><b>결과</b> ${r.chg > 0 ? "인상" : "인하"} ${Math.abs(r.chg).toFixed(2)}%p → <b>${lab}</b><small class="${r.chg > 0 ? "up" : "down"}">${r.chg > 0 ? "▲" : "▼"}</small></span>`;
    if (gap(r.d, x.date) > win) return `<span class="icv"><b>결과</b> 동결 ${lab}</span>`;
    return "";
  }

  // 결과 수치: 항목마다 이전 → 결과와 높낮이 화살표(값이 커졌나 작아졌나만, 좋고 나쁨 판단 없음 — econcal.change)
  function resultHTML(x) {
    if (!x.chg || !x.chg.length) return `<span class="icv"><b>결과</b> ${esc(x.actual)}${x.prev ? ` · 이전 ${esc(x.prev)}` : ""}</span>`;
    return `<span class="icv"><b>결과</b> ${x.chg.map(([k, p, a, d]) => `${esc(k)} ${esc(p)}→<b>${esc(a)}</b>${d ? `<small class="${d > 0 ? "up" : "down"}">${d > 0 ? "▲" : "▼"}</small>` : `<small class="flat">=</small>`}`).join(" · ")}</span>`;
  }

  // 지난 7일 발표: 결과 수치가 있는 지표를 먼저, 최근 순 4건
  function renderPast() {
    const box = $("#cal-past");
    if (!box || !CAL) return;
    const today = kstToday(), shown = new Set(calRows(calAll ? 21 : 14).map((x) => x.id));
    const xs = calPick(CAL.items || []).filter((x) => x.date < today && x.cat !== "market" && !shown.has(x.id) && (x.actual || x.imp >= 2))
      .sort((a, b) => (!!(b.actual || rateDone(b)) - !!(a.actual || rateDone(a))) || b.date.localeCompare(a.date)).slice(0, 4);
    box.hidden = !xs.length;
    box.querySelector("ol").innerHTML = xs.map((x) => `<li><span class="ipd">${dd(x.date)}</span><span class="ipt">${esc(x.title)}${x.period ? ` <small>${esc(x.period)}</small>` : ""}${x.actual ? resultHTML(x) : rateDone(x)}</span></li>`).join("");
  }

  // 시장에 닿는 이슈(AI, brief.json inv): 사실·닿는 분야·번지면/가라앉으면 나올 보도·관련 일정, 첫 나라의 최근 6일 기사 수
  function renderInv() {
    if (ED !== "invest") return;
    renderAlert();
    const box = $("#iss"), xs = (B && B.inv && B.inv.items) || [];
    if (!B) return;
    $("#iss-at").textContent = B.at ? `${String(B.at).slice(11, 16)} 정리` : "";
    if (!xs.length) {
      // 시장 이슈 정리가 아직 없으면(처음 배포 직후 등) 오늘의 AI 세계 요약을 대신 보여 칸을 비우지 않는다
      const ws = ((B.world && B.world.items) || []).slice(0, 5);
      box.innerHTML = `<p class="state">시장에 닿는 이슈 정리는 다음 갱신부터 보입니다. 그 전까지 오늘의 세계 요약입니다.</p>` +
        ws.map((it) => `<article class="iis"><p class="iix">${(it.c || []).map((i) => (P.meta[i] ? `<a class="nf" href="/c/${i.toLowerCase()}/" title="${esc(name(i))}">${flag(i)}</a>` : "")).join("")}${esc(it.t)}</p></article>`).join("");
      return;
    }
    const byId = Object.fromEntries(((CAL && CAL.items) || []).map((x) => [x.id, x]));
    box.innerHTML = xs.map((it, i) => {
      const c0 = (it.c || []).find((i) => P.countries[i]), cc = c0 && P.countries[c0];
      const s6 = cc && cc.s ? cc.s.slice(0, -1) : null; // 마지막 날은 아직 다 차지 않았다
      const L = s6 && line(s6, 96, 26, { cls: "isl" });
      const ev = cc && (cc.ra || [])[0];
      const cals = (it.cal || []).map((id) => byId[id]).filter(Boolean);
      return `<article class="iis" id="iss-${i}">
        <div class="ih"><h3>${(it.c || []).map((i) => (P.meta[i] ? `<a class="nf" href="/c/${i.toLowerCase()}/" title="${esc(name(i))}">${flag(i)}</a>` : "")).join("")}${esc(it.t)}${sinceTag(it.since, B.at)}</h3>${L ? `<span class="isp" title="${esc(name(c0))} 최근 6일 기사 수">${L.svg}<small>${ev ? `${esc(evName(ev[0]))} ${fmt(ev[1])}건(${evRatio(ev[2], ev[3])})` : `${esc(name(c0))} 기사, 6일`}</small></span>` : ""}</div>
        <p class="iix">${esc(it.s)}</p>
        <dl class="idl"><dt>닿는 분야</dt><dd>${it.f.map((f) => `<span class="itg">${esc(f)}</span>`).join("")}</dd>
        <dt class="ix2">번지면 나올 보도</dt><dd class="ix2">${esc(it.up)}</dd><dt class="ix2">가라앉으면 나올 보도</dt><dd class="ix2">${esc(it.dn)}</dd>
        ${cals.length ? `<dt class="ix2">확인할 날</dt><dd class="ix2">${cals.map((x) => `<a href="#cal-${esc(x.id)}">${dd(x.date)} ${esc(x.title)}</a>`).join(", ")}</dd>` : ""}</dl>
        <button type="button" class="iop" aria-expanded="false">번지면·가라앉으면 보기</button></article>`;
    }).join("");
  }

  // 이슈가 언제부터 이어졌나: 지난 정리와 나라·분야가 겹치면 처음 본 시각을 물려받는다(brief.py carry_since)
  function sinceTag(since, at) {
    if (!since || !at) return "";
    const h = (Date.parse(at) - Date.parse(since)) / 3600e3;
    if (!(h >= 0)) return "";
    const t = h < 2 ? "새로" : h < 24 ? `${Math.floor(h)}시간째` : `${Math.floor(h / 24)}일째`;
    return `<span class="isn${h < 2 ? " new" : ""}" title="${esc(String(since).slice(5, 16).replace("T", " "))}부터 시장 이슈로 정리됨">${t}</span>`;
  }

  // 맨 위 한 줄: 시장 분야 중 어제보다 가장 크게 늘어난 곳 + 7일 안의 중요 일정(규칙으로 쓰는 문장, AI 아님)
  function mktMove() {
    const hs = P.global.hs || {};
    return P[CFG.cats].map((k) => {
      const v = hs[k] || [];
      if (v.length < 48) return null;
      const a = v.slice(-24).reduce((x, y) => x + y, 0), b = v.slice(-48, -24).reduce((x, y) => x + y, 0);
      return b > 0 ? [k, a / b, a] : null;
    }).filter(Boolean).sort((x, y) => y[1] - x[1]);
  }
  function nextBig() {
    return calRows(21).filter((x) => x.imp >= 3 && x.date >= kstToday());
  }
  function renderLead() {
    if (ED !== "invest") return;
    const mv = mktMove()[0], wk = nextBig().filter((x) => dUntil(x.date) <= 7);
    const a = !mv ? "" : mv[1] >= 1.05 ? `시장 분야 중 <b>${esc(P.cats[mv[0]])}</b> 기사가 어제보다 <b class="up">${mv[1].toFixed(1)}배</b>로 가장 크게 늘었고`
      : mv[1] >= 0.95 ? "시장 분야 기사는 어제와 비슷하고" : "시장 분야 기사는 모두 어제보다 줄었고";
    const b = wk.length ? `7일 안에 <b>${wk.slice(0, 3).map((x) => esc(x.title)).join("·")}</b>${wk.length > 3 ? ` 등 ${wk.length}건` : ""}이 있습니다.` : "7일 안에 잡힌 중요 일정은 없습니다.";
    const iv = (B && B.inv && B.inv.items) || [];
    const c = iv.length ? `시장에 닿는 이슈는 <b>${esc(iv[0].t)}</b>${iv.length > 1 ? ` 등 ${iv.length}개` : ""}이고, ` : "";
    $("#ilead").innerHTML = `${c}${a ? `${a}, ` : ""}${b}${recentDone()}`;
  }
  // 최근 3일 나온 결과 한 문장: 지표는 이전→결과(전년비 먼저), 금리 결정은 인상·인하·동결. 좋고 나쁨 판단 없이 숫자만.
  function recentDone() {
    const today = kstToday(), from = new Date(Date.parse(`${today}T12:00:00+09:00`) - 3 * 864e5).toISOString().slice(0, 10);
    const xs = ((CAL && CAL.items) || []).filter((x) => x.date >= from && x.date < today && x.cat !== "market").map((x) => {
      if (x.chg && x.chg.length) {
        const c = x.chg.find((k) => /전년/.test(k[0])) || x.chg[0];
        return [x, `${esc(x.title)} ${esc(c[0])} ${esc(c[1])}→<b>${esc(c[2])}</b>`];
      }
      const r = rateDone(x).match(/결과<\/b> (인상|인하) ([\d.]+)%p|결과<\/b> (동결)/);
      if (r) return [x, `${esc(x.title.replace(/ 금리 결정$/, ""))} 금리 <b>${r[3] || `${r[2]}%p ${r[1]}`}</b>`];
      return null;
    }).filter(Boolean).sort((a, b) => (b[0].imp - a[0].imp) || b[0].date.localeCompare(a[0].date)).slice(0, 2);
    return xs.length ? ` 최근 3일 발표는 ${xs.map((x) => x[1]).join(", ")}입니다.` : "";
  }
  // 세 칸 바닥 맞추기: 이슈 칸 높이에 맞춰 일정은 그 안에 들어가는 만큼만 보인다(나머지는 '모두 보기')
  function fitInv() {
    if (ED !== "invest" || calAll) return;
    const g = $("#inv .ig");
    renderPast();
    if (!g || innerWidth <= 1100) { for (const li of document.querySelectorAll("#cal-list li")) li.hidden = false; return; }
    const lis = [...document.querySelectorAll("#cal-list li")];
    for (const li of lis) li.hidden = false;
    const col = $("#iss").closest(".icol"), cc = $("#cal-list").closest(".icol");
    const target = Math.max(col.getBoundingClientRect().height, $("#alerts").closest(".icol").getBoundingClientRect().height);
    let hid = 0;
    // 앞날 일정이 먼저: 넘치면 '지난 7일 발표'부터 접는다
    const past = $("#cal-past");
    if (past && !past.hidden && cc.getBoundingClientRect().height > target + 4) past.hidden = true;
    while (cc.getBoundingClientRect().height > target + 4 && lis.length - hid > 6) { lis[lis.length - 1 - hid].hidden = true; hid++; }
    const more = $("#cal-more");
    if (hid) { more.hidden = false; more.textContent = `일정 ${hid}건 더 보기`; }
  }

  // 나라 찾기 — 공식 이름·옛 이름·흔한 줄임말도 찾는다
  const ALIAS = self.WP_ALIAS || {}; // public/alias.js
  function initSearch() {
    const q = $("#q"), ul = $("#sugg");
    let items = [], at = -1;
    const close = () => { ul.hidden = true; q.setAttribute("aria-expanded", "false"); q.removeAttribute("aria-activedescendant"); };
    const mark = () => {
      for (const [k, li] of [...ul.querySelectorAll("li[data-iso]")].entries()) li.setAttribute("aria-selected", k === at);
      if (at >= 0 && items[at]) q.setAttribute("aria-activedescendant", `sg-${items[at].iso}`);
    };
    const pick = (iso) => {
      close(); q.value = ""; q.blur();
      go(iso);
    };
    const nz = (s) => s.toLowerCase().replace(/[\s.·'-]/g, "");
    function show() {
      const t = nz(q.value.trim());
      if (!t) { close(); return; }
      const cnt = (iso) => (P.countries[iso] || {})[CFG.n] || 0;
      items = Object.entries(P.meta).map(([iso, m]) => {
        const names = [m.ko || iso, m.en || "", ...(ALIAS[iso] || [])].map(nz);
        const hit = iso.toLowerCase() === t ? 3 : names.some((x) => x === t) ? 3 : names.some((x) => x.startsWith(t)) ? 2 : names.some((x) => x.includes(t)) ? 1 : 0;
        return { iso, ko: m.ko || iso, en: m.en || "", hit };
      }).filter((x) => x.hit).sort((a, b) => (b.hit - a.hit) || cnt(b.iso) - cnt(a.iso)).slice(0, 8);
      at = items.length ? 0 : -1;
      ul.innerHTML = items.length
        ? items.map((x) => `<li role="option" id="sg-${x.iso}" data-iso="${x.iso}">${flag(x.iso)}<span>${esc(x.ko)}</span><span class="en">${P.countries[x.iso] ? esc(x.en) : "기사 적음"}</span></li>`).join("")
        : `<li class="none" role="option" aria-disabled="true">맞는 나라가 없습니다. 한글이나 영어 이름으로 찾아 보세요.</li>`;
      ul.hidden = false;
      q.setAttribute("aria-expanded", "true");
      mark();
    }
    q.addEventListener("input", show);
    q.addEventListener("focus", () => { if (q.value.trim()) show(); });
    q.addEventListener("keydown", (e) => {
      if (e.key === "ArrowDown" || e.key === "ArrowUp") {
        if (ul.hidden) show();
        if (!items.length) return;
        e.preventDefault();
        at = (at + (e.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
        mark();
      } else if (e.key === "Enter") {
        if (at >= 0 && items[at]) { e.preventDefault(); pick(items[at].iso); }
      } else if (e.key === "Escape") {
        if (!ul.hidden) close(); else { q.value = ""; q.blur(); }
      }
    });
    ul.addEventListener("mousedown", (e) => {
      const li = e.target.closest("li[data-iso]");
      e.preventDefault();
      if (li) pick(li.dataset.iso);
    });
    q.addEventListener("blur", () => setTimeout(close, 120));
    document.addEventListener("keydown", (e) => {
      if (e.key === "/" && !/^(INPUT|TEXTAREA|SELECT)$/.test(document.activeElement.tagName)) { e.preventDefault(); q.focus(); }
    });
  }

  function renderHead() {
    if (!P) return;
    for (const a of document.querySelectorAll(".tabs a")) if (a.dataset.ed === ED) a.setAttribute("aria-current", "page"); else a.removeAttribute("aria-current");
    // worker.js homePage의 제목과 같게 둔다
    document.title = ED === "invest" ? "투자자가 볼 세계 이슈 — 시장 보도 지수 | 월드펄스 투자자판" : "오늘의 세계 이슈 — AI 브리핑과 나라별 보도 지수 | 월드펄스";
    $("#h-board").textContent = `${+P.asof.slice(5, 7)}월 ${+P.asof.slice(8, 10)}일, ${CFG.h1}`;
    $("#h-map").textContent = CFG.mapT;
    $("#lead").textContent = CFG.lead;
    const as = $("#asof");
    const late = Date.now() - Date.parse(P.asof) > 3 * 3600e3;
    as.textContent = `${clock(P.asof)} 기준`;
    as.classList.toggle("stale", late);
    as.classList.remove("bad");
    if (late) as.title = "GDELT 파일이 평소보다 늦게 올라오고 있습니다"; else as.removeAttribute("title");
  }

  function renderAll(first) {
    if (cat !== "all" && !P[CFG.cats].includes(cat)) cat = "all";
    renderHead();
    computeLevels();
    renderChips();
    renderLegend();
    renderRank();
    paintMap();
    renderPins();
    renderFavs();
    if (first) { renderKpis(); renderBrief(); renderKorea(); renderMoves(); renderAlert(); renderMultiples(); renderCal(); renderInv(); renderLead(); }
    fitInv();
    fitCols();
  }

  function showError() {
    const as = $("#asof");
    as.textContent = "자료를 받지 못했습니다";
    as.classList.add("bad");
    $("#rank").innerHTML = `<li class="state"><p class="err">자료를 받지 못했습니다. 연결을 확인한 뒤 다시 받아 주세요.</p><button type="button" class="retry" id="retry">다시 받기</button></li>`;
    $("#retry").onclick = (e) => { e.target.disabled = true; e.target.textContent = "받는 중"; start(); };
    const ms = $("#map-state");
    if (ms) ms.textContent = "자료가 없어 지도를 칠하지 못했습니다";
    for (const id of ["#surge", "#risk"]) $(id).innerHTML = `<li class="state">자료를 받지 못했습니다.</li>`;
    $("#multiples").innerHTML = `<p class="hint">자료를 받지 못했습니다.</p>`;
  }

  document.addEventListener("click", (e) => {
    const b = e.target.closest("button.orig");
    if (!b) return;
    const en = b.nextElementSibling, open = b.getAttribute("aria-expanded") !== "true";
    b.setAttribute("aria-expanded", open);
    b.textContent = open ? "원문 닫기" : "원문";
    if (en) en.hidden = !open;
  });

  let bound = false;
  async function start() {
    try {
      P = await getJSON("/data/pulse.json");
    } catch (err) {
      showError();
      return;
    }
    if (!bound) {
      bound = true;
      // 순위 줄을 누르면 그 나라 페이지로 간다(이름 링크는 그대로, Ctrl·⌘이면 새 탭)
      $("#rank").addEventListener("click", (e) => {
        const li = e.target.closest("li[data-iso]");
        if (!li || e.target.closest("a")) return;
        const url = `/c/${li.dataset.iso.toLowerCase()}/`;
        if (e.metaKey || e.ctrlKey) window.open(url, "_blank", "noopener"); else location.href = url;
      });
      bindGo($("#surge"));
      bindGo($("#risk"));
      bindGo($("#alerts"));
      bindGo($("#favs"));
      addEventListener("wp-fav", renderFavs);
      $("#chips").addEventListener("click", (e) => {
        const b = e.target.closest("[data-cat]");
        if (!b || b.dataset.cat === cat) return;
        cat = b.dataset.cat;
        expanded = false;
        setURL();
        renderAll(false);
      });
      $("#more").addEventListener("click", () => { expanded = !expanded; renderRank(); fitCols(); });
      let rt = 0;
      addEventListener("resize", () => { clearTimeout(rt); rt = setTimeout(() => { fitCols(); renderPins(); fitInv(); }, 150); });
      $("#cal-more").addEventListener("click", () => { calAll = !calAll; renderCal(); fitInv(); });
      // 지표 최근 흐름 펼치기
      $("#imkt").addEventListener("click", (e) => {
        const b = e.target.closest(".imb");
        if (!b) return;
        const on = b.getAttribute("aria-expanded") !== "true";
        b.setAttribute("aria-expanded", on);
        $("#imh").hidden = !on;
        fitInv();
      });
      // 일정 설명(무엇을 재는지·누가 내는지) 펼치기
      $("#cal-list").addEventListener("click", (e) => {
        const b = e.target.closest(".iqb");
        if (!b) return;
        const on = b.getAttribute("aria-expanded") !== "true";
        b.setAttribute("aria-expanded", on);
        b.closest("li").classList.toggle("ox", on);
      });
      // 일정 거르기 — 애플 기기는 webcal:// 로 열어야 '구독'이 된다(renderCalF)
      $("#cal-f").addEventListener("click", (e) => {
        const b = e.target.closest("[data-cf]");
        if (!b) return;
        if (b.dataset.cf === "hi") calF.hi = !calF.hi; else calF.c = b.dataset.cf;
        try { localStorage.setItem("wp-calf", JSON.stringify(calF)); } catch (e2) {}
        renderCal(); fitInv();
      });
      $("#iss").addEventListener("click", (e) => {
        const b = e.target.closest(".iop");
        if (!b) return;
        const on = b.closest(".iis").classList.toggle("open");
        b.setAttribute("aria-expanded", on);
        b.textContent = on ? "접기" : "번지면·가라앉으면 보기";
      });
      if (document.fonts && document.fonts.ready) document.fonts.ready.then(() => { fitCols(); renderPins(); });
      $("#news-days").addEventListener("click", (e) => { const b = e.target.closest("[data-day]"); if (b && b.dataset.day !== newsDay) { newsDay = b.dataset.day; newsAll = false; renderNews(); } });
      $("#news-more").addEventListener("click", () => { newsAll = !newsAll; renderNews(); });
      $("#news-list").addEventListener("click", (e) => {
        const b = e.target.closest("button[data-iso]");
        if (!b) return;
        go(b.dataset.iso, e);
      });
      initSearch();
      setInterval(async () => {
        try {
          const np = await getJSON("/data/pulse.json");
          if (np.asof !== P.asof) { P = np; renderAll(true); }
        } catch (err) { /* 다음 차례에 다시 받는다 */ }
        loadNews();
        loadBrief();
        if (ED === "invest") { loadCal(); loadMkt(); } // 지표 발표 결과를 새로 고치지 않아도 보이게
      }, 5 * 60e3);
      if (ED === "invest") setInterval(() => {
        const byId = Object.fromEntries(((CAL && CAL.items) || []).map((x) => [x.id, x]));
        for (const b of document.querySelectorAll(".icu[data-u]")) { const x = byId[b.dataset.u], t = x ? untilText(x) : ""; b.textContent = t ? ` · ${t}` : ""; }
      }, 60e3);
    }
    renderAll(true);
    loadNews();
    loadBrief();
    loadCal();
    loadMkt();
    if (!paths) await drawMap();
  }
  start();
})();
