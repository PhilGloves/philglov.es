/**
 * The versions of the Now page (decision 0055): one file per date and language, src/content/now/{en,it}/YYYY-MM-DD.md.
 * The newest is the current Now; the older ones are the archive. Pure, tested in tests/unit/now.test.ts.
 */
import { pathFor, type Locale } from "./entries.ts";

/** "/now/archive" and "/it/now/archivio": the one page whose address differs between the languages. */
export const nowArchivePath = (locale: Locale): string =>
  pathFor(locale, locale === "en" ? "/now/archive" : "/now/archivio");

/** Newest first, by the date in the file name (the build checks that it is the file's date too). */
export const newestFirst = <V extends { id: string }>(versions: readonly V[]): V[] =>
  [...versions].sort((a, b) => b.id.localeCompare(a.id));

/** The past versions, newest first, each with the days it was current: from its date to the date of the next one. */
export function pastVersions<V extends { data: { date: Date } }>(
  versions: readonly V[],
): { version: V; from: Date; to: Date }[] {
  return versions
    .slice(1)
    .map((version, i) => ({ version, from: version.data.date, to: (versions[i] as V).data.date }));
}

/**
 * One version's HTML for the archive, where many stand on one page under a heading each: its ids, and what points at
 * them, get the version's date (two versions with a "Reading" heading or a footnote would share an id), and its
 * headings go down one level, under the dates.
 */
export function archivedHtml(html: string, date: string): string {
  return html
    .replace(/<[a-z][^>]*>/gi, (tag) =>
      tag
        .replace(/(\s(?:id|aria-describedby|aria-labelledby)=")([^"]+)"/g, `$1$2-${date}"`)
        .replace(/(\shref="#)([^"]+)"/g, `$1$2-${date}"`),
    )
    .replace(/<(\/?)h([2-5])(?=[\s>])/g, (_, close: string, level: string) => `<${close}h${Number(level) + 1}`);
}
