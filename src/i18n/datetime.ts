/**
 * Native date and time inputs exchange LOCAL, timezone-free strings (`2026-12-20`, `09:30`, `2026-12-20T09:30`). These helpers convert between those strings and
 * `Date` without ever involving UTC or a locale, always with Western digits. Timezone policy (clinic zone, UTC storage) stays with the product.
 */
export type DateTimeKind = "date" | "time" | "datetime-local";
const p2 = (n: number) => String(n).padStart(2, "0");

export function toInputValue(d: Date | null | undefined, kind: DateTimeKind): string {
  if (!d || Number.isNaN(d.getTime())) return "";
  const date = `${String(d.getFullYear()).padStart(4, "0")}-${p2(d.getMonth() + 1)}-${p2(d.getDate())}`;
  const time = `${p2(d.getHours())}:${p2(d.getMinutes())}`;
  return kind === "date" ? date : kind === "time" ? time : `${date}T${time}`;
}

/** `null` for empty or invalid input (including 31 February, which `new Date` would silently roll over). */
export function fromInputValue(v: string | null | undefined, kind: DateTimeKind): Date | null {
  if (!v) return null;
  const m = kind === "date" ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(v) : kind === "time" ? /^(\d{2}):(\d{2})$/.exec(v) : /^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2})$/.exec(v);
  if (!m) return null;
  const n = m.slice(1).map(Number);
  const hh = kind === "time" ? n[0]! : n[3] ?? 0;
  const mm = kind === "time" ? n[1]! : n[4] ?? 0;
  if (hh > 23 || mm > 59) return null;
  const d = kind === "time" ? new Date(1970, 0, 1, n[0], n[1]) : new Date(n[0]!, n[1]! - 1, n[2]!, n[3] ?? 0, n[4] ?? 0);
  if (kind !== "time" && (d.getFullYear() !== n[0] || d.getMonth() !== n[1]! - 1 || d.getDate() !== n[2])) return null;
  return Number.isNaN(d.getTime()) ? null : d;
}
