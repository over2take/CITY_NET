# Contributing to CITY_NET

Thanks for wanting to help. Bug reports, fixes, features, docs and testing at your own table are all welcome.

## Before you start

- **A bug:** open an issue with the bug report form, with the steps that make it happen. A security problem goes through
  [SECURITY.md](SECURITY.md) instead, never a public issue.
- **A small fix:** just open a pull request.
- **A new feature, screen or library:** open an issue first, or ask on [Discord](https://discord.gg/Zc3GVztTAD), so nobody builds
  something that is already on its way or doesn't fit.

## Making a change

1. Fork the repo and create a branch off **`dev`**, the branch work goes into. `main` is what people have installed, and changes only
   when a version is released.
2. Set it up as in the README's manual install: `npm install` in `backend/` and `frontend/`, copy `backend/.env.example` to
   `backend/.env`, then `node server.js` in `backend/` and `npm run dev` in `frontend/`.
3. Add tests for what you change, and run the ones near it:

   | What | Where | Command |
   |---|---|---|
   | Backend tests | `backend/` | `npx vitest run <files>` |
   | Frontend tests | `frontend/` | `npx vitest run <files>` |
   | Types | `frontend/` | `npx tsc -b` |
   | Lint | `frontend/` | `npx eslint <files>` |

4. Add a line to `CHANGELOG.md` under `[Unreleased]`, in plain words (right after a release, add that heading at the top). A new, moved or removed file also goes in the README's Project
   Structure, which a test checks.
5. Open a pull request against **`dev`**, saying what changed, why, and how to try it.

House rules worth knowing: US spelling, theme colors only (all seven themes have to work), and no new library without asking.
[AGENTS.md](AGENTS.md) has the full list.

## Using an AI coding tool

You don't need one, and you may use one. These files are in the repo as tools to help contributors who do:

- **[AGENTS.md](AGENTS.md)**, for any AI coding tool (Cursor, Copilot, Codex, Claude Code and others): what the project is, its commands
  and its house rules. Claude Code reads it through [CLAUDE.md](CLAUDE.md).
- **[builder-piece](.claude/skills/builder-piece/SKILL.md)**, a skill for Claude Code: the steps for a System Builder change, from the
  branch to a pull request that is easy to review.
- **[mutation-check](.claude/skills/mutation-check/SKILL.md)**, a skill for Claude Code: breaks the new code on purpose, to see that the
  tests catch it. Its runner is a plain script, so it works without an AI tool too.

With another tool, or none, the two skills read as plain checklists. Whatever you use, you are still the one who has read, understood
and tested what you send.

## What happens next

The tests run on every pull request. On your first one, a maintainer may have to start them. A maintainer reviews it, may ask for
changes, and merges it. It then goes out in a development build, and to everyone with the next version.

## License

CITY_NET is under the [GNU Affero General Public License v3.0](LICENSE). By sending a contribution you agree that it is under the same
license, and that you have the right to give it. You keep the copyright on what you wrote. Art, music, fonts or code by someone else
needs a license that allows this, named in the pull request. Please don't send text or art copied from a published game's books.

Everyone taking part follows the [code of conduct](CODE_OF_CONDUCT.md).
