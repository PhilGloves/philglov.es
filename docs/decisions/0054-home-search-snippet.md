# 0054 - The home page's search snippet: the description, data-nosnippet, real spaces between lines

Status: Accepted · 2026-12-02 · owner request. Builds on [0025](0025-one-page-head.md) (the name in a `.sr-only` span in
the h1) and [0034](0034-owner-texts-portrait-icon.md) (the owner's texts).

**Context.** Google showed this under the home page's title: "22 Nov 2026 - Based in Msida, Malta.Writing in English
and Italian. Filippo GuantiWriting about me, my thoughts and the places in between. I ...". It ignored the meta
description, took a date from the journal list, and ran the words together. Astro drops whitespace between tags that
sit on separate lines, so two `<span class="caption-line">` (drawn as blocks by CSS) and the hidden name before the
statement had no space between them in the page's text. A reader that does not lay the page out, as a snippet does,
sees one word.

**Decision.**

- **The Italian description** (`homeDescription` in `src/i18n/it.json`) is the owner's sentence, "Il sito ufficiale
  di Filippo Guanti. Uno spazio per pensieri, fotografie e altro ancora." The English one is unchanged. The old
  sentence was in no other file: the meta description and `og:description` both come from that key.
- **`data-nosnippet`** on the two home pages only, on the hero (`.g.hero`) and on the Journal section (the latest
  entry, the earlier entries and the legend). Never on `<main>` or the whole page, and on no other page. html-validate
  accepts it (a `data-` attribute).
- **A real space wherever CSS sets two pieces side by side**: a `{" "}` (or a space on the same line, where Prettier
  joins them) between siblings in a block, flex or grid container, where a whitespace-only text renders nothing; or a
  space inside the `.sr-only` span, where it cannot show. The pages look the same: the visual suite passes with no
  baseline changed. Places: the hero's caption lines and the name before the statement; the header's name and domain;
  the marker legend; the latest entry's number, date and marker; the marker's hidden label; the minutes column; the
  language label; the photo caption and its link; previous/next on entries and photos; the journal pager; the theme
  toggle's two hidden labels; and the same markup in `/styleguide`. No `<br>`.
- **Not changed:** an arrow drawn as an inline SVG between two codes ("IT→EN") reads "ITEN" as text; a space there
  would show, so it stays. The marker is `aria-hidden` and its spoken label follows it.

**Rejected.** `<br>` between the caption lines (the owner ruled it out for the home and journal lists). `data-nosnippet`
on `<main>` (Google would have no text of the page to use at all).

## Tests

`tests/e2e/home-snippet.spec.ts`: the meta and Open Graph descriptions in both languages; `data-nosnippet` on exactly
the hero and the Journal section of `/` and `/it`, and on nothing in the journal, About, an entry or a photo page;
the hero's text reads "Malta. Writing" / "Filippo Guanti Writing" (and the Italian); and on the home, journal, entry
and photo pages no two pieces set side by side meet without a space. `tests/e2e/page-head.spec.ts` expects the spaced
caption lines.
