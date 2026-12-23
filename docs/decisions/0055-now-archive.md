# 0055 - Now in dated versions, its archive, and /admin/now

Status: Accepted · 2026-12-22 · owner request. Builds on [0021](0021-publishing-goes-live.md) (publishing goes live by
itself), [0035](0035-now-description.md) (Now starts with its text) and [0036](0036-one-publish-per-entry.md)
(one pull request at a time). Widens the publisher guard of 0021 and [0030](0030-security-audit.md); amends
[0048](0048-slim-admin-bar-writing-mode.md) (links at 18 px, 20 px apart: Linux and Android draw the words wider than Windows).

**Context.** Now was one page file per language, which only a commit from a laptop could change, and an update erased
what it said before.

**Decision.**

- **One file per version**: `src/content/now/{en,it}/YYYY-MM-DD.md`. The newest date is the current Now. `getPages()`
  hands it out as the page `now`, so `/now`, the home page's band, the sitemap and the structured data are what they
  were. The two existing files moved to `2026-11-20.md`, unchanged.
- **Both languages, always.** The content check fails, naming the missing file, when a date exists in one language only,
  and when a file's name is not the date in its front matter (the name decides the order, the date is what is shown).
- **The archive**, `/now/archive` and `/it/now/archivio`: every version but the current one, newest first, under the
  dates it was current (its own, and the next version's). With one version only, neither page is built and Now has no
  link to it. The two addresses differ, the one exception to "the same slug in both languages", at the owner's word:
  `twinPath()` knows the pair. On that page each version's ids get its date and its headings go down one level
  (`archivedHtml()`), or two versions with a footnote would share ids.
- **`/admin/now`**: both texts in one form, filled in from the newest files on `main`. "New now" writes today's two files
  (the day in Malta) and is refused when that date exists; "Fix current" changes the newest files, only the ones whose
  text changed. Both open one pull request that merges by itself, and only one may be open at a time (0036, the lock row
  is `src/content/now`). A form opened before the files changed on GitHub is refused. No drafts.
- **The description** is worked out from the owner's text: its first whole sentences up to 200 characters, without
  Markdown and headings (`summaryOf()`). That is what the two 2026-11-20 descriptions are, to the letter.
- **The publisher guard** also takes `src/content/now/(en|it)/YYYY-MM-DD.md`, added or modified, plain files only. No
  delete, no rename, nothing else under `src/content`. The fast scope takes the same paths: with the full matrix a
  Now update would always pass the 15 minutes after which "On their way" asks for attention. The content check, the
  page check and the smoke test run in both scopes.
- **One Enter in Now joins the lines**, as before: 0037 is for the journal only. The form says so.
- The text of a version of Now is the owner's, like an entry's: the long-dash test does not read it (a phone keyboard
  types long dashes, and the test would then fail every later pull request).

**Rejected.** A "past" flag in the front matter (the date already says it). One page per past version (not asked for).

## Tests

`tests/unit/now.test.ts` (newest is current, order and dates of the archive, a missing language, the description),
`tests/unit/publisher-guard.test.ts` (the two paths, and what is refused around them), `tests/unit/sitemap-urls.test.ts`,
`tests/worker/write.test.ts` ("/admin/now"), `tests/e2e/now.spec.ts` (the pages and the form, JavaScript on and off).
The empty fixture set has one version only and so no archive (`tests/site/smoke.spec.ts` follows every link).
