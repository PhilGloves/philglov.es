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
