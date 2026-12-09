# Club Resources

Independent organization charts for [WE Bots](https://webotsuwo.github.io/club-resources/webots/org-structure/) and [CHRC](https://webotsuwo.github.io/club-resources/chrc/org-structure/), with a shared viewer and editor.

## Editing

See [Editing and permissions](EDITING.md) for editor setup, people, categories, shared subteams, draft recovery, and publishing.

Charts open with every branch expanded and the full chart fitted to the available screen space, including on mobile. Rows are derived from reporting relationships. Top-level roles form a forest, so a president and faculty advisor can sit beside each other without an invented reporting line. Each other position has one manager; circular reporting is rejected. No manual ranks, seniority flags, particular titles, root counts or real-world rosters are required.

A role can contain several people, each with their own name, email, Discord username, and optional Discord profile ID. Empty assignment lists mean an unassigned role. Role cards have a fixed size; longer people lists scroll within the card. Hiring is independent of assignment.

Categories provide names and colors. Removing a category that is in use requires choosing another category for all its roles and subteams; unused categories can be deleted immediately. At least one category is required.

Subteams are terminal, name-only member bubbles. Their parent role IDs can include multiple leaders, but a bubble is rendered once. Subteams cannot contain assignments or become parents, so their shared connections cannot introduce reporting cycles.

## Implementation

| File                        | Responsibility                                                                                             |
| --------------------------- | ---------------------------------------------------------------------------------------------------------- |
| src/model.ts                | Version 2 schema, validation, legacy reading, contact links, category/role removal, stable club paths.     |
| src/layout.ts               | Forest layout, shared subteam connections, uniform card dimensions, collision avoidance.                   |
| src/Chart.tsx               | React/SVG graph, compact people cards, contacts, hiring, search, category filters, branches, pan and zoom. |
| src/Editor.tsx              | Roles, per-person contacts, reporting relationships, category management and shared subteam editing.       |
| src/App.tsx                 | Public loading, authentication, undo/redo, local drafts, export, preview mode and publishing.              |
| src/github.ts               | GitHub permission checks, validated snapshots, UTF-8 encoding and file-SHA-guarded commits.                |
| scripts/validate-data.ts    | Validate both real JSON files before every production build.                                               |
| .github/workflows/pages.yml | Test pull requests and main; deploy main only after tests, build and browser checks pass.                  |

Each club owns its JSON at its org-structure/chart.json path. Version 2 retains the existing **people** key for positions, with an **assignees** array per position and a separate **subteams** array. IDs remain stable when names and titles change. Old version 1 snapshots and drafts are converted while loading, preserving their text and contacts. Obsolete rank and seniority fields are removed when older charts are read, without changing people or reporting lines.

Limits are 500 roles, 20 people per role, and 500 subteams. IDs, references, reporting relationships, cycles, field lengths, colors, and contact links are validated. Draft recovery permits unfinished text, while publishing and build validation remain strict.

## Development and preview

Requires Node.js 22 or later.

```sh
npm ci
npm run dev
npm test
npm run build
npx playwright install chromium
npm run test:browser
```

Open /webots/org-structure/ or /chrc/org-structure/. Browser tests use their own preview server on port 5182, leaving a personal preview on port 5181 undisturbed.

Append **?preview=1** for a safe interactive demo. **Edit chart** needs no token in preview mode, and **Save preview** saves only in that browser. Preview mode never requests GitHub credentials or sends publish requests. **Reset preview** returns to the local source data. Saved preview changes are used only while their source chart still matches, so a new source version is visible after rebuilding.

tests/data.test.ts validates only the structure of real charts. Feature tests use synthetic fixtures from tests/fixtures/chart.ts. Never freeze live titles, names, counts or reporting lines in tests. Browser tests mock both GitHub and fallback JSON; no test publishes to the real repository.

## Publishing and access

Normal public pages are read-only. Authorized editors connect with a scoped GitHub token; the token stays in memory. GitHub enforces repository write access and token Contents write permission. Access applies to both clubs because they share one repository.

Publish validates and commits only the current club's JSON to main through the Contents API, using the file's original SHA to reject stale overwrites. **Saved to GitHub** confirms the commit; deployment follows after the workflow succeeds. Public viewers load current validated GitHub data, with deployed JSON as a fallback during outages or rate limits. That fallback can be older after a failed deployment. Infrastructure, permission or unrelated code failures require a maintainer, but routine roster changes require no code or test edits.

Select GitHub Actions as the Pages source. The workflow runs unit/data/API/layout tests, the validated TypeScript/Vite build, and Chromium browser tests on pull requests and main. Only main uploads a Pages artifact and deploys. Browser failure artifacts are retained for diagnosis.

## Embedding

```html
<iframe
  src="https://webotsuwo.github.io/club-resources/webots/org-structure/?embed=1"
  title="WE Bots organization"
  style="width:100%;height:760px;border:0"
  loading="lazy"
></iframe>
```

Replace webots with chrc for CHRC. Embeds omit navigation and the editor entry point. Existing public routes remain stable.

## History

Extracted from WEBotsUWO/webots-discord-bot/org-structure on 2026-09-13. The original repository retains history and a redirect; Discord posting integration remains with the bot.
