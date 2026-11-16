import { create } from "zustand";
import { es } from "./es";
import { en } from "./en";
import { it } from "./it";

export type Language = "es" | "en" | "it";
export type TranslationKeys = typeof es;

const translations: Record<Language, TranslationKeys> = { es, en, it };

const LANGUAGE_KEY = "consientemente_language";

function readStoredLanguage(): Language {
  try {
    const stored = typeof localStorage !== "undefined" ? localStorage.getItem(LANGUAGE_KEY) : null;
    return stored && stored in translations ? (stored as Language) : "es";
  } catch {
    return "es";
  }
}

let currentLanguage: Language = readStoredLanguage();

/** Current language as React state: the root layout re-mounts the navigator when it changes. */
export const useLanguage = create<{ language: Language }>(() => ({ language: currentLanguage }));

export function setLanguage(lang: Language) {
  currentLanguage = lang;
  try {
    if (typeof localStorage !== "undefined") localStorage.setItem(LANGUAGE_KEY, lang);
  } catch {}
  useLanguage.setState({ language: lang });
}

export function getLanguage(): Language {
  return currentLanguage;
}

export function t(path: string, params?: Record<string, string | number>): string {
  const keys = path.split(".");
  let value: any = translations[currentLanguage];
  for (const key of keys) {
    value = value?.[key];
  }
  if (typeof value !== "string") return path;
  if (params) {
    return value.replace(/\{(\w+)\}/g, (_, k) => (params[k] != null ? String(params[k]) : `{${k}}`));
  }
  return value;
}

export function getAllTranslations(): TranslationKeys {
  return translations[currentLanguage];
}
