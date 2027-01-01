/**
 * The one Worker. It runs first on every HTML request (run_worker_first in
 * wrangler.jsonc) and never on /_assets/*. Routes:
 *   POST /api/comment, POST /api/report      public forms (forms.ts)
 *   /admin, /admin/*                         Access JWT checked first (access.ts), then admin/
 *   everything else                          the static page, rewritten (page.ts)
 * Cron: daily retention and weekly backup (scheduled.ts). See decision 0017.
 */
import { verifyAccess, type Identity } from "./access.ts";
import { MODERATION_SCRIPT, NOW_SCRIPT, WRITE_SCRIPT } from "./admin/client.ts";
import { moderationAction, moderationPage } from "./admin/moderation.ts";
import { nowAction, nowForm } from "./admin/now.ts";
import { upload } from "./admin/upload.ts";
import { notifyStuck, referenceJson, writeAction, writeForm } from "./admin/write.ts";
import { handleComment, handleReport, readForm, wantsJson } from "./forms.ts";
import { adminHeaders, withHeaders } from "./headers.ts";
import { log } from "./log.ts";
import { pageHeaders, plain, servePage } from "./page.ts";
import { isDaily, QUARTER_HOURLY, runScheduled } from "./scheduled.ts";
import { required } from "./secrets.ts";
import { checkCsrfToken } from "./tokens.ts";

const SCRIPTS = new Map([
  ["/admin/write.js", WRITE_SCRIPT],
  ["/admin/moderation.js", MODERATION_SCRIPT],
  ["/admin/now.js", NOW_SCRIPT],
]);

/** /admin in any case or encoding: /ADMIN, /%61dmin, /admin/… all count. */
export function isAdminPath(pathname: string): boolean {
  let path = pathname;
  try {
    path = decodeURIComponent(pathname);
  } catch {
    // An undecodable path is still checked as written.
  }
  return /^\/+admin(\/|$)/i.test(path) || /^\/+admin(\/|$)/i.test(pathname);
}

const isApiPath = (pathname: string): boolean => /^\/+api(\/|$)/i.test(pathname);

async function api(request: Request, env: Env, ctx: ExecutionContext, path: string): Promise<Response> {
  if (path !== "/api/comment" && path !== "/api/report") return plain(env, 404, "Not found");
  if (request.method !== "POST") return plain(env, 405, "Method not allowed", { Allow: "POST" });
  const response =
    path === "/api/comment" ? await handleComment(request, env, ctx) : await handleReport(request, env, ctx);
  // Redirects and plain errors get the site headers here; servePage() already set its own.
  if (response.status === 303) return withHeaders(response, { ...pageHeaders(env), "Cache-Control": "no-store" });
  return response;
}

async function admin(request: Request, env: Env, ctx: ExecutionContext, url: URL): Promise<Response> {
  const identity = await verifyAccess(request, env);
  if (!identity || !env.FORM_HMAC_KEY) {
    log(identity ? "config missing" : "access denied");
    return new Response("Forbidden\n", {
      status: 403,
      headers: { "Content-Type": "text/plain; charset=utf-8", ...adminHeaders(env.SITE_ENV) },
    });
  }
  const response = await adminRoute(request, env, ctx, url, identity);
  return withHeaders(response, adminHeaders(env.SITE_ENV));
}

async function adminRoute(
  request: Request,
  env: Env,
  _ctx: ExecutionContext,
  url: URL,
  identity: Identity,
): Promise<Response> {
  const path = url.pathname.replace(/\/+$/, "") || "/";
  const method = request.method;
  const notFound = () => new Response("Not found\n", { status: 404, headers: { "Content-Type": "text/plain" } });

  if (method === "GET" || method === "HEAD") {
    if (path === "/admin") return moderationPage(env, identity, url);
    if (path === "/admin/write") return writeForm(env, identity, url);
    if (path === "/admin/write/reference") return referenceJson(env, url);
    if (path === "/admin/now") return nowForm(env, identity);
    const script = SCRIPTS.get(path);
    if (script) return new Response(script, { headers: { "Content-Type": "text/javascript; charset=utf-8" } });
    return notFound();
  }

  // Every change carries a CSRF token bound to this Access user, and comes from this origin.
  const origin = request.headers.get("Origin");
  if (origin !== null && origin !== url.origin) return new Response("Forbidden\n", { status: 403 });

  if (method === "PUT" && path === "/admin/upload") {
    const token = request.headers.get("X-CSRF-Token") ?? "";
    if (!(await checkCsrfToken(required(env.FORM_HMAC_KEY), identity.sub, token)))
      return new Response("Forbidden\n", { status: 403 });
    return upload(request, env);
  }
  if (method !== "POST" || !["/admin/action", "/admin/write", "/admin/now"].includes(path)) return notFound();
  const form = await readForm(request, 512 * 1024);
  if (!form) return new Response("Bad request\n", { status: 400 });
  if (!(await checkCsrfToken(required(env.FORM_HMAC_KEY), identity.sub, form.get("csrf") ?? "")))
    return new Response("The page was open too long. Go back, reload it and try again.\n", { status: 403 });
  if (path === "/admin/now") return nowAction(env, identity, form);
  return path === "/admin/action"
    ? moderationAction(env, identity, url, form, wantsJson(request))
    : writeAction(env, identity, form);
}

export default {
  async fetch(request, env, ctx): Promise<Response> {
    const url = new URL(request.url);
    if (isAdminPath(url.pathname)) return admin(request, env, ctx, url);
    if (isApiPath(url.pathname)) return api(request, env, ctx, url.pathname.toLowerCase());
    if (request.method !== "GET" && request.method !== "HEAD")
      return plain(env, 405, "Method not allowed", { Allow: "GET, HEAD" });
    return servePage(request, env, ctx);
  },

  async scheduled(controller, env): Promise<void> {
    if (controller.cron === QUARTER_HOURLY) {
      await notifyStuck(env, controller.scheduledTime);
      if (!isDaily(controller.scheduledTime)) return;
    }
    await runScheduled(controller, env);
  },
} satisfies ExportedHandler<Env>;
