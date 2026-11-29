# 0048 - A slim admin bar; /admin/write is writing mode

Owner request, 2026-11-29. Amends [0014](0014-design-system.md) (the admin bar) and [0047](0047-ink-outline-buttons-one-corner.md)
(`.admin-nav a` loses its corner with its border).

**Decision.**

- **Every admin page except /admin/write: one slim row.** The bar (`.admin-bar`) is no longer sticky: it scrolls away
  with the page. Its links (Comments, Reports, Write, with their counts) are plain words: no border, no fill, the
  admin's 20 px, weight 600, 24 px apart, each with a tap area of at least 44 px (`--touch`). The current page keeps `aria-current="page"`
  and is underlined, 2 px with a 0.3 em offset, so it is not told by colour. The 2 px line under the bar stays.
- **Phones lose the title.** Below the tablet tier (page container 40rem) "philglov.es admin" is hidden; from the
  tablet up it is back, with the same plain-word links.
- **One line at 390 px; it may wrap below that.** The request said the row must fit on one line at 320 px with
  two-digit counts. It does not: "Comments (12)" 126 px, "Reports (10)" 101 px and "Write" 48 px, two 24 px gaps and the
  16 px gutters need 355 px on Windows Chromium, and Linux Chromium draws the words a few percent wider (Android draws
  text the same way). Two other rows were tried and measured (no brackets with a 16 px gap; 18 px links); the owner
  kept the brackets, 20 px and the 24 px gap (2026-11-29), because /admin has one user, on a 390 px phone. Below that,
  or with longer counts, the links wrap onto a second row, cleanly: no sideways scroll, no overlap, every link inside
  the gutter and still 44 px tall. `tests/e2e/admin.spec.ts` requires one line at 390 px with single-digit counts and a
  clean wrap at 320, 360 and 390 px with two-digit counts. Measured on Windows, two-digit counts at 390 px are one line,
  ending at 340 px; the CI run reports the Linux figure in its log ("0048: two-digit counts at 390 px").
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
short to scroll back up). Dropping the brackets ("Comments 12") with a 16 px gap: one line from about 330 px, but the
owner preferred the counts as they were. 18 px links with a 16 px gap: smaller than the admin's text. Keeping the
title on a phone (the links are what is tapped). A fallback-font arrow from CSS `content` (0015).
