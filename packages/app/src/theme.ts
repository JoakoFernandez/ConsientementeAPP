import { useColorScheme, Platform } from "react-native";
import { useSettingsStore } from "./stores/settingsStore";

// Warm paper palette (terracotta accent, sage / ochre / clay / slate for states).
// Each state has a `*Light` tint and a `*Text` colour readable on that tint (≥4.5:1).
const light = {
  background: "#FAF6F0",
  surface: "#FFFFFF",
  surfaceMuted: "#F3ECE1",
  surfaceSoft: "#FBF8F3",

  primary: "#A35F3B",
  primaryDark: "#7E4729",
  primaryLight: "#E8D5C5",
  primarySoft: "#F6EAE0",
  /** Text and icons on a `primary` / `danger` / `success` fill. */
  onPrimary: "#FFFFFF",

  text: "#3E362E",
  textSecondary: "#7A6D5F",
  textMuted: "#8E806E",

  border: "#E8DFD3",
  borderStrong: "#D6C9B8",

  success: "#6F936B",
  successLight: "#E7EFE4",
  successText: "#4F6E4C",

  warning: "#C99A5A",
  warningLight: "#F6EDDC",
  warningText: "#87602A",

  danger: "#B5604F",
  dangerLight: "#F3E2DE",
  dangerText: "#93463A",

  info: "#7F92B3",
  infoLight: "#E6EAF2",
  infoText: "#4F6082",

  overlay: "rgba(62, 54, 46, 0.45)",
  shadow: "rgba(62, 54, 46, 0.14)",
};

export type ColorName = keyof typeof light;

// Same hues at night: dark warm paper, lighter accents so text keeps its contrast.
const dark: Record<ColorName, string> = {
  background: "#1A1714",
  surface: "#221E1A",
  surfaceMuted: "#2A2520",
  surfaceSoft: "#1E1B17",

  primary: "#D9926A",
  primaryDark: "#E8AD8A",
  primaryLight: "#4A3426",
  primarySoft: "#33261D",
  onPrimary: "#1A1714",

  text: "#EDE6DC",
  textSecondary: "#B5A898",
  textMuted: "#8E8172",

  border: "#342D27",
  borderStrong: "#4A4038",

  success: "#8FB08A",
  successLight: "#243026",
  successText: "#A9C9A3",

  warning: "#D4A86A",
  warningLight: "#352B1D",
  warningText: "#E2BE86",

  danger: "#D98473",
  dangerLight: "#3A2521",
  dangerText: "#EBA597",

  info: "#9AAACA",
  infoLight: "#232A36",
  infoText: "#B5C3DE",

  overlay: "rgba(0, 0, 0, 0.6)",
  shadow: "rgba(0, 0, 0, 0.5)",
};

export const palettes = { light, dark };

const NAMES = Object.keys(light) as ColorName[];

// On web (and the desktop shell) every colour is a CSS variable, so styles created once with
// StyleSheet.create follow light/dark mode without re-rendering (react-native-web passes `var(`
// through). Native has no CSS: it uses the light palette.
export const colors: Record<ColorName, string> =
  Platform.OS === "web" ? (Object.fromEntries(NAMES.map((n) => [n, `var(--c-${n})`])) as Record<ColorName, string>) : light;

function declarations(p: Record<ColorName, string>, scheme: "light" | "dark"): string {
  return `color-scheme: ${scheme}; ${NAMES.map((n) => `--c-${n}: ${p[n]};`).join(" ")}`;
}

/** Stylesheet defining the colour variables: system preference, overridable with `data-theme`. */
export function themeCss(): string {
  return [
    `:root { ${declarations(light, "light")} }`,
    `@media (prefers-color-scheme: dark) { :root:not([data-theme="light"]) { ${declarations(dark, "dark")} } }`,
    `:root[data-theme="dark"] { ${declarations(dark, "dark")} }`,
    `body { background: var(--c-background); color: var(--c-text); }`,
    `::selection { background: var(--c-primaryLight); color: var(--c-text); }`,
    `input, textarea { caret-color: var(--c-primary); }`,
    `input::placeholder, textarea::placeholder { color: var(--c-textMuted); opacity: 1; }`,
    `* { scrollbar-color: var(--c-borderStrong) transparent; }`,
    `:focus-visible { outline: 2px solid var(--c-primary); outline-offset: 2px; }`,
  ].join("\n");
}

/** Effective scheme: the Appearance setting, or the system's when set to "system". */
export function useScheme(): "light" | "dark" {
  const appearance = useSettingsStore((s) => s.appearance);
  const system = useColorScheme();
  if (appearance !== "system") return appearance;
  return system === "dark" ? "dark" : "light";
}

/**
 * Raw colour values for the current scheme, for the few props that cannot take a CSS variable
 * (SVG strokes such as ActivityIndicator, the status bar).
 */
export function useRawColors(): Record<ColorName, string> {
  return palettes[useScheme()];
}

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
};

export const radius = {
  sm: 6,
  md: 8,
  lg: 12,
  xl: 16,
};

/** Type scale: one display size per screen, weights 400-600 so hierarchy comes from size and colour. */
export const type = {
  display: { fontSize: 24, fontWeight: "600" as const, letterSpacing: -0.3 },
  title: { fontSize: 18, fontWeight: "600" as const },
  heading: { fontSize: 15, fontWeight: "600" as const },
  body: { fontSize: 15, fontWeight: "400" as const, lineHeight: 21 },
  small: { fontSize: 13, fontWeight: "400" as const, lineHeight: 18 },
  label: { fontSize: 12, fontWeight: "500" as const, letterSpacing: 0.2 },
};

/** Hairline frame used instead of drop shadows for cards, lists and inputs. */
export const hairline = { borderWidth: 1, borderColor: colors.border };

/** Kept for floating layers only (modals, toasts). */
export const floatingShadow = {
  shadowColor: "#000",
  shadowOpacity: 0.12,
  shadowRadius: 16,
  shadowOffset: { width: 0, height: 6 },
  elevation: 6,
};
