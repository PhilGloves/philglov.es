/**
 * /admin/now (decision 0055): the current Now in both languages, in one form. "New now" writes today's two files, and
 * the version before becomes the newest of the archive; "Fix current" changes the newest two files in place, for a
 * typo. Either opens one publisher pull request, as an entry does (write.ts, 0021): it merges by itself once Test has
 * passed, and is listed under "On their way". No drafts. Works without JavaScript; /admin/now.js only greys the
 * buttons out while the form is being sent.
 */
import { localDay } from "../../../src/lib/dates.ts";
import type { Identity } from "../access.ts";
import { editable, editedEntryMarkdown, entryMarkdown, parseEntry, summaryOf } from "../entry-file.ts";
import {
  enableAutoMerge,
  GitHubError,
  githubConfigured,
  listFolder,
  openPublications,
  openPullRequest,
  readFile,
} from "../github.ts";
import { html, Safe } from "../html.ts";
import { log } from "../log.ts";
import type { Lang } from "../manifest.ts";
import { required } from "../secrets.ts";
import { csrfToken } from "../tokens.ts";
import { clean, length } from "../validate.ts";
import { adminPage } from "./layout.ts";
import { BLOB_SHA, claim, goingLive, LANG_NAME, LANGS, LINK_HINT, publications, stamp } from "./write.ts";

const FOLDER = "src/content/now";
const FILE = /^(\d{4}-\d{2}-\d{2})\.md$/;
const BRANCH = /^publish\/now-[0-9]{14}$/;
/** Now is a page, not an entry: Markdown's ordinary rule for one Enter (0037). */
const LINE_HINT = "Empty line: new paragraph. One Enter alone does not start a new line.";

export const nowPath = (lang: Lang, date: string): string => `${FOLDER}/${lang}/${date}.md`;

type Texts = Record<Lang, string>;

interface Version {
  sha: string;
  text: string;
  title: string;
  originalLang: Lang;
  body: string;
}
interface Current {
  date: string;
  versions: Record<Lang, Version>;
}

/** The newest version on main, or why this page cannot work on it. Throws when GitHub cannot be asked. */
async function readCurrent(env: Env): Promise<Current | { reason: string }> {
  const names = await Promise.all(LANGS.map((l) => listFolder(env, `${FOLDER}/${l}`)));
  const date = names
    .flat()
    .flatMap((name) => FILE.exec(name)?.[1] ?? [])
    .sort()
    .pop();
  if (!date) return { reason: `there is no version of Now in ${FOLDER}` };
  const read = async (lang: Lang): Promise<Version | string> => {
    const path = nowPath(lang, date);
    const file = await readFile(env, path);
    if (!file) return `${path} is missing`;
    const found = editable(file.text);
    if (!found.ok) return `${path}: ${found.reason}`;
    const originalLang = parseEntry(file.text)?.originalLang === "it" ? "it" : "en";
    return { ...file, title: found.title, originalLang, body: found.body };
  };
  const [en, it] = await Promise.all([read("en"), read("it")]);
  if (typeof en === "string") return { reason: en };
  if (typeof it === "string") return { reason: it };
  return { date, versions: { en, it } };
}

interface FormState {
  texts: Texts;
  /** The version the form was opened from: its date and the blob sha of each file. */
  opened: string;
  bases: Texts;
  errors?: Partial<Texts>;
  message?: Safe;
}

async function nowPage(env: Env, identity: Identity, state: FormState | { message: Safe }, status = 200) {
  const csrf = await csrfToken(required(env.FORM_HMAC_KEY), identity.sub);
  const open = await publications(env);
  const field = (s: FormState, l: Lang) =>
    html`<input type="hidden" name="base_${l}" value="${s.bases[l]}" />
      <div class="field">
        <label for="n-${l}">${LANG_NAME[l]} text, in Markdown</label
        ><textarea
          id="n-${l}"
          name="${l}"
          lang="${l}"
          class="write-body"
          required
          aria-describedby="n-line n-link n-${l}-err"
          ${s.errors?.[l] ? new Safe(' aria-invalid="true"') : ""}
        >
${s.texts[l]}</textarea
        ><span id="n-${l}-err" class="field-error">${s.errors?.[l] ?? ""}</span>
      </div>`;
  const errors = "texts" in state ? Object.values(state.errors ?? {}) : [];
  const body = html`<h2 class="admin-title">Now</h2>
    ${state.message ?? ""}
    ${
      errors.length
        ? html`<div class="alert" role="alert">
            <strong>Not published.</strong>
            <ul>
              ${errors.map((e) => html`<li>${e}</li>`)}
            </ul>
          </div>`
        : ""
    }
    ${goingLive(open, Date.now())}
    ${
      "texts" in state
        ? html`<form method="post" action="/admin/now" class="form" id="now-form">
            <input type="hidden" name="csrf" value="${csrf}" />
            <input type="hidden" name="opened" value="${state.opened}" />
            <p>
              <strong>New now</strong> publishes these texts with today's date and moves the version of ${state.opened}
              to the archive. <strong>Fix current</strong> corrects that version and adds nothing to the archive.
            </p>
            ${LANGS.map((l) => field(state, l))}
            <p class="fine"><span id="n-line">${LINE_HINT}</span> <span id="n-link">${LINK_HINT}</span></p>
            <div class="actions">
              <button type="submit" name="intent" value="new" class="btn">New now</button>
              <button type="submit" name="intent" value="fix" class="btn btn--ghost">Fix current</button>
            </div>
          </form>`
        : ""
    }`;
  return adminPage(env, { title: "Now", current: "now", body, script: "now", status });
}

const alert = (text: string | Safe): Safe => html`<div class="alert" role="alert">${text}</div>`;

const notReadable = (reason: string): Safe =>
  alert(html`<strong>Now cannot be changed here:</strong> ${reason}. Change it on the laptop.`);

const step = (error: unknown): string =>
  error instanceof GitHubError ? ` (GitHub: ${error.step}, ${error.status})` : "";

/** GET /admin/now: the form, filled in with the current version from main. */
export async function nowForm(env: Env, identity: Identity): Promise<Response> {
  if (!githubConfigured(env))
    return nowPage(env, identity, {
      message: alert(
        html`<strong>Publishing is not set up.</strong> The GitHub App secrets are missing (docs/setup.md, step 10).`,
      ),
    });
  try {
    const current = await readCurrent(env);
    if ("reason" in current) return await nowPage(env, identity, { message: notReadable(current.reason) });
    const { en, it } = current.versions;
    return await nowPage(env, identity, {
      texts: { en: en.body, it: it.body },
      opened: current.date,
      bases: { en: en.sha, it: it.sha },
    });
  } catch (error) {
    log("publications unavailable", error);
    const message = alert(html`<strong>Could not read Now from GitHub${step(error)}.</strong> Reload to try again.`);
    return nowPage(env, identity, { message }, 502);
  }
}

/** POST /admin/now: New now or Fix current. The CSRF token has been checked by the router. */
export async function nowAction(env: Env, identity: Identity, form: URLSearchParams): Promise<Response> {
  const isNew = form.get("intent") === "new";
  if (!isNew && form.get("intent") !== "fix") return new Response("Bad request\n", { status: 400 });
  const sha = (l: Lang) => (BLOB_SHA.test(form.get(`base_${l}`) ?? "") ? (form.get(`base_${l}`) ?? "") : "");
  const texts: Texts = { en: clean(form.get("en"), true), it: clean(form.get("it"), true) };
  const opened = form.get("opened") ?? "";
  const state: FormState = {
    texts,
    opened: FILE.test(`${opened}.md`) ? opened : "",
    bases: { en: sha("en"), it: sha("it") },
  };
  const refuse = (message: Safe, status = 409) => nowPage(env, identity, { ...state, message: alert(message) }, status);

  const errors: Partial<Texts> = {};
  for (const l of LANGS) {
    if (!texts[l]) errors[l] = `Write the ${LANG_NAME[l]} text.`;
    else if (!summaryOf(texts[l]))
      errors[l] = `The ${LANG_NAME[l]} text needs at least one line that is not a heading.`;
    else if (length(texts[l]) > 100_000) errors[l] = `${LANG_NAME[l]}: use at most 100,000 characters.`;
  }
  if (Object.keys(errors).length) return nowPage(env, identity, { ...state, errors }, 422);
  if (!githubConfigured(env)) return refuse(html`<strong>Publishing is not set up.</strong>`, 503);

  if (!(await claim(env, FOLDER)))
    return refuse(
      html`<strong>Not published:</strong> another change of Now is still being sent. Your texts are kept here. In a
        minute, open <a href="/admin/now">this page</a> again to see it under "On their way".`,
    );
  try {
    const current = await readCurrent(env);
    if ("reason" in current)
      return await nowPage(env, identity, { ...state, message: notReadable(current.reason) }, 422);
    const now = new Date();
    const today = localDay(now);
    if (isNew && current.date >= today)
      return await refuse(
        html`<strong>Not published: there is already a version dated ${current.date}.</strong> A day has one version. To
          change it, use "Fix current". Your texts are still in the form below.`,
      );
    if (state.opened !== current.date || LANGS.some((l) => state.bases[l] !== current.versions[l].sha)) {
      log("publish conflict");
      return await refuse(conflict);
    }

    // Only what changed: a "Fix current" of one language touches one file, a "New now" always writes both.
    const changed = LANGS.filter((l) => texts[l] !== clean(current.versions[l].body, true));
    if (!changed.length)
      return await refuse(
        html`<strong>Nothing to publish:</strong> both texts are the same as the current version.`,
        422,
      );
    const date = isNew ? today : current.date;
    const files = (isNew ? LANGS : changed).map((lang) => {
      const v = current.versions[lang];
      const input = {
        title: v.title,
        slug: date,
        lang,
        description: summaryOf(texts[lang]),
        body: texts[lang],
        photos: [],
      };
      return isNew
        ? { path: nowPath(lang, date), text: entryMarkdown(input, v.originalLang, date, false) }
        : { path: nowPath(lang, date), text: editedEntryMarkdown(v.text, input) ?? "", sha: v.sha };
    });

    // One pull request at a time (0036): the same texts again are a resend, others wait until it has merged.
    const waiting = (await openPublications(env)).filter((p) => BRANCH.test(p.branch));
    if (waiting.length) {
      const wanted = LANGS.map((lang) => {
        const path = nowPath(lang, date);
        return { path, text: files.find((f) => f.path === path)?.text ?? current.versions[lang].text };
      });
      for (const p of waiting) {
        const there = await Promise.all(wanted.map((f) => readFile(env, f.path, p.branch).catch(() => null)));
        if (!wanted.every((f, i) => there[i]?.text === f.text)) continue;
        log("publish repeated");
        return await sent(env, "Already on its way", p.url, "It was sent already, so nothing was published twice. ");
      }
      const newest = waiting[waiting.length - 1];
      return await refuse(html`<strong>Not published: a change of Now is still on its way</strong>, with other texts:
        <a href="${newest?.url ?? ""}">its pull request</a>. Nothing was sent. Copy your texts, and once it is live open
        this page again and make this change there. If it shows as needing attention (a check failed, so it will not go
        live), close that pull request on GitHub, then publish this again.`);
    }

    const pr = await openPullRequest(env, {
      files,
      branch: `publish/now-${stamp(now)}`,
      title: `${isNew ? "New" : "Fix"} Now ${date}`,
      body: [
        "Opened from /admin/now. It merges by itself once the Test check passes (decisions 0021 and 0055).",
        "",
        ...files.map((f) => `- File: \`${f.path}\` (${isNew ? "new" : "edited"})`),
      ].join("\n"),
    });
    try {
      await enableAutoMerge(env, pr);
    } catch (error) {
      log("auto-merge failed", error);
      const body = html`<h2 class="admin-title">Pull request opened</h2>
        ${alert(
          html`<strong>It will not go live by itself:</strong> auto-merge could not be turned on${step(error)}. Merge the
            pull request yourself once the checks are green.`,
        )}
        <p><a class="btn" href="${pr.url}">Open the pull request</a></p>`;
      return await adminPage(env, { title: "Pull request opened", current: "now", body });
    }
    log("entry published");
    return await sent(env, isNew ? "Published" : "Saved", pr.url);
  } catch (error) {
    if (error instanceof GitHubError && error.status === 409 && error.step === "write file") {
      // Changed between the check above and the write: GitHub refused to overwrite it.
      log("publish conflict");
      return await refuse(conflict);
    }
    log("publish failed", error);
    return await refuse(
      html`<strong>Could not open the pull request${step(error)}.</strong> Your texts are still in the form below: try
        again.`,
      502,
    );
  } finally {
    await env.DB.prepare("DELETE FROM publishing WHERE path = ?1").bind(FOLDER).run();
  }
}

const conflict = html`<strong>Not published: Now changed on GitHub since you opened this page.</strong> Nothing was
  overwritten. Your texts are still in the form below. Copy them, <a href="/admin/now">open the current version</a>, and
  make your change there again.`;

const sent = (env: Env, title: string, url: string, lead = ""): Promise<Response> =>
  adminPage(env, {
    title,
    current: "now",
    body: html`<h2 class="admin-title">${title}</h2>
      <p class="notice" role="status">
        ${lead}It will be live in a few minutes at <a href="/now">/now</a> and <a href="/it/now">/it/now</a>.
      </p>
      <p class="fine">
        It goes live once the checks pass. If it is still waiting after 15 minutes, <a href="/admin/now">the Now page</a>
        shows it as needing attention, with the link: <a href="${url}">the pull request</a>.
      </p>`,
  });
