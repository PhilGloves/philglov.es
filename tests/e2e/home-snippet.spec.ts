import { expect, test, type Page } from "@playwright/test";

/**
 * How the home page reads to a search engine (decision 0054): the meta description is the sentence Google should show,
 * the hero and the journal list carry data-nosnippet, and pieces laid out side by side by CSS (caption lines, the name
 * and the domain, a marker and its label) have a real space between them in the text, so extracted text never reads
 * "Malta.Writing" or "Filippo GuantiWriting".
 */

const DESCRIPTION = {
  "/": "The official website of Filippo Guanti. A place for thoughts, pictures and personal stuff.",
  "/it": "Il sito ufficiale di Filippo Guanti. Uno spazio per pensieri, fotografie e altro ancora.",
};

for (const [path, description] of Object.entries(DESCRIPTION)) {
  test(`${path}: the meta description is the home sentence, also for Open Graph`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", description);
    await expect(page.locator('meta[property="og:description"]')).toHaveAttribute("content", description);
  });

  test(`${path}: data-nosnippet is on the hero and the journal list only`, async ({ page }) => {
    await page.goto(path);
    const marked = page.locator("[data-nosnippet]");
    await expect(marked).toHaveCount(2);
    await expect(marked.nth(0)).toHaveClass(/\bhero\b/);
    await expect(marked.nth(1).locator(".latest")).toHaveCount(1);
    await expect(marked.nth(1).locator("table")).toHaveCount(1);
    await expect(page.locator("main[data-nosnippet], body[data-nosnippet], html[data-nosnippet]")).toHaveCount(0);
  });
}

for (const path of ["/journal", "/it/journal", "/about", "/lisbona", "/photos/lisbon/graca"]) {
  test(`${path}: no data-nosnippet`, async ({ page }) => {
    await page.goto(path);
    await expect(page.locator("[data-nosnippet]")).toHaveCount(0);
  });
}

test("the home hero's text has a space between the caption lines and after the name", async ({ page }) => {
  await page.goto("/");
  const hero = (await page.locator(".hero").textContent()) ?? "";
  expect(hero).toContain("Malta. Writing");
  expect(hero).toContain("Filippo Guanti Writing");
  await page.goto("/it");
  const it = (await page.locator(".hero").textContent()) ?? "";
  expect(it).toContain("Malta. Scrivo");
  expect(it).toContain("Filippo Guanti Scrivo");
});

/** Every place inside `selector` where two pieces of text meet across an element boundary with no space between. */
const joins = (page: Page, selector: string) =>
  page.evaluate((sel) => {
    const found: string[] = [];
    const check = (el: Element) => {
      let before = "";
      for (const node of el.childNodes) {
        const text = node.textContent ?? "";
        if (before && text && !/\s$/.test(before) && !/^[\s.,;:!?)]/.test(text))
          found.push(`${before.slice(-12)}|${text.slice(0, 12)}`);
        if (node instanceof Element) check(node);
        // an inline SVG arrow ("IT→EN") stands between two words by itself: inline, so a space would show
        if (text || node instanceof SVGElement) before = text;
      }
    };
    document.querySelectorAll(sel).forEach(check);
    return found;
  }, selector);

const SIDE_BY_SIDE =
  "header .name a, .hero .lab p, .hero h1, .cap, .latest-meta, .lab p, td.ln, td.mn, .label, .pn-grid, .pager";

for (const path of ["/", "/it", "/journal", "/it/journal", "/lisbona", "/it/lisbona", "/photos/lisbon/graca"]) {
  test(`${path}: pieces set side by side by CSS have a space between them in the text`, async ({ page }) => {
    await page.goto(path);
    expect(await joins(page, SIDE_BY_SIDE)).toEqual([]);
  });
}
