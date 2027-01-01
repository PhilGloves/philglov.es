/** Links to entries not written yet are plain text, and links once the entry exists (decision 0057). */
import { test } from "node:test";
import assert from "node:assert/strict";
import { existsSync, readFileSync } from "node:fs";

// The fixtures have known entries; content-root.ts reads SITE_CONTENT when it is first imported.
process.env["SITE_CONTENT"] = "fixtures";
const { validateConfig } = await import("astro/config");
const { default: userConfig } = await import("../../astro.config.ts");
const { collectionDir } = await import("../../scripts/lib/content-root.ts");
const { isWaiting } = await import("../../src/lib/waiting-links.ts");

const config = await validateConfig(userConfig, process.cwd(), "build");
for (const integration of config.integrations) await integration.hooks["astro:config:setup"]?.({ config } as never);
const renderer = await config.markdown.processor.createRenderer({ image: config.image } as never);

async function render(markdown: string, collection: "journal" | "pages" = "journal") {
  const printed: string[] = [];
  const warn = console.warn;
  console.warn = (line: string) => void printed.push(line);
  try {
    const { code } = await renderer.render(markdown, { fileURL: new URL("en/sample.md", collectionDir(collection)) });
    return { html: code.trim(), printed };
  } finally {
    console.warn = warn;
  }
}

test("only an entry address with no page waits, in its own language", () => {
  for (const url of ["/therapy", "/it/therapy", "/therapy#why", "/therapy?a=1", "/it/one-roll"])
    assert.equal(isWaiting(url), true, url);
  for (const url of [
    "/lisbona",
    "/it/lisbona",
    "/one-roll#x",
    "/about",
    "/it/about",
    "/now",
    "/photos",
    "/it",
    "/",
    "/cv",
  ])
    assert.equal(isWaiting(url), false, url);
  // Not an entry address: it stays a link, for the smoke test to judge.
  for (const url of ["/Therapy", "/therapy/", "/now/therapy", "/photos/x", "/x.pdf", "//x", "https://x.org/a", "#a"])
    assert.equal(isWaiting(url), false, url);
});

test("a waiting link is its words, with their emphasis and line breaks, and is printed", async () => {
  const { html, printed } = await render("a [one *two*\nthree](/therapy) b [c](/lisbona) [d](/about)");
  assert.equal(html, '<p>a one <em>two</em><br>\nthree b <a href="/lisbona">c</a> <a href="/about">d</a></p>');
  assert.deepEqual(printed, ["Waiting link in en/sample.md: /therapy has no page yet, so it is plain text"]);
});

test("a standalone page keeps every link; an address with neither https:// nor / is reported", async () => {
  assert.equal((await render("[a](/therapy)", "pages")).html, '<p><a href="/therapy">a</a></p>');
  const { html, printed } = await render("[a](philglov.es/therapy) [b](https://x.org) [c](mailto:a@b.c) [d](#e)");
  assert.match(html, /<a href="philglov\.es\/therapy">a<\/a>/);
  assert.deepEqual(printed, ['Broken link in en/sample.md: "philglov.es/therapy" must start with https:// or with /']);
});

const page = new URL("../../dist/one-roll.html", import.meta.url);
test("the test build has the fixture's waiting link as text", { skip: !existsSync(page) }, () => {
  assert.match(
    readFileSync(page, "utf8"),
    /Links to entries: one not written yet, <a href="\/lisbona">one that exists<\/a> and <a href="\/about">a page<\/a>\./,
  );
});
