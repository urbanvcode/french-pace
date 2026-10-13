<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Product versioning

- Keep the app version in `package.json` synchronized with the root package entry in `package-lock.json`; the root layout displays this value in the app footer.
- During development, use SemVer build metadata as a small update counter: increment the suffix on each same-day update (for example, `1.0.2+1`, then `1.0.2+2`). On the next day with an update, bump the patch and restart the suffix at `+1` (for example, `1.0.3+1`). Keep both package files synchronized. Remove the build suffix when preparing a release.
- Change the major number only when the user explicitly asks for a major version update.
- For a substantial overhaul, bump the minor and reset patch and daily counter (for example `1.1.0+0`, displayed as `1.1.0.0`). The footer displays build metadata as a fourth numeric component.

## UI preferences

- Do not use green-tinted explanation/callout boxes or green accent borders on explanation panels. Prefer neutral surfaces and borders.
- Learning filter controls must be clickable across their whole label and surface, not just the icon.

- Do not use coloured side borders on learning-point cards. Use small coloured category icons instead.
