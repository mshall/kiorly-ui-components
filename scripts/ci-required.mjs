// Aggregate gate for the required check `ci-required`: passes only when EVERY needed job succeeded.
// A skipped, cancelled or failed job (or an empty needs list) fails it, so a job can never be silently dropped from branch rules.
// One exception (W259 change detection): when the `changes` job itself succeeded and reported code=false (a documentation-only pull request),
// the other jobs may be `skipped`. A skip for any other reason, a failed `changes` job or an unreadable output is still a failure.
export function evaluate(needs) {
  const entries = Object.entries(needs ?? {});
  if (entries.length === 0) return { ok: false, reason: "no jobs to aggregate" };
  const changes = needs.changes;
  const docsOnly = changes?.result === "success" && changes?.outputs?.code === "false";
  const bad = entries
    .filter(([k, v]) => !(v?.result === "success" || (docsOnly && k !== "changes" && v?.result === "skipped")))
    .map(([k, v]) => `${k}=${v?.result ?? "missing"}`);
  if (bad.length) return { ok: false, reason: `not successful: ${bad.join(", ")}` };
  return { ok: true, reason: docsOnly ? `${entries.length} jobs succeeded or were skipped on a documentation-only change` : `${entries.length} jobs succeeded` };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const r = evaluate(JSON.parse(process.env.NEEDS_JSON ?? "{}"));
  console.log(`ci-required: ${r.reason}`);
  process.exit(r.ok ? 0 : 1);
}
