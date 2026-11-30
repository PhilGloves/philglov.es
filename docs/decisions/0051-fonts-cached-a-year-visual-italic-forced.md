# 0051 - Font files cached for a year; the visual suite forces the real italic

Status: Accepted · 2026-11-30 · owner request. Corrects the italic reasoning of [0025](0025-one-page-head.md); builds on
[0015](0015-one-typeface-crimson-pro.md) and [0022](0022-qa-matrix.md).

**Context.** `pnpm test:visual` failed on a clean `main` on the entry page (`/lisbona`), at different widths and themes
from run to run. The differing pixels were the italic words and what follows them on the line; the bold only moved
along. Reproduced on Windows, then measured with Chromium on the local Worker:

- The italic face is `font-display: optional` and not preloaded (0025, 0042). Chromium draws such a face only if the file
  is at hand at the first paint. One that arrives later is never swapped in for that page, so no wait in a test can
  bring it back. The fallback it draws is upright Palatino (`font-synthesis: none`, and the fallback faces are the
  upright ones).
- The font files were served with Cloudflare's default `Cache-Control: public, max-age=0, must-revalidate`, on
  philglov.es too. Every page view therefore asked for the italic again (a 304) and painted before the answer: 0 real
  italics in more than 40 repeat visits to `/lisbona`. With the files cacheable, 18 of 20.
- So whether a screenshot had the italic was a race: an idle machine drew the fallback, a busy one sometimes the real
  italic. The committed entry baselines held both (7 fallback, `entry-dark-1024` real). The test's warm-up visit, meant
  to make every screenshot a returning visitor's, did nothing, because the file was revalidated anyway.

**Decision.**

- **The two font files are cached for a year.** `dist/_headers` gives `/_assets/fonts/crimson-pro.woff2` and
  `/_assets/fonts/crimson-pro-italic.woff2` each `Cache-Control: public, max-age=31536000, immutable` (`FONT_CACHE` in
  `worker/src/headers.ts`, one rule per `.woff2` written by `scripts/postbuild.ts`). The assets are served without the
  Worker, so `_headers` is the simplest place, and `wrangler dev` applies it too. What a visitor sees now: a first visit
  usually shows the fallback italic, later page views the real italic from the cache. The italic is still not
  preloaded (owner decision).
- **A changed font file gets a new file name.** The names carry no version, and a browser keeps a file for a year
  without asking. `tests/unit/fonts.test.ts` pins each file's SHA-256 to its name and fails on any change, naming the
  rule. A new name means changing the `src` in `site.css`, the preload in `BaseLayout.astro`, the file list in
  `fonts.test.ts`, `build-output.test.ts`, `scripts/build-fonts.py` and `scripts/build-watermark.py`.
- **The visual suite forces the real italic.** After each page load, `drawOptionalFaces()` in
  `tests/e2e/qa/visual.spec.ts` reads every `optional` `@font-face` of the stylesheet, fetches its file and adds the
  same face again with `document.fonts.add()`. A face added from script is drawn as soon as it loads, so every
  screenshot shows the real italic whatever the timing (20 of 20 in the probe). This is deliberate: the baselines show
  the page as designed and as a returning visitor sees it, not the first visit's fallback. A first visit's fallback is
  not checked by any screenshot. The warm-up visit is gone. The 7 entry baselines that had the fallback are
  regenerated; nothing else changed.

**Rejected.** Waiting for `document.fonts.ready` or for the italic to load before the screenshot (it loads, but the page
never draws it). Blocking the italic in the test so every screenshot shows the fallback (deterministic, but the suite
would never check the italic again). Preloading the italic (owner decision: not in this change).

**The visual suite in CI (not done; for the owner to decide).** It would need baselines made on Linux
(`visual-linux/`, the same Ubuntu image as CI, made from a CI run or a container, since text renders differently per
operating system), kept beside the Windows ones and regenerated in both places on every visual change. The suite takes
about 42 s locally for 16 tests; on the 4-CPU runner, after a build Test already makes, about 1 to 2 minutes would be
added to the full scope, none to the content scope.

## Tests

`tests/unit/build-output.test.ts` (both font files have the year-long `Cache-Control` in `dist/_headers`),
`tests/unit/fonts.test.ts` (each font file's hash is pinned to its name), `pnpm test:visual` (5 runs in a row, all
passed).
