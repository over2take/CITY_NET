# CITY_NET: notes for AI coding agents

Here to help contributors who use an AI coding tool, whichever one it is (Claude Code reads it through
`CLAUDE.md`). `CONTRIBUTING.md` comes first, and the person using the tool answers for what it makes.

A shared city map for tabletop games, with tokens, character sheets, shops, a bank and dice, run
by a GM for their players. Since Phase 1 a **System Builder** lets a GM make any game's rules:
words, parts, stats and formulas, rolls, choices, rests, conditions.

The builder's plan and its mockups live in `docs/`, which is gitignored and exists only on the
main developer's machine. If you don't have it, don't go looking for it: ask the owner, and work
from the code, `CHANGELOG.md` and the README.

- `backend/`: Node + Express + Socket.IO, SQLite. The builder's rules are `backend/systemBuilder/`.
- `frontend/`: React + TypeScript + Vite. Pure logic sits in `frontend/src/sheets/`, and the
  components only draw it.
- `e2e/`: Playwright browser journeys against the real backend and frontend (`e2e/README.md`).

## City generation

**City Gen 2.0 containment (standing owner rule).** Put new V2 generation logic in `frontend/src/cityGen/v2/`. Start with `roads/corridor.ts`, `crossings/flyover.ts` and `presets/metropolis.ts`. Add capability folders only when needed. Keep shared stages pure and typed. Presets select stages, dimensions and defaults. Reuse existing pure geometry and seed helpers. Keep UI, rendering, network calls, persistence and manual tool behavior outside the planners.

**V2-only scope.** Classify code by actual callers before moving it. Keep shared behavior and data in place, including PERIMETER lot subdivision, zoning, roads, water, bridge geometry, collision, RNG, tower fitting, manual architecture catalogs and library models. Split mixed files at the V2-only decision or placement rule. V2 may use shared helpers. Keep legacy generation independent of V2. Only the public pipeline and METROPOLIS registration connect those paths. Preserve existing saved formats and keep the boundary tests in both directions.

Keep `cityGen/index.ts` as the public entry point. Limit changes outside V2 to integration, compatibility, tests and focused legacy fixes. Migrate existing stages incrementally. Preserve legacy layouts, saved maps, crossing appearances and random draw order. Give new optional stages independent seed streams. Compare full seeded outputs and the next RNG draw before and after moves. Test two configurations and production wiring. Run `v2Boundary.test.ts` and shrink its legacy list as files move. Never expand the list to bypass containment.

**City Gen 2.0 crossings (standing owner direction).** Name new city branches `CG/<name>`. Leave legacy generators, manual tools and existing saved crossings unchanged. Keep the familiar generator UI, terminology and presets as the starting point. Extend controls only for new V2 capabilities.

Plan crossings with streets before placing buildings. V2 owns candidate selection, dimensions, connections and clearance. Reuse shared geometry and seed helpers. Never route V2 through legacy bridge siting or repair its output after placement. Ordinary water bridges end at the first river-facing sidewalk on each bank. Keep the connection through each waterfront intersection at street level. A crossing that skips the first road must clear the full road and its traffic underneath. Only deliberate urban overpasses carry a road above other streets and land farther inland. Preserve surface connections and verify traffic, grades and supports at both ends.

Use docs/city-generation-reference/Crossing-Study.html as the functional and visual guide when present. Deliver reviewable generation capabilities in order, starting with river crossings and urban overpasses, then continuous elevated routes, regional networks and interchanges. Check clearance throughout. Keep cosmetic detailing separate. Show the owner a reproducible seed and the visible result at review.

City branches come off `dev` and go into `dev`, as all work does, unless a maintainer names another branch. Read docs/handoff-map.md and docs/city-generation-framework.md when present. Preserve this rule in future handoffs.

## Commands

| What | Where | Command |
|---|---|---|
| Backend tests | `backend/` | `npx vitest run [files]`. Vitest, never `npx jest`. |
| Timing check | `backend/` | `TEST_SLOW_DB=1 npx vitest run [files]`: every database answer a few ms late, as on CI. Run it on a socket test before pushing. |
| Frontend tests | `frontend/` | `npx vitest run [files] --maxWorkers=2` |
| Frontend typecheck | `frontend/` | `npx tsc -b`. Plain `tsc --noEmit` checks nothing here. |
| Frontend lint | `frontend/` | `npx eslint <files>` |
| Browser journeys | `e2e/` | `npx playwright test tests/<file> --workers=1 --retries=0` |
| Mutation check | root | `node scripts/mutation-check.js <plan.json>` (see `.claude/skills/mutation-check/SKILL.md`) |
| Changelog entry | root | `node scripts/changelog-add.js "### Added" <entry.md>` |

Check a test run by its exit code, not its summary line: Vitest can print every test green and
still exit 1 on an error outside a test. In a socket test, wait for exactly what you then check
(`until`, `expect.poll`), never for something written before it: a sheet saved, then a log line, a
token or a message read straight after, passes here and fails now and then on CI. The person you're working for is usually on the same
machine, so go easy on it: `--maxWorkers=2`, one headless browser, a small viewport, and stop
servers when done. Their dev server and live database (`backend/city.db`) are theirs: never use them
for tests. The journeys start their own servers on ports 5055 and 5174.

## House rules

- **Git:** never push to `main` or `dev`. Work goes in small pieces, one branch each off `dev`, PR'd
  into `dev` unless a maintainer names another branch. Wait for a piece to be merged before starting the next one,
  with no stacked branches. No AI co-author trailers or "generated with" footers.
- **Every piece** follows `.claude/skills/builder-piece/SKILL.md`: tests, a mutation check, the
  upload paths, the docs, then a compare link and what to try.
- **US spelling** everywhere (color, armor), as the code's own names are.
- **Themes:** all 7 must work. Only theme variables, never a hard-coded color: `--green`, `--cyan`,
  `--black`, `--dark-green`, `--danger`, `--warning`, `--grid-section`, `--grid-cell`,
  `--panel-bg`. Portal floating UI into `themeRoot()` (`frontend/src/utils/themeRoot.ts`), never
  `document.body`, or it falls outside the theme.
- **Builder names:** a name beside its field in a grid is `<FieldName beside>` (`HelpHint.tsx`), never
  placed by hand with padding. The clicks sweep fails a name or column head more than 4px out of line.
- **A change to the character sheet** goes everywhere a sheet is drawn, in the same PR: SHEET.EXE and the
  CHARACTER_SHEET tab (`usePlayerSheet`), an NPC's (`NpcSheetWindow`, `ControlledNpcSheetWindow`), one put
  away (`PutAwaySheetWindow`, read-only), and the builder's two: TRY IT (`TryItPage`) and the CHARACTER SHEET
  page's preview (`SheetPreview`). A new prop or callback on `SheetRenderer` reaches none of them by itself:
  pass it in each, or say in the PR why not.
- **Windows:** use `DraggableWindow`, named like a program (`SHOP.EXE · VIC'S ARMS`), and
  `TerminalWindow` for a window with several parts. Prefer folders in an existing window over new
  windows. Keep rules in tested pure modules.
- **Line endings:** the source is CRLF. A script that edits files reads them as LF and writes CRLF
  back. On Windows, don't pass quoted code to `node -e` from PowerShell: write a script file.
- **Lint:** react-refresh allows no hooks or other exports beside an exported component, so hooks go
  in `frontend/src/hooks/`.
- **README Project Structure:** When adding, renaming, moving or removing source or test files,
  update the Project Structure tree in `README.md` in the same change. Before pushing, run
  `npx vitest run __tests__/readme_structure.test.js --maxWorkers=2` from `backend/` and verify exit code 0.
- **`RELEASE_NOTES.md`:** what the update notice shows. When a change is something a GM or player would
  notice and tell a friend about, add or reword a line under the coming version, in plain words, 12 lines at
  most. A new version number needs its own heading there (`releaseNotes.test.js`).
- **New libraries:** ask first, and add each to the README's Tech stack table in the same PR.
- **Frontend tests and backend code:** a frontend test may load a backend module only if that
  module needs no third-party package (CI's frontend job has none).
  `frontend/src/__tests__/crossBoundaryImports.test.ts` checks it.
- **Changing a message:** grep the tests for the old words before pushing. Tests pin messages word
  for word.

## Browser journeys

- **On CI they run in twelve parts at once**, split test by test, each part on a fresh database. So
  every test stands alone: never lean on what an earlier test made.
- Give each test its own system and player names: tests in a part share a database, and a system's
  name is unique. `backend/__tests__/e2e_names.test.js` checks it.
- CI is several times slower than a desktop, so wait for what you expect (`expect`, `expect.poll`),
  never for a fixed time. A builder draft saves itself 5 s after the last edit: wait for
  `save-status` to say `· SAVED` before reading it through the API.
- Look up a status within its panel, never across the whole page: each formula box has a
  `role="status"` words line.
- A new builder page, tab or panel joins `tests/builder-clicks.spec.ts` in the same PR. A new thing
  the GM makes gets its own short journey. Each option a GM can set is proven at the table once,
  tracked in `e2e/COVERAGE.md`.
