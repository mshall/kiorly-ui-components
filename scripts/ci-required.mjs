// Aggregate gate for the required check `ci-required`: passes only when EVERY needed job succeeded.
// A skipped, cancelled or failed job (or an empty needs list) fails it, so a job can never be silently dropped from branch rules.
export function evaluate(needs) {
  const entries = Object.entries(needs ?? {});
  if (entries.length === 0) return { ok: false, reason: "no jobs to aggregate" };
  const bad = entries.filter(([, v]) => v?.result !== "success").map(([k, v]) => `${k}=${v?.result ?? "missing"}`);
  return bad.length ? { ok: false, reason: `not successful: ${bad.join(", ")}` } : { ok: true, reason: `${entries.length} jobs succeeded` };
}
if (import.meta.url === `file://${process.argv[1]}`) {
  const r = evaluate(JSON.parse(process.env.NEEDS_JSON ?? "{}"));
  console.log(`ci-required: ${r.reason}`);
  process.exit(r.ok ? 0 : 1);
}
