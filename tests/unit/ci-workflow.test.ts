/**
 * Properties of .github/workflows/ci.yml that the security audit relies on (decision 0030). The repository is public:
 * anyone can open a pull request from a fork, and a fork's run can read the caches of main.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readdirSync, readFileSync } from "node:fs";

const dir = new URL("../../.github/workflows/", import.meta.url);
const workflows = readdirSync(dir).map((name) => ({ name, text: readFileSync(new URL(name, dir), "utf8") }));
const ci = readFileSync(new URL("ci.yml", dir), "utf8");

/** Every `with: path:` block of an actions/cache step, as text. */
function cachePaths(text: string): string[] {
  const lines = text.split("\n");
  const out: string[] = [];
  lines.forEach((line, i) => {
    if (!/uses: actions\/cache(\/restore|\/save)?@/.test(line)) return;
    const indent = line.search(/\S/);
    const block: string[] = [];
    for (const next of lines.slice(i + 1)) {
      if (next.trim() !== "" && next.search(/\S/) <= indent) break;
      block.push(next);
    }
    out.push(block.join("\n"));
  });
  return out;
}

test("photo originals never go into the Actions cache, which fork pull requests can read", () => {
  const blocks = workflows.flatMap((w) => cachePaths(w.text));
  assert.ok(blocks.length > 0, "the workflow has cache steps");
  for (const block of blocks) assert.doesNotMatch(block, /\.originals/, `a cache step holds the originals:\n${block}`);
  // Nor in an uploaded artifact.
  for (const w of workflows) assert.doesNotMatch(w.text, /path:[^\n]*\.originals|^\s+src\/\.originals\s*$/m, w.name);
});

test("every action is pinned to a full commit SHA", () => {
  for (const w of workflows)
    for (const m of w.text.matchAll(/uses:\s*([^\s#]+)/g))
      assert.match(m[1] ?? "", /@[0-9a-f]{40}$/, `${w.name}: ${m[1]}`);
});

test("no trigger runs a fork's code with this repository's secrets or write token", () => {
  for (const w of workflows) {
    assert.doesNotMatch(w.text, /pull_request_target|workflow_run|issue_comment/, w.name);
    assert.match(w.text, /^permissions:\n {2}contents: read\n/m, `${w.name}: read-only token by default`);
    // `permission-*` inputs narrow a GitHub App token (decision 0049), not GITHUB_TOKEN.
    assert.doesNotMatch(
      w.text,
      /^\s*(?!permission-)[a-z-]+:\s*write\s*$/m,
      `${w.name}: no job asks for a write permission`,
    );
  }
  // Previews (Cloudflare token) only for branches of this repository, never Dependabot's.
  assert.match(ci, /github\.event\.pull_request\.head\.repo\.full_name == github\.repository/);
  assert.match(ci, /github\.actor != 'dependabot\[bot\]'/);
});

test("the grey stand-ins for missing originals are never asked for on GitHub", () => {
  for (const w of workflows) assert.doesNotMatch(w.text, /ALLOW_MISSING_ORIGINALS/, w.name);
});

/** Each secret the workflow reads, with the jobs that read it and the environment each job names ("" for none). */
function secretUse(text: string): Map<string, { job: string; environment: string }[]> {
  const use = new Map<string, { job: string; environment: string }[]>();
  let job = "";
  let environment = "";
  for (const line of text.split("\n")) {
    const j = /^ {2}([a-z-]+):$/.exec(line);
    if (j?.[1]) [job, environment] = [j[1], ""];
    const e = /^ {4}environment: (\S+)/.exec(line);
    if (e?.[1]) environment = e[1];
    for (const m of line.matchAll(/secrets\.([A-Z0-9_]+)/g))
      use.set(m[1] ?? "", [...(use.get(m[1] ?? "") ?? []), { job, environment }]);
  }
  return use;
}

// Owner checklist item 6 (SECURITY-REPORT.md): CLOUDFLARE_API_TOKEN can move into the staging, preview and production
// environments only because no job without an environment reads it. CLOUDFLARE_ACCOUNT_ID (an identifier) and the R2
// keys are read by the Test job, which has none, so they stay repository secrets; so does the live check's Access pair.
test("the deploy token is read only by jobs that name an environment; the Test job needs repository secrets only", () => {
  const use = secretUse(ci);
  const token = use.get("CLOUDFLARE_API_TOKEN") ?? [];
  assert.ok(token.length > 0);
  for (const { job, environment } of token) assert.notEqual(environment, "", `${job} reads the deploy token`);
  const plain = [...use].filter(([, jobs]) => jobs.some((j) => j.environment === "")).map(([name]) => name);
  assert.deepEqual(plain.sort(), [
    "CF_ACCESS_CLIENT_ID",
    "CF_ACCESS_CLIENT_SECRET",
    "CLOUDFLARE_ACCOUNT_ID",
    "R2_ACCESS_KEY_ID",
    "R2_SECRET_ACCESS_KEY",
  ]);
  assert.ok(use.get("CLOUDFLARE_ACCOUNT_ID")?.some((j) => j.job === "test" && j.environment === ""));
});

// Decision 0046: anyone signed in to GitHub can download a public repository's artifacts, and the CV is unlisted.
test("the CV is left out of the dist artifact, and every deploy that uses the artifact fetches it again", () => {
  assert.match(ci, /name: dist\n(?: +#.*\n)* +path: \|\n +dist\/\n +!dist\/cv\/\*\*\n/);
  const downloads = ci.match(/uses: actions\/download-artifact@/g) ?? [];
  assert.ok(downloads.length > 0);
  assert.equal(ci.match(/run: node scripts\/publish-cv\.ts/g)?.length, downloads.length);
});

// Decision 0049: Dependabot pull requests auto-merge with a GitHub App token, so the merge runs CI on main.
test("Dependabot auto-merge: Dependabot only, no pull request code, the App key in one job, its own actions by hand", () => {
  const am = readFileSync(new URL("dependabot-auto-merge.yml", dir), "utf8");
  for (const guard of [
    "github.event.pull_request.user.login == 'dependabot[bot]'",
    "github.event.pull_request.user.id == 49699333",
    "github.actor == 'dependabot[bot]'",
    "github.event.pull_request.head.repo.full_name == github.repository",
  ])
    assert.ok(am.includes(guard), guard);
  assert.match(am, /^on:\n {2}pull_request:\n\n/m, "pull_request only: Dependabot secrets, never a fork's");
  assert.doesNotMatch(am, /actions\/checkout|head\.sha|head\.ref|pnpm|npm |node /, "nothing of the pull request runs");
  const [meta = "", merge = ""] = am.split(/^ {2}auto-merge:$/m);
  assert.doesNotMatch(meta, /secrets\./, "the job that runs fetch-metadata holds no secret");
  assert.deepEqual(
    [...merge.matchAll(/uses: ([^@\s]+)@/g)].map((m) => m[1]),
    ["actions/create-github-app-token"],
  );
  for (const type of ["patch", "minor", "major"])
    assert.ok(merge.includes(`needs.meta.outputs.update-type == 'version-update:semver-${type}'`), type);
  for (const own of ["create-github-app-token", "fetch-metadata"])
    assert.ok(merge.includes(`!contains(github.event.pull_request.body, '${own}')`), own);
  assert.match(merge, /run: \|\n +gh pr merge --auto --merge "\$PR_URL"\n/);
  // GitHub's refusal while Test still reads "in progress" turns it on again; a person's "Disable auto-merge" does not.
  assert.match(merge, /repository_rule_violation\) gh pr merge --auto --merge "\$PR_URL" ;;\n +\*\) .*exit 0 ;;/);
  assert.equal(merge.match(/gh pr merge/g)?.length, 2);
  // Playwright: a group of its own, listed first, a comment, and no auto-merge.
  const groups = readFileSync(new URL("../dependabot.yml", dir), "utf8");
  assert.match(groups, /groups:\n(?: +#.*\n)* +playwright:\n +patterns: \["@playwright\/test"\]\n +dev-tooling-minor:/);
  assert.match(
    merge,
    /if: contains\(needs\.meta\.outputs\.names, '@playwright\/test'\) && github\.event\.action == 'opened'/,
  );
  assert.match(
    merge,
    /keep it on until the merge\n +if: \$\{\{ !contains\(needs\.meta\.outputs\.names, '@playwright\/test'\) \}\}\n/,
  );
});

// Decision 0052: the visual suite is part of Test in the full scope only, exact, and its baselines are made by hand.
test("the visual suite runs in the full scope, exactly, and the baseline workflow never commits", () => {
  assert.match(
    ci,
    /- name: Visual suite \(exact pixels\)\n +id: visual\n +if: steps\.scope\.outputs\.scope == 'full'\n +run: pnpm test:visual\n/,
  );
  assert.match(
    ci,
    /if: \$\{\{ failure\(\) && steps\.visual\.outcome == 'failure' \}\}\n.*\n +with:\n +name: visual-diffs\n/,
  );
  const spec = readFileSync(new URL("../e2e/qa/visual.spec.ts", import.meta.url), "utf8");
  assert.match(spec, /threshold: 0,\n +maxDiffPixels: 0,\n/, "no tolerance in the comparison");
  const base = readFileSync(new URL("visual-baselines.yml", dir), "utf8");
  assert.match(base, /^on:\n {2}workflow_dispatch:\n\n/m, "started by hand only");
  assert.doesNotMatch(base, /git (commit|push)|secrets\./, "no commit, no push, no secret");
  assert.equal(/runs-on: (\S+)/.exec(base)?.[1], /runs-on: (\S+)/.exec(ci)?.[1], "the same image as the Test job");
});
