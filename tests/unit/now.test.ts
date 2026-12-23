/** The versions of Now (decision 0055): which is current, the archive's order and dates, both languages, the description. */
import { test } from "node:test";
import assert from "node:assert/strict";
import { checkContent, type ContentFile } from "../../scripts/lib/content-check.ts";
import { archivedHtml, newestFirst, nowArchivePath, pastVersions } from "../../src/lib/now.ts";
import { summaryOf } from "../../worker/src/entry-file.ts";

const version = (day: string) => ({ id: `en/${day}`, data: { date: new Date(day) } });
const iso = (d: Date) => d.toISOString().slice(0, 10);

test("the newest file is the current one, whatever order the files come in", () => {
  const sorted = newestFirst(["2026-10-20", "2027-01-02", "2026-09-05", "2026-12-31"].map(version));
  assert.equal(sorted[0]?.id, "en/2027-01-02");
});

test("the archive: every version but the current, newest first, each until the date of the next", () => {
  const past = pastVersions(newestFirst(["2026-09-05", "2026-11-12", "2026-10-20"].map(version)));
  assert.deepEqual(
    past.map((p) => [p.version.id, iso(p.from), iso(p.to)]),
    [
      ["en/2026-10-20", "2026-10-20", "2026-11-12"],
      ["en/2026-09-05", "2026-09-05", "2026-10-20"],
    ],
  );
  assert.deepEqual(pastVersions([version("2026-11-12")]), []);
  assert.deepEqual([nowArchivePath("en"), nowArchivePath("it")], ["/now/archive", "/it/now/archivio"]);
});

test("on the archive page a version's ids and the links to them carry its date, and its headings go down one level", () => {
  assert.equal(
    archivedHtml(
      '<h2 id="reading">Reading</h2><p>id="x" <a href="#fn-1" id="ref-1" aria-describedby="l">1</a></p>',
      "2026-09-05",
    ),
    '<h3 id="reading-2026-09-05">Reading</h3><p>id="x" <a href="#fn-1-2026-09-05" id="ref-1-2026-09-05" aria-describedby="l-2026-09-05">1</a></p>',
  );
  assert.equal(archivedHtml('<a href="/lisbona#x">y</a>', "2026-09-05"), '<a href="/lisbona#x">y</a>');
});

const now = (lang: "en" | "it", name: string, date = name): ContentFile => ({
  path: `now/${lang}/${name}.md`,
  text: `---\ntitle: "Now"\ndate: ${date}\nlang: ${lang}\noriginalLang: en\ndescription: "x"\n---\n\nText.\n`,
});

test("a date in one language only fails the build, naming the missing file", () => {
  assert.deepEqual(checkContent([now("en", "2026-12-22"), now("it", "2026-12-22")]), []);
  for (const [has, lacks] of [
    ["en", "it"],
    ["it", "en"],
  ] as const)
    assert.deepEqual(checkContent([now("en", "2026-11-20"), now("it", "2026-11-20"), now(has, "2026-12-22")]), [
      `now/${lacks}/2026-12-22.md: missing; every Now version needs both languages`,
    ]);
});

test("a file name that is not its date fails the build", () => {
  for (const [name, date] of [
    ["2026-12-22", "2026-12-21"],
    ["today", "2026-12-22"],
  ] as const) {
    const problems = checkContent([now("en", name, date), now("it", name, date)]);
    assert.equal(problems.length, 2, problems.join("\n"));
    assert.match(problems[0] ?? "", /the file name must be its date/);
  }
});

test("the description is the first whole sentences of the text, up to 200 characters", () => {
  const a = "Currently here. Living here until spring.";
  const b = "I work in the morning.";
  const c = `${"word ".repeat(40)}end.`;
  assert.equal(summaryOf(`${a}\n\n${b}\n\n${c}`), `${a} ${b}`);
  // A paragraph is not the limit: a second paragraph gives as many of its sentences as fit.
  assert.equal(summaryOf(`${a}\n\n${b} ${c}`), `${a} ${b}`);
  assert.equal(summaryOf("Short."), "Short.");
});

test("the description has the words, not the Markdown, and never more than 200 characters", () => {
  assert.equal(
    summaryOf(
      "## Reading\n\nA **bold** _book_, see [the page](/lisbona).[^1]\n\n- 2 * 3 is snake_case_word\n\n[^1]: A note.",
    ),
    "A bold book, see the page. 2 * 3 is snake_case_word",
  );
  const long = summaryOf("word ".repeat(100));
  assert.ok(long.length <= 200 && long.endsWith("word…"), long);
  for (const nothing of ["", "## Only a heading", "---"]) assert.equal(summaryOf(nothing), "");
});
