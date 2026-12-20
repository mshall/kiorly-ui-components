/** Framework-free toast store. Nothing renders here; `Toaster` (React) subscribes. One default store per page, or create your own for tests and isolated regions. */
export type ToastTone = "neutral" | "info" | "success" | "warning" | "danger";

export interface ToastInput {
  /** Text shown. The caller supplies it (or uses a shared key through `t`). */
  message: string;
  tone?: ToastTone;
  /** Milliseconds before it closes itself. Default 5000 (8000 for danger); 0 keeps it until dismissed. Hover and keyboard focus pause the timer (WCAG 2.2.1). */
  duration?: number;
  action?: { label: string; onClick: () => void };
  /** Same id replaces the toast in place instead of stacking (e.g. "saving" -> "saved"). */
  id?: string;
}
export interface Toast extends Required<Pick<ToastInput, "message" | "id">> { tone: ToastTone; duration: number; action?: ToastInput["action"] }

export interface ToastStore {
  show(input: ToastInput): string;
  dismiss(id: string): void;
  clear(): void;
  getAll(): readonly Toast[];
  subscribe(listener: () => void): () => void;
}

export function createToastStore(max = 5): ToastStore {
  let items: Toast[] = [];
  let n = 0;
  const listeners = new Set<() => void>();
  const emit = () => listeners.forEach((l) => l());
  return {
    show(input) {
      const tone = input.tone ?? "neutral";
      const id = input.id ?? `t${++n}`;
      const t: Toast = { id, message: input.message, tone, duration: input.duration ?? (tone === "danger" ? 8000 : 5000), ...(input.action ? { action: input.action } : {}) };
      const i = items.findIndex((x) => x.id === id);
      items = i >= 0 ? items.map((x, k) => (k === i ? t : x)) : [...items, t].slice(-max);
      emit();
      return id;
    },
    dismiss(id) { if (items.some((x) => x.id === id)) { items = items.filter((x) => x.id !== id); emit(); } },
    clear() { if (items.length) { items = []; emit(); } },
    getAll: () => items,
    subscribe(l) { listeners.add(l); return () => { listeners.delete(l); }; },
  };
}

export const defaultToastStore = createToastStore();
/** `toast("Saved")`, `toast.success("Saved")`, `toast.error(...)`. Uses the default store that `<Toaster />` renders unless you pass `store`. */
export const toast = Object.assign(
  (message: string, o: Omit<ToastInput, "message"> = {}) => defaultToastStore.show({ ...o, message }),
  {
    success: (message: string, o: Omit<ToastInput, "message" | "tone"> = {}) => defaultToastStore.show({ ...o, message, tone: "success" }),
    error: (message: string, o: Omit<ToastInput, "message" | "tone"> = {}) => defaultToastStore.show({ ...o, message, tone: "danger" }),
    warning: (message: string, o: Omit<ToastInput, "message" | "tone"> = {}) => defaultToastStore.show({ ...o, message, tone: "warning" }),
    info: (message: string, o: Omit<ToastInput, "message" | "tone"> = {}) => defaultToastStore.show({ ...o, message, tone: "info" }),
    dismiss: (id: string) => defaultToastStore.dismiss(id),
    clear: () => defaultToastStore.clear(),
  },
);
