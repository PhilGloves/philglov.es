# 0056 - An email when a Publish is stuck

Status: Accepted · 2026-12-28 · owner request. Builds on [0017](0017-backend-worker.md) (notifications, crons) and
[0021](0021-publishing-goes-live.md) (publishing goes live by itself).

**Context.** A Publish whose checks fail stays open and shows only as "needs attention" on `/admin/write`. GitHub's own
"run failed" email goes to whoever started the run, which is the publisher App, so the owner heard nothing (pull request
105: four links to entries not written yet).

**Decision.** Every 15 minutes production lists the publisher's open pull requests and emails the owner the title and
link of each one that is 15 to 30 minutes old: the same 15 minutes as "needs attention" (`ATTENTION_AFTER`). The window
is as long as the interval, so each pull request is emailed once and nothing is stored. The email goes through the
existing `notify()`. The interval replaces production's daily cron, and its 03:00 UTC run still does the daily
retention, so the number of crons does not grow (Cloudflare limits them per account). A run that is missed, or that
cannot reach GitHub, sends no email; the Write page still says "needs attention".

**Rejected.** A comment or mention from GitHub Actions: a job would need a write token, which the security audit rules
out ([0030](0030-security-audit.md), `tests/unit/ci-workflow.test.ts`). A table of what was sent: more state than a time
window needs.
