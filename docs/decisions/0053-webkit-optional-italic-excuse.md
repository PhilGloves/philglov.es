# 0053 - In WebKit, a skipped optional italic is judged by the test's own record of the responses

Status: Accepted · 2026-12-01 · owner request. Amends W-09 of [0022](0022-qa-matrix.md) ("Round 3").

**Context.** The italic face is `font-display: optional`. A browser that does not wait for it reports the face as
"error" although its file came with a 200. W-09 excuses such a face only when every file it could have come from
was answered 200, and read that from the page's resource timing, `responseStatus`. WebKit has no `responseStatus`
(checked: Chromium and Firefox have it, WebKit does not), so in WebKit the excuse could never apply. Whether WebKit
skips the italic depends on timing: the WebKit smoke test passed six times on the branch of 0052 and failed once on
`main` (run 46618904366, "font failed: Crimson Pro italic 300 400" on `/lisbona`).

**Decision.** `watch()` in `tests/e2e/qa/lib.ts` keeps a record of the font files of the page loaded last: address to
the status the test saw (0 for a failed request), cleared when a new document is requested. `settle()` asks
`optionalFaceExcused()` (`tests/e2e/qa/font-excuse.ts`): where the browser gives `responseStatus`, the page's timing
decides as before; where it does not, the record decides. The face is excused only if the record holds at least one of
its files and every one was answered 200, or 304 from the cache. A 404, a failed request, or no record at all is still
red. Nothing else changes: the Fallback faces, the images and the other problems `watch` records are as before.

**Rejected.** Retrying the test, or dropping the font check in WebKit (both would hide a real missing font).

## Tests

`tests/unit/font-excuse.test.ts`: excused with a 200 and with a 304; red with a 404, a failed request, and no record;
with `responseStatus` the timing decides as before.
