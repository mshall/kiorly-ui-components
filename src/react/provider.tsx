import { createContext, useContext, useMemo, type ReactNode } from "react";
import { createRegistry, type ComponentName, type Registry } from "../extensions";
import { directionFor, type Direction } from "../core";
import { createTranslate, type StringMap, type Translate } from "../strings";

export interface UiContextValue {
  /** Direction used by components that need to decide (e.g. which way a chevron points). Layout itself uses CSS logical properties and follows the document. */
  dir?: Direction;
  /** Language of the shared wording (`en`, `ar`, ...). Without a provider the document `lang` is used, then English. */
  lang?: string;
  strings?: StringMap;
  registry: Registry;
  /** Default props per component. Wins over plugin defaults, loses to props passed at the call site. */
  defaults: Partial<Record<ComponentName, Record<string, unknown>>>;
}

const fallback: UiContextValue = { registry: createRegistry(), defaults: {} };
const Ctx = createContext<UiContextValue>(fallback);

export interface KiorlyUIProviderProps {
  dir?: Direction;
  lang?: string;
  /** Layer 3 of the wording override order (product-wide). */
  strings?: StringMap;
  registry?: Registry;
  defaults?: UiContextValue["defaults"];
  children?: ReactNode;
}

/** Optional. Components work without it; the provider is where a product plugs in its registry, defaults and direction. Renders no DOM. */
export function KiorlyUIProvider({ dir, lang, strings, registry, defaults, children }: KiorlyUIProviderProps) {
  const value = useMemo<UiContextValue>(() => ({ dir: dir ?? (lang ? directionFor(lang) : undefined), lang, strings, registry: registry ?? fallback.registry, defaults: defaults ?? {} }), [dir, lang, strings, registry, defaults]);
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function useKiorlyUI(): UiContextValue {
  return useContext(Ctx);
}

/** Direction from the provider; `undefined` means "follow the document" (the CSS already does). */
export function useDirection(): Direction | undefined {
  return useContext(Ctx).dir;
}

/** Merge order: plugin defaults < provider defaults < props. Explicit `undefined` props do not override. */
export function useMergedProps<P extends object>(component: ComponentName, props: P): P {
  const { registry, defaults } = useContext(Ctx);
  const merged: Record<string, unknown> = { ...registry.defaults(component), ...(defaults[component] ?? {}) };
  for (const [k, v] of Object.entries(props)) if (v !== undefined) merged[k] = v;
  return merged as P;
}

/**
 * `t(key)` for the shared wording. Order (later wins): shared pack < plugin strings < provider `strings` < `local` (a component's own `strings` prop).
 * Language: provider `lang`, else the document's `lang`, else English.
 */
export function useStrings(local?: StringMap): Translate {
  const { lang, strings, registry } = useContext(Ctx);
  const l = lang ?? (typeof document !== "undefined" ? document.documentElement.lang : "") ?? "";
  const active = l || "en";
  return useMemo(() => createTranslate(active, registry.strings(active), strings, local), [active, registry, strings, local]);
}
