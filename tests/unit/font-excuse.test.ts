/**
 * When a skipped optional font face is excused in the QA suites (tests/e2e/qa/font-excuse.ts, decision 0053).
 * WebKit gives no `responseStatus`, so there the test's own record of the responses decides.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { optionalFaceExcused, type FontTiming } from "../e2e/qa/font-excuse.ts";

const ITALIC = "http://127.0.0.1:8787/_assets/fonts/crimson-pro-italic.woff2";
const ROMAN = "http://127.0.0.1:8787/_assets/fonts/crimson-pro.woff2";
const webkit: FontTiming[] = [{ name: ROMAN }, { name: ITALIC }];

test("WebKit: excused when the record shows the italic file answered 200", () => {
  assert.equal(
    optionalFaceExcused(
      true,
      webkit,
      new Map([
        [ROMAN, 200],
        [ITALIC, 200],
      ]),
    ),
    true,
  );
});

test("WebKit: excused when the record shows the italic file answered 304 from the cache", () => {
  assert.equal(optionalFaceExcused(true, webkit, new Map([[ITALIC, 304]])), true);
});

test("WebKit: red when the record shows the italic file answered 404", () => {
  assert.equal(
    optionalFaceExcused(
      true,
      webkit,
      new Map([
        [ROMAN, 200],
        [ITALIC, 404],
      ]),
    ),
    false,
  );
});

test("WebKit: red when the italic request failed (0 in the record)", () => {
  assert.equal(optionalFaceExcused(true, webkit, new Map([[ITALIC, 0]])), false);
});

test("WebKit: red with no record of the italic file", () => {
  assert.equal(optionalFaceExcused(true, webkit, new Map([[ROMAN, 200]])), false);
  assert.equal(optionalFaceExcused(true, [], new Map()), false);
});

test("with responseStatus (Chromium, Firefox) the page's timing decides, as before", () => {
  const ok: FontTiming[] = [{ name: ITALIC, responseStatus: 200 }];
  const notFound: FontTiming[] = [{ name: ITALIC, responseStatus: 404 }];
  assert.equal(optionalFaceExcused(true, ok, new Map()), true);
  assert.equal(optionalFaceExcused(true, notFound, new Map([[ITALIC, 200]])), false);
  // The roman face is judged by the roman file only.
  assert.equal(optionalFaceExcused(false, [{ name: ROMAN, responseStatus: 404 }, ...ok], new Map()), false);
});
