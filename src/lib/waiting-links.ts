/**
 * In journal entries, a link to an entry not written yet is plain text on the page, and a link again on the first
 * build where that entry exists (decision 0057). The owner leaves such links as reminders; the file keeps them.
 *
 * Only `/<slug>` and `/it/<slug>` can wait, and only when the slug could be an entry's: any other address stays a link,
 * so the smoke test still fails when it is broken. Each waiting link is printed by the build, where a typo shows.
 */
import { existsSync } from "node:fs";
import { basename, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { RESERVED_SLUGS } from "../../scripts/lib/content-check.ts";
import { collectionDir } from "../../scripts/lib/content-root.ts";
import type { MdastPlugin } from "./entry-line-breaks.ts";

const ENTRY_ADDRESS = /^\/(it\/)?([a-z0-9]+(?:-[a-z0-9]+)*)(?:[?#].*)?$/;

/** True when the address is an entry's and this build has no entry or page there. */
export function isWaiting(url: string): boolean {
  const [, it, slug = ""] = ENTRY_ADDRESS.exec(url) ?? [];
  if (!slug || RESERVED_SLUGS.includes(slug)) return false;
  const file = `${it ? "it" : "en"}/${slug}.md`;
  return !existsSync(new URL(file, collectionDir("journal"))) && !existsSync(new URL(file, collectionDir("pages")));
}

export function waitingLinks(fileURL: URL): MdastPlugin {
  const path = fileURLToPath(fileURL);
  const entry = `${basename(dirname(path))}/${basename(path)}`;
  return {
    name: "waiting-links",
    link(node, ctx) {
      const url = node.url ?? "";
      if (isWaiting(url)) {
        console.warn(`Waiting link in ${entry}: ${url} has no page yet, so it is plain text`);
        ctx.replaceNode(node, [...(node.children ?? [])]);
      } else if (!/^(?:[/#?]|[a-z][a-z0-9+.-]*:)/i.test(url)) {
        // Only a warning: a failure would hold every later publish until the published entry is corrected.
        console.warn(`Broken link in ${entry}: "${url}" must start with https:// or with /`);
      }
    },
  };
}
