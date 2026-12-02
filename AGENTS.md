<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Versioning & Release Notes for Bug Fixes

Whenever asked to fix bugs in this repository, always increment the patch version (for example, `1.7.0` → `1.7.1`, `1.7.1` → `1.7.2`, and so on) and write release notes documenting the fixes across:

1. `package.json` (`"version"`)
2. `src/lib/app/releases.ts` (`APP_VERSION` and a new top `ReleaseNote` entry in `RELEASES`)
3. `e2e/phase9.spec.ts` (expected `Version v<version>` assertion)
