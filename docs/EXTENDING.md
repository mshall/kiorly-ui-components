# Extending

The rule: **a product extends this library; it never forks or copies it.** If you need more flexibility than the points below, ask for a new extension point (section 9). Everything here is additive and covered by the public-API gate.

Pick the lightest point that does the job, in this order: 1 theme, 2 variants, 3 slots, 4 `asChild` / render, 5 plugin registry, 6 headless primitives, 7 new component upstream.

## 1. Theme overrides (CSS only, no JavaScript)

Everything reads `--kx-*` semantic tokens. Override them at any scope, in an ordinary unlayered rule, which beats the library's `@layer kiorly-ui` without `!important`:

```css
/* brand a region, or the whole app */
.checkout-page { --kx-primary: #0b5d4e; --kx-on-primary: #fff; }

/* per product accent: presentation only, never severity or status */
<html data-kiorly-product="clinic" data-theme="auto" dir="rtl" lang="ar">
```

Per-component hooks (`--kui-*`) cover the properties products ask for most. They are public API:

| Component | Override points |
|---|---|
| Button | `--kui-button-bg`, `--kui-button-fg`, `--kui-button-border`, `--kui-button-bg-hover`, `--kui-button-radius`, `--kui-button-min-height`, `--kui-button-padding-inline` |
| StatusPill | `--kui-pill-bg`, `--kui-pill-fg`, `--kui-pill-dot` |
| EmptyState / ErrorState | `--kui-state-padding` |
| TextField | `--kui-field-radius` |

If you change a colour token or hook, check the pairs the components use (listed in this repo's `scripts/check-contrast.mjs`): text needs 4.5:1, borders and focus rings 3:1, in light and dark.

## 2. Variants

Variants are data attributes, so a product adds one with CSS and, optionally, a registry entry:

```ts
import { createRegistry } from "@kiorly/ui-components/extensions";

export const registry = createRegistry().use({
  name: "clinic.appointments",
  variants: { Button: { pulse: { className: "clinic-pulse", attrs: { "data-emphasis": "high" } } } },
});
```
```css
.kui-button[data-variant="pulse"] { --kui-button-bg: var(--kx-accent); --kui-button-fg: var(--kx-text); }
```
```tsx
<Button variant="pulse">Start visit</Button>
```
Built-in variants cannot be redefined or removed by a plugin (registration throws).

## 3. Slots

Every component exposes the parts that products legitimately change as props, named for the part, plus `classNames` for per-part styling:

```tsx
<Button startIcon={<PlusIcon />} spinner={<MyPulseLoader />} classNames={{ label: "truncate" }} loading loadingLabel={t("saving")}>
  {t("save")}
</Button>
<EmptyState icon={<Illustration />} title={t("noVisits")} description={t("noVisitsHint")} action={<Button asChild><Link to="/book">{t("book")}</Link></Button>} />
<TextField startAdornment={<SearchIcon />} endAdornment={<ClearButton />} label={t("search")} />
```
Icons and illustrations are always product-supplied (the library ships no icon set and no copy). Decorative slots are `aria-hidden`.

## 4. `asChild` and render composition

`Button` and `StatusPill` accept `asChild`: the single child element is rendered with the component's props merged in (class names concatenate, handlers of both run child first, refs merge). Use it for router links, framework `<Link>`, or an `<a download>`:

```tsx
<Button asChild variant="outline"><a href={url} download>{t("download")}</a></Button>
```
In `asChild` mode icons and the loading state are not injected (you own the element's content).

## 5. Plugin registry and provider

The registry is the one place a product teaches the library about its own domain. A plugin may add, and only add:

| Field | Effect |
|---|---|
| `statusTones` | product status code -> tone, so `<StatusPill status="NO_SHOW">` is danger everywhere in that product |
| `variants` | extra variant names per component (section 2) |
| `defaults` | default props per component (`Button: { size: "lg" }`) |
| `rtlLanguages` | extra right-to-left language codes |

Rules enforced at registration (it throws): plugin names are namespaced and unique (`clinic.appointments`); a built-in variant cannot be redefined; a status code cannot be mapped to two different tones by two plugins.

```tsx
import { KiorlyUIProvider } from "@kiorly/ui-components/react";

<KiorlyUIProvider registry={registry} dir={isRtl ? "rtl" : "ltr"} defaults={{ TextField: { requiredMark: "*" } }}>
  <App />
</KiorlyUIProvider>
```
Prop precedence: plugin defaults < provider defaults < props at the call site. The provider renders no DOM and is optional: every component works without it.

Status label text always comes from the product (`<StatusPill status={s}>{t(\`status.${s}\`)}</StatusPill>`), never from the library.

## 6. Headless primitives (a different look, same behaviour)

When a product needs markup the styled components cannot give, it builds on the primitives instead of copying a component:

```tsx
import { useField, Slot } from "@kiorly/ui-components/headless";

function MyFancyField({ label, error, ...input }) {
  const f = useField({ hasError: !!error, required: input.required });
  return (
    <div>
      <label {...f.labelProps}>{label}</label>
      <MyInput {...f.controlProps} {...input} />
      {error && <p {...f.errorProps}>{error}</p>}
    </div>
  );
}
```
`useField` is the single place `aria-describedby`, `aria-invalid`, `aria-required` and ids are decided. `useControllableState` gives the controlled/uncontrolled contract every input needs.

## 1b. Colour overrides that stay accessible
Layout and look overrides use the `--kui-*` points above. To change a brand-wide colour token (text-muted, link, focus, primary hover, ...), commit a `kiorly-theme.json` override map (hex values only); `consumer-check.mjs` verifies it against the full contrast matrix. Product accents are not overridden here: they come from the brand registry, derived and gated (docs/COLOUR-SYSTEM.md).

## 6b. Overlays, pickers and patterns (0.2.0)

- `Dialog` / `Sheet` use the native `<dialog>` element: the platform gives the focus trap, inert background, Escape and focus return. You own the state (`open`, `onOpenChange`); `dismissible={false}` for a step that must be finished; slots `footer`, `closeLabel`; `side="start" | "end" | "bottom"` for sheets (logical edges).
- `SelectField` is a styled native `<select>` with the same label / description / error wiring as `TextField`. If a design needs a custom listbox, build it on `useField` instead of replacing this.
- `SlotPicker` takes already-formatted groups and labels (the product owns timezone, calendar and wording), exposes one tab stop and RTL-aware arrow keys.
- `SignInShell` renders the order and visibility the server decides (passport button, separator, e-mail form); labels, the error-code-to-words map (`errorText`) and the second-step form (`localSlot`) are the product's.
- `AppShell` gives the landmarks and skip link; the product supplies the navigation, header and the rail state (`useRail` from `/shell` persists it).
- Static pages: link `static/kiorly-tokens.css`, `kiorly-ui.css`, `kiorly-cards.css`, `kiorly-paper.css` and `kiorly-shell.css`, and load `kiorly-cards.js` / `kiorly-shell.js` as module scripts (no inline script, CSP safe). No build step is required on the consumer side.

## 6c. Primitives added in 0.7.0 and later

- `Tabs` takes `items` (`id`, `label`, `panel`, `disabled`, `startIcon`, `endAddon`) and the accessible name of the list (`label`). Extension points: `classNames` (`root`, `list`, `tab`, `panel`), `className`, the item slots, `activation="manual"` for tabs that load data, `keepMounted` to keep drafts alive, `orientation="vertical"`, `--kui-tabs-indicator` for the selected colour, and the registry default name `Tabs`. For a different look build on `getRovingTarget` from `/headless` (pure: key, current index, disabled flags, orientation, rtl) instead of copying the component. Tab order follows the DOM; arrow keys follow `dir` (prop, provider, then the document).

- `Table` is headless-first: you pass `columns` (`header`, `cell`, `sortable`, `sortValue`, `rowHeader`, `numeric`, `align`, `width`), `rows` and `getRowId`; the caption is the accessible name. Sorting: `sortMode="client"` (default, uses each column's `sortValue`; text is locale and number aware, empty values last) or `"manual"` for server-side sorting (`sort` and `onSortChange` drive `aria-sort` only; the cycle is ascending, descending, none). Selection (`selection`, `selectedIds`, `onSelectionChange`, `isRowSelectable`) needs `selectAllLabel` and `selectRowLabel` from the product (no built-in words). Slots: `empty`, `error`, `loading` with `loadingContent` / `loadingLabel` (compose `EmptyState` / `ErrorState` / `LoadingState`). Looks: `density`, `stickyHeader`, `--kui-table-cell-padding-block`, `--kui-table-cell-padding-inline`, `--kui-table-max-height`, `--kui-table-radius`, `--kui-table-indicator`, `classNames` (`root`, `table`, `caption`, `head`, `headerCell`, `sortButton`, `body`, `row`, `cell`, `selectCell`, `state`), `rowProps` per row. Pagination, filters and column menus are composed around it. **Windowing extension point:** render only the visible rows and pass `virtual={{ rowCount, offset, paddingStart, paddingEnd }}`; the Table adds `aria-rowcount`, `aria-rowindex` and the spacers, and a virtualizer of your choice (or TanStack) lives in the product or a later optional entry, never as a dependency of this package. The global `html[data-density="compact"]` rule in `shell.css` also tightens `td`/`th` padding when that stylesheet is loaded.

- `Combobox` is the searchable sibling of `SelectField` (keep `SelectField` for short fixed lists: the platform picker is better on phones). It owns the keyboard and ARIA; you own the data and the words. `options` are `{ value, label, description?, disabled?, group? }`; `value` / `defaultValue` / `onValueChange(value, option)`; `inputValue` / `onInputChange` for the typed text. Wording props (all optional, none built in): `clearLabel` (no clear button without it), `emptyLabel` or `emptyContent`, `loadingLabel`, `resultsLabel(count)`. **Async options:** pass `filter={false}`, fetch in `onInputChange` (debounce in the product), set `loading` while waiting and pass the new `options`; the chosen label survives a new result set. Large lists: pass only the matching page of options (windowing belongs to the caller). Extension points: `filter` (function), `renderOption(option, { active, chosen, disabled })`, `classNames` (`root`, `label`, `control`, `input`, `clear`, `chevron`, `popup`, `list`, `group`, `groupLabel`, `option`, `status`), `--kui-combobox-max-height`, `--kui-combobox-radius`, `name` for native forms, registry default name `Combobox`. The popup opens below the field (no collision flipping yet; use `--kui-combobox-max-height` near the viewport bottom). A patient picker is a `Combobox` plus an identity-confirmation step in the product, never a fork.

## 11. Shared wording (string packs) and the override order

Wording that is identical in every product lives ONCE in `src/strings/packs.ts` (English and Arabic; French and Spanish are opt-in, see section 11a; keys such as `common.close`, `status.PAID`, `signIn.error.RATE_LIMITED`, `deploy.title`, `file.error.tooLarge`). Components read it through `useStrings()`; the language comes from `KiorlyUIProvider lang`, else the document `lang`, else English. A language without a pack falls back to English per key; add one with `registerStringPack("fr", {...})`.

Override order, later wins:
1. shared pack for the language (English fills any gap)
2. plugin `strings`: `createRegistry().use({ name: "clinic.words", strings: { ar: { "common.save": "..." } } })`. Two plugins giving different text for the same key and language throw.
3. provider `strings`: `<KiorlyUIProvider lang="ar" strings={{ ... }}>` for one app.
4. the component's own `strings` prop (or an explicit label prop such as `closeLabel`, `title`) for one place.

Rules:
- Put a word in the pack only if it means the same thing in every product. Domain words (appointment, prescription, test) stay in the product's locale files and are passed as props; components that need them take a `strings` prop with the shared pack as default.
- Never fork a component to change a word: override the key.
- Keys are public API. Add freely; renaming or removing is a MAJOR change. A test requires Arabic to cover exactly the English keys.
- Products must not re-declare a shared key with identical text: `scripts/consumer-check.mjs` fails on a locale file (`en.json`, `ar.json`) that does. Different text is an override and is allowed (prefer the provider `strings` map so the intent is explicit).
- Interpolation uses `{name}` placeholders.

## 11a. French and Spanish (opt-in, UNREVIEWED)

`fr` and `es` packs exist with exactly the English keys, but they are NOT in the default packs: a product that does nothing sees English for those languages, as before. Direction stays LTR; Arabic, RTL, Western digits, clinical left/right and imaging orientation are untouched. The packs have no plural keys (a future plural key must be added to en, ar, fr and es together; the parity test fails otherwise).

Opt in (once, at app start, before rendering):
1. Upgrade to `@kiorly/ui-components` 0.6.0 or later.
2. `import { optInLocale } from "@kiorly/ui-components/strings"; optInLocale("fr", { allowUnreviewed: true });` (same for `"es"`). Without `allowUnreviewed` nothing is registered, because no key is `APPROVED` yet. Setting the flag is the product's recorded decision to show unreviewed machine drafts; keep that in the product's own review notes.
3. Set `lang="fr"` or `"es"` on `KiorlyUIProvider` (or the document `lang`). Overrides (plugin, provider, component `strings`) work as in section 11.

How to consume the manifest (`review-status.json`, importable as `@kiorly/ui-components/review-status.json`, or `reviewManifest`):
- Each entry is `{ locale, group, status, reviewer, gated, translation, keys }`. `status` is `UNREVIEWED` or `APPROVED`; `reviewer` is `PENDING_ASSIGNMENT` until a named human is recorded; `translation` is `MACHINE_DRAFT` or `EN_FALLBACK`.
- `gated: true` groups (sign-in security errors, the identity-verification hint, the unsaved-changes warning) carry clinical, security or legal meaning. Their fr and es text is the English text, and `shippablePack` and `optInLocale` never include them. They stay that way until a native speaker AND the relevant professional have reviewed a translation; the reviewer then updates the pack, the manifest status and the tests together in one PR. Never ship a gated key as a translation without that record.
- `reviewStatusOf("fr", "common.save")` answers per key; `shippablePack("fr", { allowUnreviewed })` returns what may be shown. A product CI step can fail a release when a screen for a regulated flow uses a key whose status is not `APPROVED`.
- Wording that is clinical, consent or legal for a product's own domain stays in that product's locale files with its own review; this pack covers only neutral shared UI words.

## 7. Right to left, Arabic and numerals (required of every extension)

An extension, plugin CSS or product component built on this library must keep these true:
- Logical CSS only (`margin-inline-start`, `inset-inline-end`, `text-align: start`); no `left` / `right`.
- Direction-bearing icons (arrows, chevrons) carry `data-flip-rtl`; symmetrical icons do not.
- Numbers, phone, e-mail, codes and URLs stay left to right inside RTL text: use `direction="ltr"` on fields or `dir="ltr"` / `unicode-bidi: plaintext` on spans.
- No user-facing words in code. Arabic and English both come from the product's locale files, including `loadingLabel`, `requiredMark`, titles and descriptions.
- Digits are Western (0-9): call `installWesternDigits()` at the app entry and normalise typed digits with `toWesternDigits`.
- Every state has visible text, not colour alone, and keeps a 44px target.

## 8. Accessibility contract for extensions

Add your variants and plugin entries to the product's own tests with axe in LTR and RTL, light and dark (copy the pattern in `test/a11y/a11y.test.tsx`). Do not remove the visible focus ring (`:focus-visible` uses `--kx-focus`). Do not set `tabindex` greater than 0. Icon-only buttons need `aria-label`.

## 9. What you must not do, and how to ask for more

Do not copy a component file into a product, patch `dist/`, deep-import from `src/` or `dist/`, add `!important` to beat the layer, or redefine a built-in variant. `consumer-check` flags byte-identical copies in CI.

To request a new extension point or component: open an issue or PR on this repository titled `request: <component> <need>` with (a) the products and files that need it, (b) the proposed prop or slot, (c) the RTL and a11y behaviour. A new slot, variant, override point or plugin field is a MINOR; a new component needs the same gates as the first five (unit tests, axe matrix, contrast pairs, snapshot, docs). Send a mailbox FYI (Clinic `_docs/agent-mailbox/`) when a public export changes, so consumers can adopt it.

## 10. Writing a new component here

1. Search first: this repo, then the other Kiorly repos (`AUDIT.md`). If two places need it, it belongs here; if one place needs it, keep it there until a second appears.
2. Headless behaviour in `src/headless` if it has any; markup in `src/react/<Name>.tsx`; CSS in `src/styles/components.css` inside `@layer kiorly-ui`, tokens and logical properties only, hooks as `--kui-<component>-*`.
3. No copy, no icons, no network. Props named per section 7 of `ARCHITECTURE.md`; slots for parts; `classNames`; `asChild` when it renders an interactive element.
4. Tests: behaviour in `test/components.test.tsx`, add it to the axe gallery, add any new colour pair to `scripts/check-contrast.mjs`.
5. `npm run build && npm run api:update`, add a CHANGELOG line, run `npm run verify`.
