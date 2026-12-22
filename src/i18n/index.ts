import en from "./en.json" with { type: "json" };
import it from "./it.json" with { type: "json" };
import { nowArchivePath } from "../lib/now.ts";

export type Locale = "en" | "it";
export type UiKey = keyof typeof en;

const strings: Record<Locale, Record<UiKey, string>> = { en, it };

/** Interface string in the given language. No UI text is hard-coded in templates. */
export function t(locale: Locale, key: UiKey): string {
  return strings[locale][key];
}

/** Interface string with {name} placeholders filled in. */
export function tf(locale: Locale, key: UiKey, values: Record<string, string | number>): string {
  return t(locale, key).replace(/\{(\w+)\}/g, (_, name: string) => String(values[name] ?? ""));
}

/**
 * Path of the same page in the other language: the switch only adds or
 * removes the /it prefix, except on the Now archive, whose address is a word of each language (decision 0055).
 * `path` has no trailing slash ("/" for home).
 */
export function twinPath(locale: Locale, path: string): string {
  if (path === nowArchivePath(locale)) return nowArchivePath(locale === "en" ? "it" : "en");
  if (locale === "en") return path === "/" ? "/it" : `/it${path}`;
  const rest = path.replace(/^\/it(?=\/|$)/, "");
  return rest === "" ? "/" : rest;
}
