# 0052 - The visual suite runs in Test, against Linux baselines made on the CI image

Status: Accepted · 2026-11-30 · owner request. Builds on [0022](0022-qa-matrix.md) (the exact comparison) and
[0051](0051-fonts-cached-a-year-visual-italic-forced.md) (the forced italic, and what CI would need); changes what
[0049](0049-dependabot-auto-merge.md) merges by itself.

**Context.** `pnpm test:visual` ran only when someone remembered, on Windows, and its baselines went stale without
anyone noticing (0051). Test, the one required check, runs on Linux, where text is drawn differently, so the Windows
baselines cannot be checked there.

**Decision.**

- **Two baseline sets, one per platform.** `snapshotPathTemplate` already puts `{platform}` in the path, so Linux
  baselines live in `tests/e2e/__screenshots__/visual-linux/` beside `visual-win32/` with no change to the config or the
  test. Test compares with the Linux set; the Windows set stays for local runs and Test never reads it.
- **Linux baselines come only from the CI image.** `.github/workflows/visual-baselines.yml`, "Update visual
  baselines", is `workflow_dispatch` only. It runs on `ubuntu-latest` like Test (a unit test keeps the two `runs-on`
  equal), builds the fixtures, deletes `visual-linux/`, runs `pnpm test:visual --update-snapshots=all` and uploads the
  folder as the artifact `visual-baselines-linux` (7 days). It reads no secret, has a read-only token, and never
  commits or pushes: the person who runs it looks at the images and commits them (`docs/owner-playbook.md`, "The
  visual check is red"). No baseline is made on a laptop, a Linux one included.
- **The suite is a step of Test, full scope only.** "Visual suite (exact pixels)" runs after the end-to-end tests, on
  the same fixture build and the same local Worker, with `if: steps.scope.outputs.scope == 'full'`. A change that only
  touches entries (every phone publish) skips it and is not slower. On a failure, "Upload the visual diff images"
  uploads every PNG under `test-results/` (expected, actual, diff) as the artifact `visual-diffs` (7 days).
- **The comparison stays exact.** `threshold: 0`, `maxDiffPixels: 0` (0022) and the forced italic (0051) are unchanged;
  `tests/unit/ci-workflow.test.ts` now fails if the tolerance is loosened. A page that is unstable on Linux is a cause
  to find, never a reason for a tolerance.
- **Every Playwright run starts on an empty local database.** The first Test run showed all 8 entry screenshots
  180 to 410 px taller than the baselines: the e2e suite, which runs first, had approved its XSS test comment on
  `/lisbona` (a random name, the day's date), and the visual suite drew it, because every run of `pnpm preview` kept
  the same local D1. That was never a rendering difference, so no tolerance could have been right; on a laptop it would
  have depended on what had run before too. Now `playwright.config.ts` starts `pnpm preview --fresh`, which deletes
  `.wrangler/fresh-state` and gives it to both the migrations and `wrangler dev` as `--persist-to`; the XSS test's
  direct `wrangler d1 execute` names the same folder. Plain `pnpm preview` keeps its usual state. On a laptop a server
  already running on 8787 is still reused (`reuseExistingServer`), with its own database: stop it before a test run,
  as `pnpm qa` already insists.
- **Dependabot.** An update that changes how a page is drawn (most often `@playwright/test`, which brings its own
  Chromium) now fails Test, so it waits for the owner instead of merging by itself. Auto-merge stays on; the owner
  accepts the new look on the Dependabot branch, or closes the pull request (0049, "Notes"; playbook, "A Dependabot pull
  request", step 5).

**What it costs.** The step takes 39 to 47 s on the runner (16 tests on 4 workers), after a build and a browser
install Test already has, so it adds under a minute to the full scope (five runs under "Tests"; the Test job itself
varies by about 3 min from run to run, with or without it). The content scope, every
phone publish, gains nothing. The baseline workflow takes about 1.5 min. Every intended visual change now needs two
baseline updates: the workflow for Linux (what Test checks) and `pnpm test:visual --update-snapshots` on Windows (for
local runs). Forgetting the Windows one turns nothing red; only the next local run fails. A change of the runner image
(`ubuntu-latest` moving to a new Ubuntu, or a font package update in it) can fail Test on an unchanged `main`; the fix
is the same workflow, after looking at the images.

**First set.** GitHub dispatches only a workflow that exists on the default branch, so before this was merged the
workflow could not be started by hand. The first Linux set was made by the same workflow through a `push` trigger
limited to this branch, added in one commit and removed in the next. Run 46529245660 made the 64 images in 48 s; they
were looked at before the commit: every page whole in both themes, the photos drawn, and the real italic (slanted,
single-storey "a") on all 8 entry images.

**Rejected.** Baselines made in a Docker image of the runner on a laptop (another machine, another set of fonts and
drivers, so not "the same image"). Taking baselines from the images a red Test run uploads (they come from a run that
failed, and there would be no way to make a set on purpose). A per-pixel tolerance (0022: it hid real changes). Running
the suite in the content scope (it checks the fixtures, which an entry never changes).

## Tests

`tests/unit/ci-workflow.test.ts` (the step runs in the full scope only, uploads `visual-diffs` on a failure; the
comparison has no tolerance; the baseline workflow is `workflow_dispatch` only, commits and pushes nothing, reads no
secret and runs on Test's image).

Five runs in a row of the Test job on this branch's last commit (run 46595212054, attempts 1 to 5), all green:

| Attempt | Visual step | Test job |
| ------- | ----------- | -------- |
| 1       | 43 s        | 17.1 min |
| 2       | 46 s        | 19.9 min |
| 3       | 46 s        | 19.3 min |
| 4       | 46 s        | 19.2 min |
| 5       | 47 s        | 19.4 min |

The step adds 43 to 47 s. The rest of the spread is the runner: the end-to-end step alone took 389 to 463 s in
these attempts and 370 to 458 s in the last six green runs on `main`, with the same tests.
