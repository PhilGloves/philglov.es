/**
 * QA suite 3: visual regression (project `visual`, `pnpm test:visual`). Full-page screenshots of representative pages
 * at the four design widths in both themes, against baselines in tests/e2e/__screenshots__/visual-<os>/.
 * Fonts render differently per operating system, so a baseline is made and checked on the same one:
 * on Windows run `pnpm test:visual --update-snapshots`; the Linux set, which Test checks, comes only from the workflow
 * "Update visual baselines" (decision 0052). LOOK at the images, and only then commit them.
 * Also: no horizontal scroll at 320 px and at 200 % zoom on every page is asserted by matrix.spec.ts.
 */
import { expect, test, type Page } from "@playwright/test";
import { settle, watch } from "./lib.ts";

const PAGES = [
  ["home", "/"],
  ["home-it", "/it"],
  ["journal", "/journal"],
  ["entry", "/lisbona"],
  ["photos", "/photos/lisbon"],
  ["photo", "/photos/lisbon/tram-28"],
  ["about", "/about"],
  ["not-found", "/no-such-page"],
] as const;

/**
 * Draw every image, then wait for each one (not for a time). A lazy image below the fold only starts loading once layout
 * has put it near the viewport, which can be after the page looks idle; leaving the page then cancels the request
 * (`net::ERR_ABORTED`). Setting `loading` to eager starts every request now, and the promise below resolves when each image
 * has loaded or failed, so nothing is in flight when the test navigates, resizes or takes the screenshot.
 */
async function loadEveryImage(page: Page): Promise<void> {
  await page.evaluate(async () => {
    const images = [...document.images];
    for (const image of images) image.loading = "eager";
    await Promise.all(
      images.map((image) =>
        image.complete
          ? undefined
          : new Promise<void>((done) => {
              image.addEventListener("load", () => done(), { once: true });
              image.addEventListener("error", () => done(), { once: true });
            }),
      ),
    );
    window.scrollTo(0, 0);
  });
}

/**
 * The real cause of the intermittent `net::ERR_ABORTED` (round 3): a full-page screenshot makes Chromium enlarge the
 * viewport to the whole page for the moment of the capture. `<picture>` then picks another, larger source for images whose
 * size depends on the viewport height (the tall Graça photo), starts that request in the middle of the screenshot, and
 * the next navigation cancels it; if it did finish, the screenshot showed the other resolution. So the viewport is made as
 * tall as the page first, images are re-chosen and loaded for it, and the screenshot then changes nothing.
 */
async function fitViewportToPage(page: Page, width: number): Promise<void> {
  let height = 900;
  for (let round = 0; round < 4; round++) {
    const wanted = await page.evaluate(() => document.documentElement.scrollHeight);
    if (wanted === height && round > 0) return;
    height = wanted;
    await page.setViewportSize({ width, height });
    // One frame after a resize, so the page has chosen its sources for the new size; then wait for them.
    await page.evaluate(
      () => new Promise<void>((done) => requestAnimationFrame(() => requestAnimationFrame(() => done()))),
    );
    await loadEveryImage(page);
  }
}

/**
 * The test forces the real italic (decision 0051). The italic face is `font-display: optional` and not preloaded, so
 * Chromium draws it only if the file is at hand at the first paint; one that arrives later is never swapped in, and
 * no wait can bring it back. Whether it was at hand was a race (a busy machine drew it, an idle one drew the upright
 * fallback), so the baselines held both. Here every `optional` face of the stylesheet is added again from script once
 * the page has loaded: a face added that way is drawn as soon as it loads, so every screenshot shows the italic a
 * returning visitor sees from the cache, whatever the timing.
 */
async function drawOptionalFaces(page: Page): Promise<void> {
  await page.evaluate(async () => {
    for (const sheet of document.styleSheets)
      for (const rule of sheet.cssRules) {
        if (!(rule instanceof CSSFontFaceRule) || rule.style.getPropertyValue("font-display") !== "optional") continue;
        const style = rule.style;
        const src = /url\("?([^")]+)/.exec(style.getPropertyValue("src"))?.[1];
        if (src === undefined) throw new Error(`no url() in an optional @font-face: ${style.cssText}`);
        const file = await (await fetch(new URL(src, sheet.href ?? location.href))).arrayBuffer();
        const face = new FontFace(style.getPropertyValue("font-family").replace(/"/g, ""), file, {
          style: style.getPropertyValue("font-style"),
          weight: style.getPropertyValue("font-weight"),
        });
        document.fonts.add(await face.load());
      }
    await document.fonts.ready;
  });
}

for (const [name, path] of PAGES) {
  for (const theme of ["light", "dark"] as const) {
    test(`${name} (${theme}) at 1440, 1024, 768 and 390 px looks as the baseline`, async ({ page, baseURL }) => {
      test.setTimeout(90_000);
      const seen = watch(page, baseURL ?? "", path === "/no-such-page" ? path : undefined);
      await page.emulateMedia({ colorScheme: theme, reducedMotion: "reduce" });
      for (const width of [1440, 1024, 768, 390]) {
        // Why this test used to fail now and then with `requestfailed ... net::ERR_ABORTED` on an image (also on an
        // unchanged main): changing the width of a page that is still showing makes `<picture>` pick another source, so
        // the browser starts a new image request; the `goto` that follows cancels it if it has not finished. Whether it
        // had finished was a race. Leave the page first (everything on it has settled by now), resize the empty page,
        // and only then load the page at its new width: nothing is in flight at any moment the test itself changes.
        await page.goto("about:blank");
        await page.setViewportSize({ width, height: 900 });
        await page.goto(path);
        await drawOptionalFaces(page);
        await loadEveryImage(page);
        await fitViewportToPage(page, width);
        expect(await settle(page, seen)).toEqual([]);
        await expect(page).toHaveScreenshot(`${name}-${theme}-${width}.png`, {
          fullPage: true,
          animations: "disabled",
          // What the old 1% (maxDiffPixelRatio: 0.01) could hide, and why it is gone (round 3, W-08): of a 1440 px full-page
          // screenshot of 4 million pixels, 1% is 40,000 pixels, a block 200 px square: a missing control, a moved
          // button or a lost focus ring fits inside it. And Playwright's per-pixel `threshold` (default 0.2) ignores a
          // colour that moved a few steps, which is exactly what round 2's two colour changes were: they passed against
          // the old baselines. Baselines and checks run on the same machine, so the comparison is exact: no pixel may
          // differ, in any colour (anti-aliasing excepted, which pixelmatch skips by default).
          threshold: 0,
          maxDiffPixels: 0,
        });
      }
      expect(seen.problems).toEqual([]);
    });
  }
}
