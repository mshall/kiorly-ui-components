// Framework-free KIORLY logo model. Geometry comes ONLY from generated.ts (parsed from the founder SVGs); this file picks colours.
// Rule (founder): per product, only the accent bars and the "ly" wordmark take the product accent. Everything else is fixed.
import { PRODUCT_IDS, REGISTRY, SHAPES, type KiorlyProductId } from "./generated";

export type KiorlyBrandProduct = KiorlyProductId;
export type KiorlyLogoTheme = "light" | "dark" | "auto";
export type KiorlyLogoVariant = "full" | "icon" | "badge" | "monochrome";
export type KiorlyLogoSize = "xs" | "sm" | "md" | "lg" | "xl" | number;
/** Rendered height in px for the full lockup / icon. The full lockup falls back to the icon below ICON_BELOW px (wordmark unreadable). */
export const SIZE_HEIGHT = { xs: 16, sm: 24, md: 32, lg: 48, xl: 72 } as const;
export const ICON_BELOW = 28;
export const CORAL = REGISTRY.brand.coral;

/** Brand config a private product supplies at runtime. Nothing product-specific is bundled here: a product that is not part of this package registers its own entry from its own (private) repository. */
export interface ProductBrandConfig { name: string; nameAr: string; label: string; accent: { light: string; dark: string } }
interface ProductEntry { name: string; nameAr: string; label: string | null; accent: { light: string; dark: string } }
const REGISTERED = new Map<string, ProductEntry>();
const HEX = /^#[0-9A-Fa-f]{6}$/;
const PRODUCT_SLUG = /^[a-z][a-z0-9-]{1,31}$/;
/** Extension point: register the brand of a product that lives outside this package (id, names, accent pair). Built-in product ids and aliases cannot be replaced. Returns the id. Presentation only. */
export function registerProductBrand(id: string, cfg: ProductBrandConfig): string {
  if (!PRODUCT_SLUG.test(id)) throw new Error("registerProductBrand: id must be a lowercase slug (2 to 32 characters: a-z, 0-9, hyphen)");
  if ((PRODUCT_IDS as readonly string[]).includes(id) || id in (REGISTRY.aliases as Record<string, string>)) throw new Error("registerProductBrand: built-in product ids and aliases cannot be replaced");
  for (const m of ["light", "dark"] as const) if (!HEX.test(cfg.accent[m])) throw new Error("registerProductBrand: accent must be #RRGGBB for light and dark");
  if (!cfg.name || !cfg.nameAr || !cfg.label) throw new Error("registerProductBrand: name, nameAr and label are required");
  REGISTERED.set(id, { name: cfg.name, nameAr: cfg.nameAr, label: cfg.label, accent: { light: cfg.accent.light, dark: cfg.accent.dark } });
  return id;
}
/** Built-in or registered entry for a resolved product id. */
export function productEntry(id: string): ProductEntry {
  return (REGISTRY.products as unknown as Record<string, ProductEntry>)[id] ?? REGISTERED.get(id) ?? (REGISTRY.products.core as unknown as ProductEntry);
}

export function resolveProduct(id?: string): KiorlyProductId {
  if (!id) return "core";
  const a = (REGISTRY.aliases as Record<string, string>)[id] ?? id;
  if ((PRODUCT_IDS as readonly string[]).includes(a) || REGISTERED.has(a)) return a as KiorlyProductId; // a registered id is typed as KiorlyProductId for the existing signatures
  return "core"; // unknown ids never reach colours: no arbitrary strings
}
export interface LogoColors { primary: string; wordmark: string; accent: string; coral: string }
export function colorsFor(product: KiorlyProductId, theme: "light" | "dark"): LogoColors {
  const p = productEntry(product);
  return { primary: REGISTRY.brand.indigo[theme], wordmark: REGISTRY.brand.wordmark[theme], accent: p.accent[theme], coral: CORAL };
}
export function labelFor(product: KiorlyProductId, lang: "en" | "ar" = "en"): string { const p = productEntry(product); return lang === "ar" ? p.nameAr : p.name; }

export type Shape = { tag: string; [k: string]: string };
export interface Piece { shape: Shape; role: "primary" | "accent" | "wordmark" | "coral"; kind: "fill" | "stroke" }
const WM = SHAPES.logo.wordmarkStroke;
/** Ordered drawable pieces; `role` says which colour applies, `kind` fill vs stroke. Order and attributes mirror the founder SVG. */
export function pieces(which: "logo" | "icon"): Piece[] {
  const S = SHAPES[which] as typeof SHAPES.logo;
  const out: Piece[] = [];
  for (const s of S.primaryBars) out.push({ shape: s as Shape, role: "primary", kind: "fill" });
  for (const s of S.accentBars) out.push({ shape: s as Shape, role: "accent", kind: "fill" });
  out.push({ shape: S.pulse as unknown as Shape, role: "coral", kind: "stroke" });
  if (which === "logo") {
    out.push({ shape: S.divider as unknown as Shape, role: "coral", kind: "stroke" });
    for (const s of S.kior) out.push({ shape: s as Shape, role: "wordmark", kind: "stroke" });
    out.push({ shape: S.dot as unknown as Shape, role: "coral", kind: "fill" });
    for (const s of S.ly) out.push({ shape: s as Shape, role: "accent", kind: "stroke" });
  }
  return out;
}
export const wordmarkStroke = WM;
export interface LogoModel { viewBox: string; width: number; height: number; which: "logo" | "icon"; badge: boolean; mono: boolean; pieces: Piece[]; colors: LogoColors; label: string }
export function buildLogo(o: { product?: string; theme: "light" | "dark"; variant?: KiorlyLogoVariant; size?: KiorlyLogoSize; lang?: "en" | "ar" }): LogoModel {
  const product = resolveProduct(o.product); const variant = o.variant ?? "full";
  const h = typeof o.size === "number" ? o.size : SIZE_HEIGHT[o.size ?? "md"];
  const which: "logo" | "icon" = variant === "full" && h >= ICON_BELOW ? "logo" : variant === "monochrome" && h >= ICON_BELOW ? "logo" : "icon";
  const vb = SHAPES[which].viewBox.split(" ").map(Number);
  const w = vb[2] ?? 0, vh = vb[3] ?? 1;
  return { viewBox: SHAPES[which].viewBox, width: (h * w) / vh, height: h, which, badge: variant === "badge", mono: variant === "monochrome", pieces: pieces(which), colors: colorsFor(product, o.theme), label: labelFor(product, o.lang) };
}
export const colorOf = (m: LogoModel, role: Piece["role"]) => (m.mono ? "currentColor" : m.colors[role]);
export const BADGE = { size: 80, rx: 18 } as const; // proposed launcher container for the icon (founder picks the final treatment)
