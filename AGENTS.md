<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Product versioning

- Keep the app version in `package.json` synchronized with the root package entry in `package-lock.json`; the root layout displays this value in the app footer.
- Bump the patch number for each bug fix or small feature (for example, `1.0.1`).
- Bump the minor number for a group of features or a substantial update, resetting the patch to zero (for example, `1.1.0`, then use `1.1.x` for subsequent small updates).
- Change the major number only when the user explicitly asks for a major version update.
