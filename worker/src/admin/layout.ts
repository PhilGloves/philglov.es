/** The admin page shell: site stylesheet, the admin bar (on /admin/write and /admin/now only a link back to /admin,
 * 0048), phone-first markup from /styleguide (Admin). */
import { adminHeaders } from "../headers.ts";
import { html, Safe } from "../html.ts";
import { manifest } from "../manifest.ts";

export type Section = "comments" | "reports" | "write" | "now";

export interface Counts {
  comments: number;
  reports: number;
}

export async function adminPage(
  env: Env,
  options: {
    title: string;
    current: Section;
    counts?: Counts;
    body: Safe;
    /** Each admin page loads at most its own script, served by the Worker behind Access. */
    script?: "write" | "moderation" | "now";
    status?: number;
  },
): Promise<Response> {
  const { stylesheets } = await manifest(env);
  const nav = (section: Section, href: string, label: string | Safe) =>
    html`<li>
      <a href="${href}" ${section === options.current ? new Safe(' aria-current="page"') : ""}>${label}</a>
    </li>`;
  const counts = options.counts;
  const page = html`<!doctype html>
    <html lang="en">
      <head>
        <meta charset="utf-8" />
        <meta name="viewport" content="width=device-width, initial-scale=1" />
        <meta name="robots" content="noindex, nofollow" />
        <title>${options.title} · philglov.es admin</title>
        ${stylesheets.map((href) => html`<link rel="stylesheet" href="${href}" />`)}
        ${options.script ? html`<script src="/admin/${options.script}.js" defer></script>` : ""}
      </head>
      <body class="admin">
        ${
          options.current === "write" || options.current === "now"
            ? html`<nav class="admin-back" aria-label="Admin">
              <a href="/admin"
                ><svg class="arr arr--left" viewBox="0 0 20 14" aria-hidden="true" focusable="false">
                  <path d="M1 7h17M12 1.5 18 7l-6 5.5" fill="none" stroke="currentColor" stroke-width="1.6" /></svg
                >Admin</a
              >
            </nav>`
            : html`<div class="admin-bar">
              <b>philglov.es admin</b>
              <nav class="admin-nav" aria-label="Admin">
                <ul>
                  ${nav(
                    "comments",
                    "/admin#comments",
                    counts ? html`Comments (<span data-count="comments">${counts.comments}</span>)` : "Comments",
                  )}
                  ${nav(
                    "reports",
                    "/admin#reports",
                    counts ? html`Reports (<span data-count="reports">${counts.reports}</span>)` : "Reports",
                  )}
                  ${nav("write", "/admin/write", "Write")} ${nav("now", "/admin/now", "Now")}
                </ul>
              </nav>
            </div>`
        }
        <main class="admin-main" id="main">${options.body}</main>
      </body>
    </html> `;
  return new Response(page.value, {
    status: options.status ?? 200,
    headers: { "Content-Type": "text/html; charset=utf-8", ...adminHeaders(env.SITE_ENV) },
  });
}

/** Plain text keeps its line breaks: escaped, then each newline becomes <br>. */
export const multiline = (text: string): Safe => new Safe(html`${text}`.value.split("\n").join("<br>"));

export const when = (ms: number): string => new Date(ms).toISOString().slice(0, 16).replace("T", " ");
