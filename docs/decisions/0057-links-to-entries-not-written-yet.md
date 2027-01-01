# 0057 - A link to an entry not written yet is plain text until that entry exists

Status: Accepted · 2026-12-30 · Owner request. Builds on [0037](0037-line-breaks-in-entries.md) (the plugin for journal
entries) and [0021](0021-publishing-goes-live.md) (a publish waits for Test).

**Context.** The owner links to entries he means to write, such as `[therapy](/therapy)`, as reminders, and wants them
kept. The smoke test rightly fails on a link that answers 404, so those publishes were stuck, and two new entries that
link to each other would each have waited for the other.

**Decision.**

- In a journal entry, a Markdown link to `/<slug>` or `/it/<slug>` (with or without `#…` or `?…`) that has no entry or
  page in the content this build reads is drawn as its words, with no link. The file is never changed. On the first
  build where the entry exists the link is a link (`src/lib/waiting-links.ts`, run before the line-break plugin).
- **Only an address that could be an entry's waits.** A reserved slug (`/now`, `/photos`, `/cv` …), a capital letter, a
  trailing slash, a second folder, a file, a full `https://philglov.es/…` address or raw `<a>` HTML stays a link. The
  smoke test is unchanged and still fails when one of those is broken. The standalone pages keep every link.
- **The build prints each one**: `Waiting link in en/malta.md: /therapy has no page yet, so it is plain text`. A mistyped
  slug looks the same as an entry not written yet, so this line is the only place it shows.
- **A link with neither `https://` nor `/`**, such as `philglov.es/therapy`, is printed as `Broken link in …`. It is a
  warning, not a failure: `en/malta.md` on `main` has four until its correction merges, and a failure would hold every
  other publish until then.
- **Every build renders every entry again.** Astro keeps rendered entries in `node_modules/.astro`, which CI restores,
  and reuses one while its own file and the config are unchanged. A link depends on another file, so it would have
  stayed plain text. The integration puts the time in the processor's options, which Astro compares; it then says
  "Astro config changed" and renders all. Resized photos are cached separately and are still reused.

**Rejected.** Leaving the links out of the smoke test (visitors would reach a 404). Rewriting the file on publish (it is
the owner's text, and the reminder). A visible mark on a waiting link (not asked for).

## Tests

`tests/unit/waiting-links.test.ts`: which addresses wait, the words kept with their emphasis and line breaks, what is
printed, the standalone pages, and the fixture entry `one-roll` in the test build.
