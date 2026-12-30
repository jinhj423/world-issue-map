import test from "node:test";
import assert from "node:assert/strict";
import { runSummary, opsReport, JOBS } from "../src/ops.js";
const run = (conclusion, status = "completed") => ({ status, conclusion, updated_at: "2026-12-30T12:00:00Z" });

test("이어진 실패만 세고 취소·진행 중은 건너뛴다", () => {
  assert.equal(runSummary([run("success"), run("failure")]).fails, 0);
  assert.equal(runSummary([run(null, "in_progress"), run("failure"), run("cancelled"), run("timed_out"), run("success")]).fails, 2);
  assert.equal(runSummary([run("failure"), run("failure"), run("failure")]).fails, 3);
  assert.deepEqual(runSummary([]), { at: 0, fails: 0 });
});
test("열쇠로 못 읽으면 열쇠 없이 다시 묻고, 그래도 안 되면 응답 번호만 남긴다", async () => {
  const seen = [];
  const get = async (u, { headers }) => { seen.push(!!headers.Authorization); return headers.Authorization ? new Response("", { status: 403 }) : u.includes("congress") ? new Response("", { status: 404 }) : Response.json({ workflow_runs: [run("success")] }); };
  const r = await opsReport("비밀", 1, get);
  assert.equal(r.jobs.length, JOBS.length);
  assert.equal(seen.length, JOBS.length * 2);
  assert.equal(r.jobs[0].fails, 0);
  assert.equal(r.jobs.at(-1).code, 404);
  assert.ok(!JSON.stringify(r).includes("비밀"));
});
