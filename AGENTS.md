<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

## Product versioning

- Keep the app version in `package.json` synchronized with the root package entry in `package-lock.json`; the root layout displays this value in the app footer.
- During development, use SemVer build metadata as a small update counter: increment the suffix on each same-day update (for example, `1.0.2+1`, then `1.0.2+2`). On the next day with an update, bump the patch and restart the suffix at `+1` (for example, `1.0.3+1`). Keep both package files synchronized. Remove the build suffix when preparing a release.
- Change the major number only when the user explicitly asks for a major version update.
- Keep updates in the current `1.7.x` series unless the user explicitly requests a minor-version bump. Use patch updates by default, including for substantial changes. When a minor bump is explicitly requested, reset the patch and daily counter (for example `1.8.0+0`, displayed as `1.8.0.0`). The footer displays build metadata as a fourth numeric component.
- Add a dated entry to `CHANGELOG.md` for every user-visible change, including small fixes and UI adjustments. Keep each distinct change as its own bullet under the current development version; do not wait for a major update or replace detailed entries with a broad summary.
- When preparing a release, consolidate the development entries under the release version, remove the build suffix from both package files, and use those entries as the GitHub release notes. For a major or substantial update, push the release commit and tag and create or update the GitHub release as part of the same task. Do not describe a release as published until the remote tag and release are verified.

## UI preferences

- **Read `docs/design/DESIGN-LANGUAGE.md` before working on any screen.** It holds the current design language: glass over a colour wash, each screen's identity from its competence or the flag colours, the shared elements and animations, and how a screen adopts them. Where it and older notes disagree, it's newer.
- Never hardcode a visual element or colour. Use the shared system (`src/styles/tokens.css`, `materials.css`, shared components in `src/components/ui/`, `icons.ts`, `skill-appearance.ts`, the motion rules), or properly add the missing piece to it. `npm run check:design` must stay at 0 violations.
- Every labelled button has a leading icon; no text-only buttons. Soft green is the one exception to the no-green rule, for right answers only.
- All new app redesigns must follow the established Activities and Planner control style. Reuse the shared `ControlButton` and `ControlGroup` in `src/components/ui/ControlButton.tsx` for new controls, and match the existing Activity/Planner implementations when extending them.
- Use pill-shaped labelled buttons and filters, white primary actions with their leading icon in the screen's colour (never charcoal or a solid colour), and circular standalone icon buttons in the compact menu's style: a line icon in a tint on a soft circle or ring of that tint (see DESIGN-LANGUAGE.md, Icon buttons and marks). Group related utility icons in one rounded floating capsule with a neutral surface and a restrained shadow; do not give every icon its own rounded-square tile inside that capsule.
- Use standard Lucide icons consistently by action. Icon-only buttons must have meaningful accessible labels and hover/focus tooltips via `TooltipButton` (or `ControlButton` with `tooltip`). Keep visible text on the main action; use icon-only controls for familiar utilities such as refresh, settings, history, add, copy, and delete. Match selected, hover, focus, disabled, and dark-theme states across screens.
- Shared confirmation dialogs are the exception to labelled primary actions: use circular icon-only X (cancel) and checkmark (confirm) controls with accessible action labels and tooltips, neutral frosted glass, subtle motion, and reduced-motion support.
- Do not use green-tinted explanation/callout boxes or green accent borders on explanation panels. Prefer neutral surfaces and borders.
- Learning filter controls must be clickable across their whole label and surface, not just the icon.
- Controls in one row share one height; a pill or round icon button beside a `ControlGroup` takes `size="row"`.
- Keep selected and hovered controls readable in light and dark themes. Use inset focus rings in scrolling filter rows and utility capsules so their outlines are not clipped.

- Do not use coloured side borders on learning-point cards. Use small coloured category icons instead.

- Display cited learning terms with semantic inline emphasis instead of visible French guillemets or double-angle markers. Use the shared QuotedText/formatQuotedNodes presentation helper or the existing rich-text renderer, preserving source data and word interactions.
