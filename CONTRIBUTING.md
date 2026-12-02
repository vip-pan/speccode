# Contributing to speccode

This repo is dogfooded by speccode itself — every change walks the full SDD chain. Contributing means walking the same workflow.

## Development setup

1. Clone the repo.
2. Run `bash support/install-skills.sh` to install the `speccode-workflow` skill into `.claude/skills/` (keeps the double-layer native chain, dogfood conventions, and release discipline available to Claude Code sessions in this repo).
3. Node ≥ 24 is required to run the engine and tests.

## Making a change

Spec changes go through the `speccode/changes/` workflow:

1. `/speccode:exploring` — think on trunk; conclusions stay in the session context and become checklist material.
2. `/speccode:creating-feature` — the entry for every change: a numbered feature branch in its own worktree with a tracked checklist.
3. `/speccode:creating-worktree` — inside the feature worktree, cut the sub-change branch (`worktree/<id>-<title>`).
4. `/speccode:proposing` — land the four proposal docs and set the tier (1/2/3).
5. Tier 1: `/speccode:applying`; Tier 2/3: `/speccode:writing-plans` → `/speccode:executing-plans` (or `subagent-driven-development`); Tier 3 adds `/speccode:brainstorming` before writing-plans.
6. `/speccode:requesting-code-review` → `/speccode:receiving-code-review`.
7. `/speccode:syncing` → `/speccode:archiving` → (optional `/speccode:testing`) → `/speccode:finishing-worktree` (local squash onto the feature branch) → `/speccode:finishing-feature` (the single PR to `main`, for every feature).

## Running tests

```bash
node --test ./tests/*.test.mjs   # glob form (avoid Node v24 MODULE_NOT_FOUND)
```

## Release discipline

Bumping the version (`package.json`, `.claude-plugin/plugin.json` and `.zcode-plugin/plugin.json` stay in sync) MUST be in the same commit/PR as the matching `CHANGELOG.md` section. Tag `v<version>` on trunk and create a GitHub Release whose notes are excerpted from the CHANGELOG section.

PRs to speccode, written with speccode, are welcome.
