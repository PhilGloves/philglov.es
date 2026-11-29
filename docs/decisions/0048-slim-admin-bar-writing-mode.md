# 0048 - A slim admin bar; /admin/write is writing mode

Owner request, 2026-11-29. Amends [0014](0014-design-system.md) (the admin bar) and [0047](0047-ink-outline-buttons-one-corner.md)
(`.admin-nav a` loses its corner with its border).

**Decision.**

- **Every admin page except /admin/write: one slim row.** The bar (`.admin-bar`) is no longer sticky: it scrolls away
  with the page. Its links (Comments, Reports, Write, with their counts) are plain words: no border, no fill, the
  admin's 20 px, weight 600, 16 px apart, each with a tap area of at least 44 px (`--touch`). The current page keeps `aria-current="page"`
  and is underlined, 2 px with a 0.3 em offset, so it is not told by colour. The 2 px line under the bar stays.
- **Phones lose the title.** Below the tablet tier (page container 40rem) "philglov.es admin" is hidden; from the
  tablet up it is back, with the same plain-word links.
- **The counts have no brackets, and the gap is 16 px.** The request asked for "Comments (12)" and a 24 px gap. Measured
  at 320 px with two-digit counts ("Comments (12)" 126 px, "Reports (10)" 101 px, "Write" 48 px), that row needs
  355 px, so "Write" wrapped below about 356 px. The owner chose "Drop the brackets" (2026-11-29): "Comments 12",
  "Reports 10", 16 px apart. Measured: 111.4 + 86.9 + 47.6 px, plus two 16 px gaps and the 16 px gutter, end the row at
  294 px of 320. A count of zero is shown as before ("Comments 0"); with no counts the links are the bare words.
  `tests/e2e/admin.spec.ts` checks that the row is one line inside the gutter at 320 px with 12 comments and 10 reports.
- **/admin/write and every page under it (new entry, edit, drafts, result pages): no bar.** In its place one link back
  to `/admin` (`.admin-back`), "Admin", 18 px, `--muted`, underlined, a 44 px tap area, not sticky, no line under it,
  aligned with the form's column. It sits in the same `<nav aria-label="Admin">` landmark the bar had, so the page
  structure is unchanged. The layout picks it by `current: "write"`.
- **The arrow before "Admin" is the house inline SVG** (`.arr .arr--left`, the markup of `Arrow.astro`), `aria-hidden`,
  so the link's accessible name is just "Admin". This is the owner's choice ("Inline SVG is fine", 2026-11-29) over the
  request's CSS `content` arrow with empty alternative text, the way `.field-error` draws its mark: that would draw `←`
  from a system font, because Crimson Pro has no arrow glyphs, and [0015](0015-one-typeface-crimson-pro.md) rejected
  exactly that. The SVG gives the same result: seen, not read.
- **No JavaScript.** Both heads are markup and CSS; `write.js` and `moderation.js` are unchanged.
- **/styleguide** (Admin) shows both heads: the slim bar with two-digit counts above the moderation queue, the back
  link above the write form.

**Contrast**, measured by `scripts/contrast.ts`: the links are `--text` on `--bg` (17.77 / 15.46); the back link is
`--muted` on `--bg` (7.11 / 7.29, light / dark). Both are above 4.5:1. `.admin .muted` still turns muted text into
`--text` elsewhere on /admin; the back link sets its own colour.

**Rejected.** A sticky slim bar (it covers the text being written on a phone and is not needed: every admin page is
short to scroll back up). Keeping the brackets and the 24 px gap and letting the row wrap on the narrowest phones;
keeping the brackets with 18 px links and a 16 px gap (it fit too, but made the links smaller than the admin's text); a
smaller gap alone (8 px still needs 323 px). Keeping the title on a phone (the
links are what is tapped).
A fallback-font arrow from CSS `content` (0015).
