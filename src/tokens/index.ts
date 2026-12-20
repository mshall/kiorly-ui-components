/** Typed access to the generated brand tokens. The values are generated from `tokens/tokens.json`; never edit `src/generated`. */
import theme from "../generated/theme";
export { theme, colorsFor, shadow } from "../generated/theme";
export type { KxTheme as Theme, KxScheme as Scheme, KxColors as Colors } from "../generated/theme";

/** `cssVar("primary")` -> `var(--kx-primary)`. Use in inline styles and CSS-in-JS so the value follows the active theme. */
export function cssVar(name: string, fallback?: string): string {
  return fallback ? `var(--kx-${name}, ${fallback})` : `var(--kx-${name})`;
}

export type ProductId = keyof typeof theme.products;

/** Product accent custom properties for one product. Presentation only. */
export function productAccent(product: ProductId, scheme: "light" | "dark" = "light") {
  const p = theme.products[product] as { graphic: string; text: string; dark: string; darkGraphic: string; soft: string; softDark: string };
  return scheme === "dark"
    ? { graphic: p.darkGraphic, text: p.dark, soft: p.softDark }
    : { graphic: p.graphic, text: p.text, soft: p.soft };
}
