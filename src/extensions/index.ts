/**
 * Extension registry: the documented way a product extends the library WITHOUT forking it. Framework-free, so the same plugin object works for
 * the React DOM components and for any other renderer built on the headless primitives.
 *
 * What a plugin may add (all additive, all optional):
 * - `statusTones`: map a product's own status codes to a tone, e.g. APPOINTMENT_CONFIRMED -> success.
 * - `variants`: extra variant names per component, with an optional default class and attributes (the look is the product's CSS on `[data-variant="name"]`).
 * - `defaults`: default props per component (e.g. `Button: { size: "lg" }`).
 * - `rtlLanguages`: extra right-to-left language codes.
 * A plugin never replaces a built-in: it cannot remove a variant, retarget a built-in tone or mutate another plugin's entries. Conflicts throw at registration.
 */
import { registerRtlLanguage } from "../core";
import type { StringMap } from "../strings";

export type Tone = "neutral" | "info" | "success" | "warning" | "danger" | "product";

export type ComponentName = "Button" | "StatusPill" | "EmptyState" | "ErrorState" | "LoadingState" | "TextField" | "PhoneField" | "SelectField" | "Dialog" | "Sheet" | "SlotPicker" | "SignInShell" | "AppShell" | "FileField" | "DateTimeField" | "Toaster" | "DeployVersionBanner" | "Tabs" | "Table" | "Combobox" | "GuideViewer";

export interface VariantExtension {
  className?: string;
  attrs?: Record<`data-${string}` | `aria-${string}`, string | number | boolean>;
}

export interface UiPlugin {
  /** Namespaced and unique: `<product>.<area>` e.g. `clinic.appointments`. */
  name: string;
  version?: string;
  statusTones?: Record<string, Tone>;
  variants?: Partial<Record<ComponentName, Record<string, VariantExtension>>>;
  defaults?: Partial<Record<ComponentName, Record<string, unknown>>>;
  rtlLanguages?: string[];
  /** Wording overrides per base language (`{ ar: { "common.save": "..." } }`). Layer 2 of the override order. */
  strings?: Record<string, StringMap>;
}

const NAME = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)+$/;
export const BUILT_IN_VARIANTS: Record<string, readonly string[]> = {
  Button: ["primary", "secondary", "outline", "ghost", "danger", "link"],
  StatusPill: ["neutral", "info", "success", "warning", "danger", "product"],
};

export interface Registry {
  use(plugin: UiPlugin): Registry;
  plugins(): readonly string[];
  tone(status: string | null | undefined, fallback?: Tone): Tone;
  variant(component: ComponentName, name: string): VariantExtension | undefined;
  defaults(component: ComponentName): Record<string, unknown>;
  strings(lang: string): StringMap;
}

export function createRegistry(): Registry {
  const names = new Set<string>();
  const tones = new Map<string, Tone>();
  const variants = new Map<string, VariantExtension>();
  const defaults = new Map<ComponentName, Record<string, unknown>>();
  const strings = new Map<string, Record<string, string>>();
  const reg: Registry = {
    use(p) {
      if (!NAME.test(p.name)) throw new Error(`plugin name "${p.name}" must be namespaced, e.g. "clinic.appointments"`);
      if (names.has(p.name)) throw new Error(`plugin "${p.name}" is already registered`);
      for (const [s, t] of Object.entries(p.statusTones ?? {})) {
        const key = s.toUpperCase();
        if (tones.has(key) && tones.get(key) !== t) throw new Error(`status "${key}" already mapped to "${tones.get(key)}" by another plugin`);
        tones.set(key, t);
      }
      for (const [c, map] of Object.entries(p.variants ?? {})) {
        for (const [v, ext] of Object.entries(map ?? {})) {
          if (BUILT_IN_VARIANTS[c]?.includes(v)) throw new Error(`${c} variant "${v}" is built in and cannot be redefined`);
          const key = `${c}:${v}`;
          if (variants.has(key)) throw new Error(`${key} already registered by another plugin`);
          variants.set(key, ext);
        }
      }
      for (const [c, d] of Object.entries(p.defaults ?? {})) defaults.set(c as ComponentName, { ...(defaults.get(c as ComponentName) ?? {}), ...d });
      for (const [lang, map] of Object.entries(p.strings ?? {})) {
        const base = lang.toLowerCase().split(/[-_]/)[0]!;
        const cur = strings.get(base) ?? {};
        for (const [k, v] of Object.entries(map)) {
          if (typeof v !== "string") continue;
          if (k in cur && cur[k] !== v) throw new Error(`string "${k}" (${base}) already overridden differently by another plugin`);
          cur[k] = v;
        }
        strings.set(base, cur);
      }
      for (const l of p.rtlLanguages ?? []) registerRtlLanguage(l);
      names.add(p.name);
      return reg;
    },
    plugins: () => [...names],
    tone: (status, fallback = "neutral") => (status ? tones.get(status.toUpperCase()) ?? fallback : fallback),
    variant: (c, n) => variants.get(`${c}:${n}`),
    defaults: (c) => defaults.get(c) ?? {},
    strings: (lang) => strings.get(lang.toLowerCase().split(/[-_]/)[0]!) ?? {},
  };
  return reg;
}
