/**
 * Now, its archive and /admin/now (decision 0055), with JavaScript on and off. The pages are the fixture build's
 * (three versions: 2026-11-12 is the current one); /admin/now runs in the real Worker (tests/e2e/admin-worker.ts).
 */
import { expect, test } from "@playwright/test";
import { serveAdmin, type Admin } from "./admin-worker.ts";

const PAGES = [
  {
    now: "/now",
    archive: "/now/archive",
    other: "/it/now/archivio",
    link: "Earlier versions",
    title: "Now archive",
    description: "Earlier versions of my Now page: what I was doing before.",
    dates: ["20 October 2026 - 12 November 2026", "5 September 2026 - 20 October 2026"],
    texts: ["October version", "September version"],
    notes: "Footnotes",
    current: "[Placeholder: where I am",
  },
  {
    now: "/it/now",
    archive: "/it/now/archivio",
    other: "/now/archive",
    link: "Versioni precedenti",
    title: "Archivio",
    description: "Versioni precedenti della mia now page: cosa stavo facendo prima di adesso.",
    dates: ["20 ottobre 2026 - 12 novembre 2026", "5 settembre 2026 - 20 ottobre 2026"],
    texts: ["versione di ottobre", "versione di settembre"],
    notes: "Note",
    current: "[Segnaposto: dove sono",
  },
];

for (const p of PAGES) {
  test(`${p.now} shows the newest version and links to ${p.archive}, which has the older ones, newest first`, async ({
    page,
  }) => {
    await page.goto(p.now);
    await expect(page.locator("main .prose")).toContainText(p.current);
    await page.getByRole("link", { name: p.link, exact: true }).click();
    await expect(page).toHaveURL(new RegExp(`${p.archive}$`));
    await expect(page).toHaveTitle(`${p.title} · Filippo Guanti`);
    await expect(page.locator("h1")).toHaveText(p.title);
    await expect(page.locator("main h2")).toHaveText(p.dates);
    const texts = page.locator("main .prose");
    await expect(texts).toHaveCount(2);
    for (const [i, text] of p.texts.entries()) await expect(texts.nth(i)).toContainText(text);
    await expect(page.locator("main")).not.toContainText(p.current);
    await expect(page.locator("main h3[id^='footnote-label']")).toHaveText([p.notes, p.notes]);
    // Two versions with the same heading and footnote number share no id, and each note is its own version's.
    const ids = await page.locator("[id]").evaluateAll((els) => els.map((el) => el.id));
    expect(new Set(ids).size, ids.join(" ")).toBe(ids.length);
    const refs = await page.locator("main a[href^='#']").evaluateAll((as) => as.map((a) => a.getAttribute("href")));
    expect(refs).toHaveLength(4);
    for (const ref of refs) expect(ids).toContain(ref?.slice(1));
  });

  test(`${p.archive}: canonical, hreflang, description, the language switch and the menu`, async ({ page }) => {
    await page.goto(p.archive);
    const href = (selector: string) => page.locator(selector).getAttribute("href");
    const site = "https://philglov.es";
    expect(await href('link[rel="canonical"]')).toBe(`${site}${p.archive}`);
    expect(await href('link[hreflang="en"]')).toBe(`${site}/now/archive`);
    expect(await href('link[hreflang="it"]')).toBe(`${site}/it/now/archivio`);
    await expect(page.locator('meta[name="description"]')).toHaveAttribute("content", p.description);
    await expect(page.locator('meta[name="robots"]')).toHaveCount(0);
    expect(await href("a.lang-switch")).toBe(p.other);
    await expect(page.locator('.nav [aria-current="page"]').first()).toHaveAttribute("href", p.now);
    const xml = await (await page.request.get("/sitemap.xml")).text();
    expect(xml).toContain(`<loc>${site}${p.archive}</loc>`);
  });
}

test.describe("/admin/now", () => {
  let admin: Admin;
  let noise: string[];
  test.beforeEach(async ({ page }) => {
    noise = [];
    page.on("console", (m) => {
      if (m.type() === "error" || m.type() === "warning") noise.push(m.text());
    });
    admin = await serveAdmin();
    await page.setViewportSize({ width: 390, height: 800 });
  });
  test.afterEach(async () => {
    await admin.close();
    expect(noise).toEqual([]);
  });
  const puts = () => admin.github.calls.filter((c) => c.method === "PUT");

  test("New now from the menu: filled in, sent once on a double tap, then listed under On their way", async ({
    page,
    javaScriptEnabled,
  }) => {
    await page.goto(`${admin.origin}/admin`);
    await page.getByRole("link", { name: "Now", exact: true }).click();
    await expect(page.getByRole("navigation", { name: "Admin" }).getByRole("link")).toHaveText("Admin");
    const en = page.getByLabel("English text, in Markdown");
    await expect(en).toHaveValue(/^\[Placeholder: where I am/);
    await expect(page.getByLabel("Italian text, in Markdown")).toHaveValue(/^\[Segnaposto: dove sono/);
    expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(390);
    await en.fill("Back home.");
    let posts = 0;
    page.on("request", (r) => {
      if (r.method() === "POST") posts += 1;
    });
    await page.getByRole("button", { name: "New now" }).dblclick();
    await expect(page.getByRole("status")).toContainText("live in a few minutes at /now and /it/now");
    if (javaScriptEnabled) expect(posts).toBe(1);
    expect(admin.github.calls.filter((c) => c.method === "POST" && c.path.endsWith("/pulls"))).toHaveLength(1);
    expect(puts()).toHaveLength(2);
    await page.goto(`${admin.origin}/admin/now`);
    await expect(page.locator("[data-publication]")).toContainText("New Now");
  });

  test("Fix current changes the version of the date shown", async ({ page }) => {
    await page.goto(`${admin.origin}/admin/now`);
    await page.getByLabel("Italian text, in Markdown").fill("Un refuso in meno.");
    await page.getByRole("button", { name: "Fix current" }).click();
    await expect(page.locator("h2.admin-title")).toHaveText("Saved");
    expect(puts().map((c) => c.path.replace(/^.*\/contents\//, ""))).toEqual(["src/content/now/it/2026-11-12.md"]);
  });

  test("an empty text is held by the browser, and nothing is sent", async ({ page }) => {
    await page.goto(`${admin.origin}/admin/now`);
    await page.getByLabel("Italian text, in Markdown").fill("");
    await page.getByRole("button", { name: "New now" }).click();
    await expect(page.getByLabel("Italian text, in Markdown")).toBeFocused();
    expect(puts()).toHaveLength(0);
  });
});
