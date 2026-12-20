/** Root entry: the framework-free pieces. React components live in `@kiorly/ui-components/react`. */
export * from "../core/index";
export { toWesternDigits, digitsOnly, installWesternDigits, westernLocale } from "../i18n/index";
export { createRegistry, BUILT_IN_VARIANTS, type Registry, type UiPlugin, type Tone, type ComponentName, type VariantExtension } from "../extensions/index";
export { cssVar, productAccent, type ProductId } from "../tokens/index";
export { createTranslate, registerStringPack, sharedStrings, sharedStringKeys, type StringKey, type StringMap, type Translate } from "../strings/index";
export { toast, createToastStore, defaultToastStore, type Toast, type ToastInput, type ToastStore, type ToastTone } from "../toast/store";
