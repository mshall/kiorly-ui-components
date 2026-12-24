// Gallery sections that are screenshotted (one baseline per section x direction x theme x viewport) and checked by name in the axe spec.
// Add a new section here AND in gallery/main.tsx, then run the manual `visual-update-baselines` workflow on the PR branch and review the PNG diff.
export const SECTIONS = ["buttons", "pills", "states", "fields", "slots", "tabs", "table", "combobox", "signin"] as const;
