// 상황판(세컨드 브레인 앱)용: 공개 저장소 예약 작업의 최근 결과. 이미 공개된 정보만 담는다.
export const JOBS = [
  ["jinhj423/kson-ledger", "collect.yml"], ["jinhj423/kson-ledger", "events.yml"],
  ["jinhj423/world-issue-map", "update-news.yml"], ["jinhj423/world-issue-map", "pulse-update.yml"],
  ["jinhj423/congress-ledger", "collect.yml"],
];
// 최신 실행부터 이어진 실패 수. 취소(겹친 예약이 밀려난 것)·건너뜀은 세지 않는다
export function runSummary(runs) {
  const done = (runs || []).filter((r) => r.status === "completed" && !["cancelled", "skipped", "neutral"].includes(r.conclusion));
  const i = done.findIndex((r) => r.conclusion === "success");
  return { at: done[0] ? Date.parse(done[0].updated_at) : 0, fails: i < 0 ? done.length : i };
}
export async function opsReport(token, now = Date.now(), get = fetch) {
  const jobs = await Promise.all(JOBS.map(async ([repo, wf]) => {
    const u = `https://api.github.com/repos/${repo}/actions/workflows/${wf}/runs?status=completed&per_page=8`;
    const h = { Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", "User-Agent": "wnm-ops" };
    try {
      let r = await get(u, { headers: token ? { ...h, Authorization: `Bearer ${token}` } : h });
      if (token && !r.ok) r = await get(u, { headers: h }); // 열쇠가 다른 저장소를 못 읽으면 열쇠 없이
      if (!r.ok) return { repo, wf, at: 0, code: r.status };
      return { repo, wf, ...runSummary((await r.json()).workflow_runs) };
    } catch (e) { return { repo, wf, at: 0, code: 0 }; }
  }));
  return { at: now, jobs };
}
