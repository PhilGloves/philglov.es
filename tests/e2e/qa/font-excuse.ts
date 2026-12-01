/**
 * May a font face that a browser reports as "error" be excused? Only an optional face (`font-display: optional`) that the
 * browser chose not to use, and only when every font file it could have come from was answered in this page load
 * (W-09, decision 0053). Kept apart from `lib.ts` so `tests/unit/font-excuse.test.ts` can check it without a browser.
 */

/** A font file as the page's own resource timing saw it. WebKit has no `responseStatus`, so it is undefined there. */
export interface FontTiming {
  name: string;
  responseStatus?: number;
}

/**
 * `italic` picks the files of that face (the italic file has "italic" in its name). Where the browser reports
 * `responseStatus` (Chromium, Firefox), the page's timing decides: every file 200. Where it does not (WebKit), the
 * test's own record of the responses decides (`record`: address to status, 0 for a request that failed): at least one
 * of the face's files is in it, and every one is 200, or 304 from the cache. A failed or missing response, or no
 * record at all, is never excused.
 */
export function optionalFaceExcused(italic: boolean, timings: FontTiming[], record: Map<string, number>): boolean {
  const mine = (url: string) => italic === /italic/.test(url);
  const files = timings.filter((e) => mine(e.name));
  if (files.length > 0 && files.every((e) => typeof e.responseStatus === "number"))
    return files.every((e) => e.responseStatus === 200);
  const answers = [...record].filter(([url]) => mine(url)).map(([, status]) => status);
  return answers.length > 0 && answers.every((status) => status === 200 || status === 304);
}
