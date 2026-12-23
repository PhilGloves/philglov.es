/** getStaticPaths helpers for the four dynamic routes (entries and pages, journal, photos), shared by en and it. */
import { getNow, getPages, getSeries, getSlots } from "./collections.ts";
import { otherLocale, pageCount, slugOf, type Locale } from "./entries.ts";

/** /<slug> and /it/<slug>: journal entries and standalone pages (about, now, rights, privacy). */
export async function slugPaths(locale: Locale) {
  const slots = await getSlots();
  const pages = (await getPages()).filter((p) => p.data.lang === locale);
  const twins = new Set((await getPages()).filter((p) => p.data.lang === otherLocale(locale)).map((p) => slugOf(p.id)));
  return [
    ...slots
      .filter((slot) => slot.versions[locale])
      .map((slot) => ({ params: { slug: slot.slug }, props: { kind: "entry" as const, item: slot } })),
    ...pages.map((page) => {
      const slug = slugOf(page.id);
      return { params: { slug }, props: { kind: "page" as const, slug, page, hasTwin: twins.has(slug) } };
    }),
  ];
}

/** /now/archive and /it/now/archivio, built only when there is a past version (decision 0055). */
export async function nowArchivePaths(locale: Locale) {
  const archive = locale === "en" ? "archive" : "archivio";
  return (await getNow(locale)).length > 1 ? [{ params: { archive } }] : [];
}

/** /journal, /journal/page/2 … */
export async function journalPaths() {
  const pages = pageCount((await getSlots()).length);
  return Array.from({ length: pages }, (_, i) => {
    const page = i + 1;
    return { params: { rest: page === 1 ? undefined : `page/${page}` }, props: { page } };
  });
}

/** /photos, /photos/<series>, /photos/<series>/<photo> */
export async function photoPaths() {
  const series = await getSeries();
  return [
    { params: { rest: undefined as string | undefined }, props: {} as { series?: string; photo?: string } },
    ...series.map((s) => ({
      params: { rest: s.slug },
      props: { series: s.slug } as { series?: string; photo?: string },
    })),
    ...series.flatMap((s) =>
      s.photos.map((p) => ({
        params: { rest: `${s.slug}/${p.id}` },
        props: { series: s.slug, photo: p.id } as { series?: string; photo?: string },
      })),
    ),
  ];
}
