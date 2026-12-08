// 날짜별 세계 이슈 기록(/d/)·RSS·분야별 페이지(/t/) 도우미.
// days.json은 brief.py가 그날 마지막 브리핑을 남긴 것(collect/weekly.py day_entry와 같은 모양). 오늘은 지금 자료로 바로 만든다.
import { esc, clip } from "./seo.js";

export const DAY_RE = /^\d{4}-\d{2}-\d{2}$/;
export const DOW = "일월화수목금토";
export const dow = (d) => DOW[new Date(`${d}T12:00:00+09:00`).getUTCDay()];
export const md = (d) => `${+d.slice(5, 7)}월 ${+d.slice(8, 10)}일`;

export function liveEntry(br, p) {
  const cs = p.countries || {}, rank = p.rank || {};
  return {
    items: ((br.world || {}).items || []).slice(0, 6),
    top: (rank.general || []).slice(0, 10).filter((i) => cs[i]).map((i) => [i, cs[i].g, cs[i].r, cs[i].n]),
    surge: (rank.surge || []).slice(0, 6).filter((i) => cs[i]).map((i) => [i, cs[i].r, cs[i].n]),
    n: (p.global || {}).n, at: br.at, asof: p.asof || br.asof,
  };
}

// 지난 기록 + 오늘(지금 브리핑이 있으면 늘 그것으로)
export function allDays(dj, br, p) {
  const days = { ...((dj && dj.days) || {}) };
  if (br && p && br.world && (br.world.items || []).length) days[String(br.asof || p.asof).slice(0, 10)] = liveEntry(br, p);
  return days;
}

const rfc822 = (iso) => new Date(Date.parse(iso)).toUTCString().replace("GMT", "+0000");

export function feedXml(origin, days, n = 30) {
  const keys = Object.keys(days).sort().reverse().slice(0, n);
  const items = keys.map((d) => {
    const e = days[d], first = (e.items[0] || {}).t || "";
    const desc = e.items.map((x) => `${x.k ? `[${x.k}] ` : ""}${x.t}`).join("\n");
    return `<item><title>${esc(`${md(d)} 세계 이슈 — ${clip(first, 60)}`)}</title><link>${origin}/d/${d}/</link><guid isPermaLink="true">${origin}/d/${d}/</guid>`
      + `<pubDate>${rfc822(e.at || `${d}T23:00+09:00`)}</pubDate><description>${esc(desc)}</description></item>`;
  }).join("");
  return `<?xml version="1.0" encoding="UTF-8"?><rss version="2.0"><channel><title>월드펄스 — 날짜별 세계 이슈</title><link>${origin}/d/</link>`
    + `<description>전 세계 언론 기사를 세어 AI가 정리한 그날의 세계 이슈</description><language>ko</language>${items}</channel></rss>`;
}

// AI 브리핑 줄의 분야(10개) → 사이트 분야 키(11개). 외교·사회·문화는 맞는 분야 페이지가 없다.
export const BRIEF_CAT = { "분쟁·안보": ["conflict"], "정치·선거": ["politics"], "시위·불안": ["unrest"], "재난·사고": ["disaster"], "보건": ["health"], "경제·시장": ["econ", "markets"], "과학·기술": ["tech"] };
export const catOrder = (p) => [...new Set([...(p.general_cats || []), ...(p.invest_cats || []), ...Object.keys(p.cats || {})])].filter((k) => (p.cats || {})[k]);

// 이 분야 비중이 큰 나라: 그 나라 기사 중 이 분야 비율 순(분야 전체의 1% 또는 50건 넘는 나라만).
// 건수 순위는 늘 미국·중국 같은 큰 나라가 위에 오므라, 분야의 성격이 드러나는 쪽을 따로 보여 준다.
export function shareTop(p, key, n = 6) {
  const tot = ((p.global || {}).c || {})[key] || 0, min = Math.max(50, tot / 100);
  return Object.keys(p.countries).filter((i) => ((p.countries[i].c || {})[key] || 0) >= min && p.countries[i].n)
    .map((i) => [i, p.countries[i].c[key] / p.countries[i].n]).sort((a, b) => b[1] - a[1]).slice(0, n);
}
