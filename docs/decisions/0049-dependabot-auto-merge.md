# 0049 - Dependabot pull requests merge by themselves when Test is green

Owner request, 2026-11-29. Builds on [0021](0021-publishing-goes-live.md) (auto-merge with a GitHub App) and
[0030](0030-security-audit.md) (what a pull request's run may read).

**Decision.** `.github/workflows/dependabot-auto-merge.yml` turns on GitHub auto-merge (merge commit) for a Dependabot
pull request whose update is a patch or a minor one, npm or GitHub Actions. A group counts as its highest update.
The ruleset "Protect main" is unchanged: the required check `Test` still decides when the merge happens, and a red Test
never merges. These stay manual:

- major updates (Astro majors are not even opened, `.github/dependabot.yml`);
- an update of `actions/create-github-app-token` or `dependabot/fetch-metadata`, the two actions this workflow uses.
  The new version would run here, with the App's key or deciding what merges, before anyone has read it. The check
  reads the pull request body, where Dependabot lists every package it updates.

## Why a second GitHub App, not GITHUB_TOKEN

GitHub's documentation ([Triggering a workflow](https://docs.github.com/en/actions/how-tos/write-workflows/choose-when-workflows-run/trigger-a-workflow)):
events caused by `GITHUB_TOKEN` "will not create a new workflow run", except `workflow_dispatch` and
`repository_dispatch`; a GitHub App installation token or a personal token does start runs. An auto-merge turned on
with `GITHUB_TOKEN` is merged as `github-actions[bot]`, so the push to `main` would run neither Test nor the staging
and production deploys. GitHub's page on auto-merge does not say who performs the merge. The evidence is this
repository: the publisher App turned on auto-merge for #43, #45 and #49, and each merge started a `push` run of CI on
`main` that went green and deployed. So the token comes from a GitHub App here too.

The alternative without an App (merge with `GITHUB_TOKEN`, then start CI with `workflow_dispatch`) needs a second
trigger and new deploy conditions in `ci.yml`, and a run that is not the normal push run. It was not chosen.

It is a **new** App, `philglov-dependabot-merge`, not the publisher. The publisher must never get the Workflows
permission (0021: that is what keeps its pull requests to entry files). Merging a GitHub Actions update changes
`.github/workflows/`, and GitHub's own permission list does not settle whether a merge needs Workflows: older
versions of it say endpoints that "affect workflow files" also need it. The new App has Contents, Pull requests and
Workflows (read and write), and nothing else. Its token is minted per run with exactly those three
(`permission-*` inputs) and revoked when the job ends. A separate App also means a separate key, revoked on its own.

## What a Dependabot run can read

[Dependabot on GitHub Actions](https://docs.github.com/en/code-security/reference/supply-chain-security/dependabot-on-actions):
for `pull_request`, `push` and the other listed events started by Dependabot, `GITHUB_TOKEN` is read-only by default
and "Secrets are populated from Dependabot secrets. GitHub Actions secrets are not available", even when the run is
re-run by someone else. So the App's client ID and key are **Dependabot secrets** (`MERGE_APP_CLIENT_ID`,
`MERGE_APP_PRIVATE_KEY`, `docs/setup.md` step 10c). The workflow's `GITHUB_TOKEN` stays read-only: `contents: read`,
and `pull-requests: read` for fetch-metadata. The trigger is `pull_request`, never `pull_request_target` (whose secrets,
for a Dependabot run, the documentation does not state).

## Who can use it

- **Two jobs.** `meta` runs `dependabot/fetch-metadata` (pinned, v3.1.0) and holds no secret. `auto-merge` holds the
  key and runs only `actions/create-github-app-token` (pinned, v3.4.0) and `gh pr merge`. No job checks out or runs
  the pull request's code; the jobs never share a machine, so nothing in `meta` can reach the key.
- **Dependabot only.** `meta` runs only when all four hold: the pull request's author login is `dependabot[bot]`, its
  author id is 49699333 (Dependabot's, which a rename cannot change), `github.actor` is `dependabot[bot]`, and the
  head branch is in this repository. fetch-metadata checks once more that Dependabot opened the pull request and signed
  its commit, and leaves its outputs empty otherwise, which merges nothing.
- **A fork** fails the head-repository check, and its author is not Dependabot. Dependabot on a fork runs in the fork.
- **A renamed or look-alike account**: a person's login can hold only letters, digits and dashes, so no person can be
  `dependabot[bot]`, and the id check holds even if the login changed.
- **Someone else's push to a Dependabot branch** (the owner, or the publisher App, which may push to `dependabot/**`)
  makes them the actor, so `meta` is skipped. Auto-merge, if already on, stays on for a push by someone with write
  access; Test must still pass, and for a publisher push the guard "Publisher pull requests change entry files only"
  fails Test, because the pull request changes package files. That guard is unchanged.

## What it costs

An update merged this way deploys staging and production with no one having looked at the site. Test (the full scope
for any change outside entries) is the only gate, as it was for the owner's own click on Merge. If something breaks,
`docs/owner-playbook.md` "Undo a bad deploy" applies, and auto-merge can be turned off on any open pull request
with its **Disable auto-merge** button. The key is one more secret: `docs/owner-playbook.md` "A key or secret leaked",
item 7.

`tests/unit/ci-workflow.test.ts` holds the guards, the two jobs, the one action in the key's job, patch and minor only,
and the two hand-merged actions. Its "no write permission" rule now ignores `permission-*` inputs, which narrow the
App token and are not `GITHUB_TOKEN` permissions.

## Notes

- 2026-11-30, [0052](0052-visual-suite-in-ci.md): Test now runs the visual suite (exact pixels, Linux baselines). A
  Dependabot update that changes how a page is drawn, most often `@playwright/test` with its new Chromium, fails Test,
  so it no longer merges by itself: auto-merge stays on and waits for the owner, who accepts the new look on the
  Dependabot branch or closes the pull request (`docs/owner-playbook.md`, "A Dependabot pull request", step 5).

## Addendum, 2026-12-22: majors too, and auto-merge kept on after GitHub's refusal

Owner request. This replaces "patch or minor" above.

**Majors merge by themselves too**, npm and GitHub Actions, when Test is green. Still by hand: updates of
`actions/create-github-app-token` and `dependabot/fetch-metadata`, for the reason above. Astro majors are still not opened
(`.github/dependabot.yml`). Test is now the only gate for a major: what it does not cover, nobody has checked.

**Why #86 (`actions/setup-node`) did not merge.** GitHub turned its auto-merge off with "Repository rule violations
found". The repository's rule evaluations (`gh api repos/PhilGloves/philglov.es/rulesets/rule-suites`) name the rule:
ruleset "Protect main", `required_status_checks`, "Required status check "Test" is in progress". Test had ended 4
seconds earlier. It is not about workflow files: the same refusal hit #87 and #92, both npm, 3 seconds after their
Test. Those two merged later only because Dependabot had to rebase them, which ran this workflow again; #86 never
needed a rebase, so it stayed open. The other rules passed, and the App's token was issued with the Workflows
permission. GitHub does not try again after a refusal. On 2026-12-22 a re-run of #86's "Dependabot auto-merge" run,
nothing else changed, merged it as the App: a pull request that edits `.github/workflows/` needs no other permission.

**The fix.** The job "Turn on auto-merge" stays until the pull request is merged or closed, at most 50 minutes (its
token lasts an hour), and reads its state every 30 seconds. If GitHub turned auto-merge off with the reason
`repository_rule_violation`, it runs the same `gh pr merge --auto --merge` again. If a person turned it off, the job
ends and leaves it off, so **Disable auto-merge** still holds an update back. The ruleset is unchanged. A new push
cancels the waiting job (`concurrency`), and the App's key stays in this one job, which still runs no code of the pull
request; its token now lives as long as the job waits.

**Rejected.** Starting the workflow on `auto_merge_disabled`: the App is then the actor, not Dependabot, so the run
does not get the Dependabot secrets, and the key would have to become an Actions secret too. A looser ruleset: Test is
the gate.

**#96** (nine development tools) was a different case: a red Test. `@playwright/test` 1.65.2 to 1.66.1 brings a new
Chromium, which draws text differently, so the visual suite failed as [0052](0052-visual-suite-in-ci.md) intends, and
it held back the other eight tools. The owner accepted the new baselines on its branch.

**Playwright has its own Dependabot group and stays manual** (owner request, same day). The group `playwright` comes
before `dev-tooling-minor`, so a browser update never blocks the other tools. The workflow does not turn on auto-merge
for it, green or not; when the pull request opens it leaves a comment saying what a red visual check asks for. It is
written with the App's token, so no job gets a write `GITHUB_TOKEN`.
