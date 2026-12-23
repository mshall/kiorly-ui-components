// Aggregate gate for the required check `ci-required`: passes only when EVERY needed job succeeded.
// A skipped, cancelled or failed job (or an empty needs list) fails it, so a job can never be silently dropped from branch rules.
// The one exception: when the `changes` job SUCCEEDED and classified the change as docs-only (outputs.code === "false"),
// skipped jobs are accepted. A missing, failed or unclassified `changes` result accepts no skip at all.
export function evaluate(needs) {
  const entries = Object.entries(needs ?? {});
  if (entries.length === 0) return { ok: false, reason: "no jobs to aggregate" };
  const ch = needs.changes;
  const docsOnly = ch?.result === "success" && ch?.outputs?.code === "false";
  const bad = entries
    .filter(([, v]) => !(v?.result === "success" || (docsOnly && v?.result === "skipped")))
    .map(([k, v]) => `${k}=${v?.result ?? "missing"}`);
  if (bad.length) return { ok: false, reason: `not successful: ${bad.join(", ")}` };
  return { ok: true, reason: `${entries.length} jobs ok${docsOnly ? " (docs-only: skips accepted)" : ""}` };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const r = evaluate(JSON.parse(process.env.NEEDS_JSON ?? "{}"));
  console.log(`ci-required: ${r.reason}`);
  process.exit(r.ok ? 0 : 1);
}
