import tseslint from "typescript-eslint";
import astro from "eslint-plugin-astro";

export default tseslint.config(
  {
    ignores: [
      "dist/",
      ".astro/",
      ".wrangler/",
      "node_modules/",
      "worker/worker-configuration.d.ts",
      ".lighthouseci/",
      ".lighthouseci-seo/",
      "test-results/",
      "playwright-report/",
      // Claude Code: local settings and other sessions' worktrees, with their own copies of the repo.
      ".claude/",
      // A design tool's local output in the owner's checkout (never committed).
      ".impeccable/",
      "DESIGN.md",
      "PRODUCT.md",
    ],
  },
  ...tseslint.configs.strict,
  ...astro.configs.recommended,
  {
    rules: {
      // Never ship console noise; scripts may log.
      "no-console": ["error", { allow: ["warn", "error"] }],
    },
  },
  {
    files: ["scripts/**/*.ts"],
    rules: { "no-console": "off" },
  },
);
