// 검색·공유·감시용 도우미 — worker.js가 쓰고, test/에서 바로 시험한다.
export const SITE = { name: "월드펄스", alt: "World Pulse" };
// AI 요약이 없고 24시간 기사가 이보다 적은 나라 페이지는 검색에서 뺀다(얇은 페이지)
export const THIN_N = 50;
// /health 기준: 보도 자료는 GDELT가 1시간쯤 늦게 올라와 평소 1~2시간, AI 브리핑은 2시간마다
export const DATA_MAX_MIN = 240;
export const BRIEF_MAX_MIN = 360;

export const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
export const clip = (s, n) => (s.length <= n ? s : s.slice(0, n - 1).trimEnd() + "…");

// 정규 주소의 도메인: 도메인을 사면 Worker 변수 SITE_ORIGIN에 넣는다(없으면 들어온 주소 그대로)
export const originOf = (req, env) => (env && env.SITE_ORIGIN ? String(env.SITE_ORIGIN).replace(/\/+$/, "") : new URL(req.url).origin);

export function isThin(p, br, iso) {
  const c = p && p.countries[iso];
  if (!c) return true;
  return !(br && br.countries && br.countries[iso]) && c.n < THIN_N;
}

// 순위 순서대로, 순위에 없는 나라는 뒤에
export function rankedCountries(p) {
  const r = (p.rank && p.rank.general) || [];
  return [...r, ...Object.keys(p.countries).filter((i) => !r.includes(i))];
}

// 순위가 가까운 나라(자기 앞뒤), 순위에 없으면 위쪽 나라
export function neighbors(p, iso, k = 6) {
  const r = (p.rank && p.rank.general) || [];
  const at = r.indexOf(iso);
  if (at < 0) return r.slice(0, k);
  const from = Math.max(0, Math.min(at - Math.floor(k / 2), r.length - k - 1));
  return r.slice(from, from + k + 1).filter((x) => x !== iso).slice(0, k);
}

export const robotsTxt = (origin) => `User-agent: *\nAllow: /\nDisallow: /data/\nDisallow: /health\nSitemap: ${origin}/sitemap.xml\n`;

export function sitemapXml(origin, p, br, pages = ["/", "/invest/", "/c/", "/about/"]) {
  const day = p ? p.asof.slice(0, 10) : null;
  const dyn = new Set(["/", "/invest/", "/c/"]);
  // pages: 주소 문자열(자료와 함께 바뀌는 주소는 오늘 날짜) 또는 [주소, 날짜]
  const urls = pages.map((u) => (Array.isArray(u) ? u : [u, dyn.has(u) ? day : null]));
  if (p) for (const iso of rankedCountries(p)) if (!isThin(p, br, iso)) urls.push([`/c/${iso.toLowerCase()}/`, day]);
  const body = urls.map(([u, d]) => `<url><loc>${origin}${u}</loc>${d ? `<lastmod>${d}</lastmod>` : ""}</url>`).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">${body}</urlset>`;
}

// 공유 미리보기 태그(카카오톡·네이버·X 등이 읽는다)
export const shareTags = (origin, path, robots) =>
  `<meta property="og:url" content="${esc(origin + path)}"><meta property="og:image" content="${esc(origin)}/og.png"><meta property="og:image:width" content="1200"><meta property="og:image:height" content="630">` +
  `<meta property="og:site_name" content="${SITE.name}"><meta property="og:locale" content="ko_KR"><meta name="twitter:card" content="summary_large_image">` +
  (robots ? `<meta name="robots" content="${esc(robots)}">` : "");

export const ldScript = (graph) => `<script type="application/ld+json">${JSON.stringify({ "@context": "https://schema.org", "@graph": graph }).replace(/</g, "\\u003c")}</script>`;

export const siteNodes = (origin) => [
  { "@type": "WebSite", "@id": `${origin}/#website`, url: `${origin}/`, name: SITE.name, alternateName: SITE.alt, inLanguage: "ko-KR", publisher: { "@id": `${origin}/#org` } },
  { "@type": "Organization", "@id": `${origin}/#org`, name: SITE.name, url: `${origin}/`, logo: `${origin}/icons/icon-512.png` },
];

export const breadcrumb = (origin, items) => ({
  "@type": "BreadcrumbList",
  itemListElement: items.map(([name, path], i) => ({ "@type": "ListItem", position: i + 1, name, ...(path ? { item: origin + path } : {}) })),
});

export const pageNode = (origin, path, type, name, desc, modified) => ({
  "@type": type, "@id": origin + path, url: origin + path, name, description: desc, inLanguage: "ko-KR",
  isPartOf: { "@id": `${origin}/#website` }, ...(modified ? { dateModified: modified } : {}),
});

// 보이는 경로 표시(구조화 데이터 BreadcrumbList와 같은 내용)
export const crumbsNav = (items) => `<nav class="crumbs" aria-label="현재 위치">${items.map(([name, path], i) =>
  (i ? `<span aria-hidden="true">›</span>` : "") + (path ? `<a href="${path}">${esc(name)}</a>` : `<span aria-current="page">${esc(name)}</span>`)).join("")}</nav>`;

const ageMin = (iso, now) => (iso && !Number.isNaN(Date.parse(iso)) ? Math.round((now - Date.parse(iso)) / 60000) : null);

// 외부 감시가 읽는 상태: 자료가 제때 들어오는지까지 본다(응답만 200인 것으로는 부족)
export function health(p, br, now) {
  const problems = [];
  const da = ageMin(p && p.asof, now), ba = ageMin(br && br.at, now);
  if (da == null) problems.push("보도 자료를 받지 못했습니다");
  else if (da > DATA_MAX_MIN) problems.push(`보도 자료가 ${da}분째 새로 오지 않았습니다(기준 ${DATA_MAX_MIN}분)`);
  if (ba == null) problems.push("AI 브리핑을 받지 못했습니다");
  else if (ba > BRIEF_MAX_MIN) problems.push(`AI 브리핑이 ${ba}분째 새로 쓰이지 않았습니다(기준 ${BRIEF_MAX_MIN}분)`);
  const body = { ok: !problems.length, checked_at: new Date(now).toISOString(), asof: (p && p.asof) || null, data_age_min: da, brief_at: (br && br.at) || null, brief_age_min: ba, problems };
  return { status: problems.length ? 503 : 200, body };
}

// 홈 화면 틀(public/index.html)을 가져오는 요청: 브라우저의 조건 머리글을 떼야 한다.
// 그대로 넘기면 틀이 '변경 없음(304, 내용 없음)'으로 와서, 자료를 채운 화면이 빈 채로 나간다.
export function templateRequest(req) {
  const h = new Headers(req.headers);
  for (const k of ["if-none-match", "if-modified-since", "if-match", "if-range"]) h.delete(k);
  return new Request(new URL("/", req.url), { headers: h });
}

// 방문 집계(Cloudflare Web Analytics): Worker 변수 CF_BEACON에 사이트 토큰(32자리 16진수)을 넣었을 때만 붙는다.
// 쿠키·브라우저 저장소를 쓰지 않는다. 켜는 커밋에서 legal.js LAST_UPDATED도 그날로 바꾼다.
export const BEACON_RE = /^[0-9a-f]{32}$/i;
export function beaconTag(env) {
  const t = String((env && env.CF_BEACON) || "").trim();
  return BEACON_RE.test(t) ? `<script defer src="https://static.cloudflareinsights.com/beacon.min.js" data-cf-beacon='{"token": "${t}"}'></script>` : "";
}
