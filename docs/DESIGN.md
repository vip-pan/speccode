# speccode

[English](DESIGN.md) | [简体中文](DESIGN_CN.md)

> User-facing docs (installation / Quickstart / comparison & positioning) live in the root [README.md](../README.md); this document is the plugin design document.

## 1. What is speccode

speccode is a workflow orchestration plugin for coding-agent CLIs — Claude Code as the primary, dogfooded host, with adapters for Codex, Kimi Code, ZCode, OpenCode, and Pi (per-host install status in Section 11's multi-host table) — that turns the practices previously held together by manual convention — parallel development of multiple requirements, spec document hosting, and a standardized PR/MR flow — into executable primitives exposed as `/speccode:*` slash commands.

**Who it's for**: small teams or solo developers running **multiple requirements in parallel inside the same repo** — when you need to run several requirements at once, split a large requirement into sub-changes that land as one release, and don't want to keep second-guessing "where do the docs go", "which branch do I branch from", "who opens the PR" — speccode offers an end-to-end default path.

speccode ships the complete SDD methodology (explore → document → plan → subagent execution → review → finish) plus lifecycle hooks. The branch topology is **two-layered** and the same for every requirement: a feature branch in its own worktree holding only a tracked checklist, and sub-change branches cut from it for the implementation (Section 3). There is **no side-car state, and session memory is retired**: a requirement's identity, landing target and progress are derived read-only from branch names, the checklists, `Speccode-Sub` commit trailers, and `git worktree list` (Section 8). The engine is deliberately small — PR tooling, hooks, atomic config writes and the MCP front end; everything else is plain git plus documents. The methodology is ported from superpowers (v6.2.0) and self-contained inside the plugin, so target projects have **zero external dependencies**.

## Dependencies & Prerequisites (applies to the whole document)

- `git` (the core: worktree / merge / rebase and every other operation is built on git)
- `gh` CLI (GitHub remote) or `glab` CLI (GitLab remote) — optional; used to create/query PRs/MRs; when not installed, `pr_tool` degrades to `none` (init tells you so), and commands print the equivalent command for you to run manually instead of failing
- Node.js **≥ 24** (the engine runs on Node; pure ESM, zero third-party dependencies)

## Table of Contents

1. [What is speccode](#1-what-is-speccode)
2. [Command Quick Reference](#2-command-quick-reference)
3. [Two-Layer Branch Topology](#3-two-layer-branch-topology)
4. [Development Workflow](#4-development-workflow)
5. [Documentation Layout](#5-documentation-layout)
6. [The `.speccode/` Directory Structure](#6-the-speccode-directory-structure)
7. [Hooks](#7-hooks)
8. [Checklist as the Bookkeeping](#8-checklist-as-the-bookkeeping)
9. [Code Intelligence Tools](#9-code-intelligence-tools)
10. [Risks & Mitigations (R1–R15)](#10-risks--mitigations-r1r15)
11. [Installation & Updates](#11-installation--updates)
12. [Philosophy](#12-philosophy)
13. [Open Issues](#13-open-issues)
14. [⚠ Important Warning](#14--important-warning)

## 2. Command Quick Reference

Lifecycle:

| Command | Purpose | Prerequisite (branch to run on) |
|---|---|---|
| `/speccode:init` | Initialize/update: detect the PR tool from the remote URL and confirm it with the user; ask for the worktree directory, optional `test_branch` and hooks; write the minimal `.speccode/config.json` (config v3); back up an existing config first; probe the repository's squash-merge setting | Any branch (first run usually on trunk) |
| `/speccode:exploring` | Explore a requirement (produces no documents; conclusions live in the session context and become checklist material; code intelligence tools preferred; ends with the three-way requirement-shape confirmation, all of which lead to creating-feature) | trunk (warning only elsewhere) |
| `/speccode:creating-feature` | The entry for every change: a numbered feature branch (`feature|bugfix|refactor|chore/<8-hex id>-<title>`) in its own worktree, holding the tracked checklist with prefilled `planned` sub-change rows; never pushes | Any checkout (changes no existing HEAD) |
| `/speccode:creating-worktree` | Add a sub-change: cut `worktree/<id>-<title>` from the feature branch, flip the checklist row to `in_progress`, project setup and baseline tests | Inside the feature worktree |
| `/speccode:testing` | Optional real merges and tests in a temporary or shared environment (`--ask`, `--clean`) | A sub-change worktree, the feature worktree, or pick a feature |
| `/speccode:finishing-worktree` | Confirmation gate and test gate, then a local squash onto the feature branch with a `Speccode-Sub` trailer, retest, checklist row → `done`, clean up; stateless `--resume`; discarding requires the literal word `discard` | Inside the sub-change worktree |
| `/speccode:finishing-feature` | The finale for every feature: gate (every row `done`/`cancelled`, each `done` row with its trailer; no pending change record) → archive the checklist → single PR to trunk (blocks until merged) → clean up; stateless `--resume`; small fixes after the archive go straight onto the feature branch (§8) | Inside the feature worktree |
| `/speccode:status` | Read-only, location-aware report (inside a sub-change / inside a feature / trunk overview) derived from git and the checklists, with a config summary line; identical with or without the engine | Anywhere |
| `/speccode:reset` | Reset the environment: refuse while worktrees under `worktree_dir` exist (the test worktree excepted); ask field by field whether to clear config; back up; remove those worktrees; ask whether to wipe leftover and artifact directories | No in-flight worktrees |

Documentation flow (every step commits on save):

| Command | Purpose | Prerequisite (branch to run on) |
|---|---|---|
| `/speccode:proposing` | Land the four document types (proposal/design/specs/tasks) into `speccode/changes/<slug>/propose/`; the exit assigns a tier (Tier 1/2/3) into the proposal.md frontmatter `tier:` field; light mode (empty specs delta) may omit design.md/specs/ | a sub-change branch |
| `/speccode:brainstorming` | Socratic design refinement; designs land in `brainstorm/` and are written back into propose/ to keep them consistent | a sub-change branch |
| `/speccode:writing-plans` | Detailed implementation plan (brainstorm/ first, propose/ as fallback), lands in `plan/` | a sub-change branch |
| `/speccode:applying` | Manual executor for Tier-1 changes: implement tasks.md item-by-item (no plan), tick + bookkeeping commit, mandatory code review | a sub-change branch |
| `/speccode:syncing` | Merge the spec deltas into the `speccode/spec/` main spec (absorbs leftover brainstorm material; idempotent) | a sub-change branch |
| `/speccode:archiving` | Archive: move changes/<slug>/ into `speccode/archive/<YYYY-MM-DD>-<slug>/` | a sub-change branch |

Methodology:

| Command | Purpose | Prerequisite (branch to run on) |
|---|---|---|
| `/speccode:subagent-driven-development` | Dispatch a fresh subagent per task + double review + final review of the whole team; ledger recovery | a sub-change branch (uses the plan) |
| `/speccode:executing-plans` | Execute the plan in batches within this session, with human checkpoints | a sub-change branch (uses the plan) |
| `/speccode:dispatching-parallel-agents` | Concurrent subagent workflow (independent failure domains) | — |
| `/speccode:test-driven-development` | RED-GREEN-REFACTOR loop (with iron rules and an anti-pattern table) | — |
| `/speccode:systematic-debugging` | 4-stage root-cause process + defense in depth + conditional-wait techniques | — |
| `/speccode:requesting-code-review` | Dispatch a review subagent (spec compliance + code quality) | — |
| `/speccode:receiving-code-review` | Handle review feedback technically (no performative agreement) | — |
| `/speccode:verification-before-completion` | Evidence before assertion: verification must run before declaring anything done | — |

## 3. Two-Layer Branch Topology

```
origin/<trunk> (trunk; spec documents and archive tracked; name resolved at runtime, never stored)
   │
   │  /speccode:creating-feature (every requirement; one feature worktree each, several can run in parallel)
   ▼
feature/<id>-checkout        ← feature branch in its own worktree (<worktree_dir>/feature/<id>-checkout); holds ONLY the checklist
   │                           speccode/features/<id>-checkout/feature.md (summary · conventions · sub-change table · change records)
   │
   │  /speccode:creating-worktree (cut from the feature branch; parallel or serial sub-changes)
   ├──────────────────────────────┬──────────────────────────────┐
   ▼                              ▼                              ▼
worktree/<id>-cart          worktree/<id>-payment          worktree/<id>-search    ← sub-change branches, each in its own worktree
   │  The documentation flow (proposing → brainstorming → writing-plans → applying → … → syncing → archiving)
   │  and the implementation happen on this layer
   └── /speccode:finishing-worktree: confirmation gate + test gate → local squash + Speccode-Sub trailer → checklist row done
   │       (/speccode:testing on demand → temporary or shared branch)
   ▼
feature/<id>-checkout        (the feature head advances; a row counts as landed only when its Speccode-Sub trailer is on this branch)
   │
   │  /speccode:finishing-feature (gate → archive the checklist → single PR → trunk)
   ▼
origin/<trunk>               (the whole requirement lands in one PR; the feature branch stays as history)
```

Key points:

- **trunk**: the trunk branch (name resolved at runtime via the `default-branch` verb: `origin/HEAD` → local `main` → local `master` → `"main"`), spec documents tracked.
- **Feature branches** `<type>/<8-hex id>-<title>` (`type` ∈ `feature`, `bugfix`, `refactor`, `chore`): created by `/speccode:creating-feature` as a worktree under `worktree_dir`, holding only the checklist document. A feature never holds implementation; the main checkout's HEAD is never taken over, which is what lets several requirements run in parallel. For multi-repository requirements, sibling repositories may pass `--id <8-hex>` (validated and uniqueness-checked per repository via `new-branch-id --id` or Codex `create-feature <type> <slug> [id]`, failing closed without falling back to random) to share one feature-id while keeping independent titles and autonomous checklists. `/speccode:status --repos ../api ../ui --id abcdef12` reads only the listed repositories without saving paths. In proposing, the contract owner maintains the contract; peers reference it by Feature-ID and document local decisions. Hooks preserve a valid feature_id, otherwise derive it from feature_branch then worktree_branch, omitting it if unknown.
- **Sub-change branches** `worktree/<id>-<title>`: cut from the feature branch by `/speccode:creating-worktree`; the parent is expressed by the id in the name. A single sub-change carries the feature's title.
- **No registry**: a feature's identity is the branch that carries the checklist; a sub-change's identity is its row in the checklist's sub-change table; "landed" means a `Speccode-Sub: <branch>` trailer on the feature branch. Worktree ownership is decided by path (under `worktree_dir`), never by branch-name prefixes. Unnumbered `<type>/<slug>` branches from before this design are still accepted as legacy integration branches until the in-flight ones finish.
- **`speccode/` documents are tracked on every branch** and ride the PR chain up to trunk.

## 4. Development Workflow

The default path from requirement to delivery — the same for every feature:

1. `/speccode:exploring` — explore the requirement on trunk; conclusions stay in the session context and are handed over as checklist material; the exit runs the **requirement-shape confirmation** with three outcomes: a single normal requirement / several independent normal requirements / a large requirement (one feature, several sub-changes). All three lead to the next step.
2. `/speccode:creating-feature` — create the feature worktree and its checklist (prefilled `planned` rows for the sub-changes).
3. `/speccode:creating-worktree` — inside the feature worktree, cut a sub-change branch; run baseline tests.
4. `/speccode:proposing` — land the four document types: proposal/design/specs/tasks; the exit assigns the change a tier (Tier 1 tiny / Tier 2 small-to-medium / Tier 3 complex, written to the proposal.md frontmatter `tier:` field) that routes the follow-up chain; light mode (empty specs delta) may omit design.md/specs/.
5. (Tier 3) `/speccode:brainstorming` — refine the design and write it back into propose/.
6. (Tier 2/3) `/speccode:writing-plans` — produce the detailed implementation plan.
7. `/speccode:applying` (Tier 1: implement tasks.md item-by-item by hand) or `/speccode:subagent-driven-development` / `/speccode:executing-plans` — execute (methodology commands such as `/speccode:dispatching-parallel-agents`, `/speccode:systematic-debugging`, `/speccode:verification-before-completion`, `/speccode:test-driven-development` are invoked as needed along the way).
8. `/speccode:requesting-code-review` — dispatch a review subagent; process feedback with `/speccode:receiving-code-review`.
9. `/speccode:syncing` — merge the deltas into the main spec.
10. `/speccode:archiving` — archive changes/<slug>/.
11. Run `/speccode:testing` if needed (see [Test flow](#test-flow)).
12. `/speccode:finishing-worktree` — confirmation gate (no pending change record tagged for this sub-change), test gate, local squash onto the feature branch with the `Speccode-Sub` trailer, retest, checklist row → `done`, clean up the sub-change worktree.
13. `/speccode:finishing-feature` — once every row is `done` or `cancelled` (each `done` row with its trailer) and no change record is pending: archive the checklist to `speccode/archive/<date>-<slug>-feature/`, open the single PR from the feature branch → trunk (blocks until merged), clean up the feature worktree. Small fixes between the archive and the merge are committed straight onto the feature branch (§8). The main checkout stays on trunk throughout.

### Test flow

- A. Local checks. Leave `test_branch` unset. After archiving the sub-change, run `/speccode:finishing-worktree` for local checks and landing without CI, extra flags or a test branch.
- B. Temporary integration. With `test_branch` unset, only an explicit `/speccode:testing` prepares a temporary checkout based on trunk for integration before landing. The generic branch is `test/<default-branch>`. Codex generates `<prefix><id>-speccode-test` using the host prefix and a fresh ID.
- C. Shared testing. In `/speccode:init`, set `test_branch` to an existing branch such as `staging`. After archiving, follow the recommendation to run `/speccode:testing`. Start from the latest remote tip and merge the feature first, then selected sub-changes. For CI, confirm the target and verified SHA before a normal push.

On first init, leave the answer blank to omit the key. Later runs keep the current value by default. Confirm changes or removal explicitly. To switch modes or targets, inspect the old checkout and save any files and commits you need elsewhere. Then run `/speccode:testing --clean` under the original configuration. On generic hosts, temporary cleanup uses `git worktree remove --force` and `git branch -D` after verifying ownership. Shared cleanup preserves the checkout if ownership is uncertain, files are dirty or unique commits remain unpublished. An explicit empty value, invalid short name, default branch or missing, ambiguous or unreachable target on `origin` stops the operation. Never fall back to temporary testing on invalid configuration.

Both integration flows use real merges in `<worktree_dir>/test/` on generic hosts. The local branch name stays independent of the shared target. Never force-push, delete or rebuild the shared branch. Block force pushes and deletion on the server and restrict branch creation because a normal push can recreate a target deleted after the final check. Rerun-only mode on a shared target neither merges nor pushes and can only inspect existing CI for that SHA.

Run selected local checks before pushing. If the target advances by fast-forward and sources stay unchanged, retry at most once from the new base. Merge the same commits in order, rerun checks and confirm the new SHA again before pushing. Stop on conflicts, rewritten history, further movement or failed checks. Selected CI and manual checks remain pending until results match the tested SHA and cover only that build.

On first delivery, after the gates pass and before checklist archival, `finishing-feature` compares the final feature with available build and coverage evidence. Mixed changes, partial coverage or later fixes may warrant a targeted regression run. Missing evidence means unverified. This reminder never blocks delivery or starts tests, and archived resumes skip it.

## 5. Documentation Layout

speccode's spec documents live in the repo's `speccode/` directory, **tracked on every branch**, and ride the PR chain up to trunk:

```
speccode/
├── features/<slug>/feature.md   # feature checklists (created by creating-feature; archived by finishing-feature)
├── changes/<slug>/          # in-progress requirement documents
│   ├── propose/             # proposal.md / design.md / specs/ / tasks.md (produced by proposing; in light mode design.md/specs/ may be omitted)
│   ├── brainstorm/          # design refinement documents (produced by brainstorming)
│   └── plan/                # implementation plan (produced by writing-plans)
├── spec/<capability>/       # main spec (where syncing merges deltas)
└── archive/<YYYY-MM-DD>-<slug>/   # archive (archiving moves the whole directory, never deletes)
```

Conventions:

- **Commit on save**: proposing / brainstorming / writing-plans / applying (per-item bookkeeping commits) / syncing / archiving each commit immediately after producing their documents, so document history and code history stay on the same branch, moving together.
- **Multi-round rebuilds of the same feature don't collide**: once changes/<slug>/ is archived the directory is freed, and the same slug can start a new round via proposing again; when rebuilding without archiving first, proposing asks "continue / archive first / cancel".
- **The checklist is the bookkeeping** (Section 8): sub-change rows, change records and confirmation gates are edited only on the feature branch, with path-limited commits.
- **Project knowledge is not stored by speccode**: the former in-repo knowledge set was retired; keep process knowledge in your instruction files (AGENTS.md / CLAUDE.md) or an external memory component. Business knowledge belongs to external RAG systems.

> Plugin-side helper resources: `references/` contains visual-companion (the visual companion for brainstorming, see `references/visual-companion.md`), review prompts, and debugging methodology; all tracked with the plugin source.

## 6. The `.speccode/` Directory Structure

```
.speccode/
├── config.json                          # the config (config v3), written by init / reset through the write-config verb
├── config.json.bak.<timestamp>          # explicit backup made before init / reset rewrite the config (backup-config verb; newest 5 kept)
├── sdd/                                 # SDD execution artifacts: task briefs / review packages / ledger (self-ignored via .gitignore)
└── brainstorm/                          # visual-companion artifacts for brainstorming
```

- **`config.json`**: the global static config — **config v3 is a marker, not an environment registry**: required fields are `version` (=3) and `initialized_at`; `init` additionally writes `pr_tool` (detected from the remote URL, confirmed with the user) and `worktree_dir` (default `.speccode/worktrees`, relative to the repository root); Optional `"test_branch": "staging"` selects the shared target. `hooks` exists only when the user configures it. `trunk` / `remote` / the code-intel tool registry / `language` are **retired** (historical deleted) fields: a leftover key from an older config generation is a plain unknown key — tolerated on read, never consumed — and vanishes the next time init rewrites the config wholesale. The trunk name is resolved at runtime via the `default-branch` verb, never stored in config. Commands read `worktree_dir` straight from the config and apply the same default with or without the engine; a relative `worktree_dir` is resolved against the repository root, which is why every command anchors paths with `git -C <main repo root>`.
- **`sdd/`**: SDD execution artifacts, belonging to the **current worktree root** (not the main repo root), cleaned up together with `git worktree remove`; self-ignored as well.
- **`brainstorm/`**: visual-companion artifacts; wiped by `reset` on request.
- **Legacy `state/` and `memory/`** directories from before the state-less design are read by nothing; `reset` offers to remove them.
- Every engine write to `config.json` uses the atomic "write a temp file + rename over" strategy to avoid half-written states when a process is interrupted. **Backups are not an automatic behavior of `write-config`**: `config.json.bak.<timestamp>` is produced by the init and reset flows explicitly calling `backup-config` before rewriting; backups rotate — each new backup keeps only the newest 5 `config.json.bak.*` siblings (prefix-scoped, nothing else is ever touched). Wholesale rewrites of the config happen only in `init` (fresh or idempotent) and `reset`; without the engine, the commands make the same backup with `cp` and write or edit the config by hand (the one exception to the atomic rule, see §11).

## 7. Hooks

The config's `hooks` field maps fixed lifecycle events to shell commands, triggered by commands via the `run-hook` verb at the corresponding node.

**16 fixed events** (closed enumeration; an unknown event name is not run — it returns `ok: true` with a `warning`):

| Event | Triggered by |
|---|---|
| `onExplored` | exploring |
| `onFeatureCreated` | creating-feature |
| `onWorktreeCreated` | creating-worktree |
| `onProposed` | proposing |
| `onBrainstormed` | brainstorming |
| `onPlanned` | writing-plans |
| `onTaskCompleted` | applying (per tasks.md item), subagent-driven-development / executing-plans (per task) |
| `onCodeReviewRequested` | requesting-code-review |
| `onCodeReviewCompleted` | receiving-code-review |
| `onTestMerged` | testing (after the real merges) |
| `onTested` | testing (per test-source result) |
| `onWorktreeFinished` | finishing-worktree |
| `onPrOpened` | finishing-feature |
| `onFeatureFinished` | finishing-feature |
| `onSynced` | syncing |
| `onArchived` | archiving |

**payload**: the hook command reads a single line of JSON from **stdin**, with fields `event`, `timestamp` (ISO 8601 UTC), `repo_root`, `cwd`, `command`, plus `feature_branch` / `worktree_branch` / `pr_number` / `task` / `worktree_branches` / `test_branch` / `source` / `result` when available (`pr_number` only with PRs — finishing-feature). stdin is normally a plain file (a stream again only when no private directory can be created), so a hook must not branch on its kind (`[ -S /dev/stdin ]`, `[ -s /dev/stdin ]`); reading it to EOF behaves as before.

**Failure semantics: warn-only**. Each hook has a 30-second timeout; whether the hook is missing, times out, exits non-zero, or throws, `run-hook` always exits 0, with the error folded into the `hook` field of the returned JSON — **a hook can never interrupt the main command**. Without the engine, hooks are skipped silently.

**Usage example** (IM notification stub):

```json
"hooks": {
  "onPrOpened": "read -r p; curl -s -X POST https://im.example.com/notify -H 'Content-Type: application/json' -d \"$p\"",
  "onFeatureFinished": "read -r p; echo \"feature done: $p\" >> /tmp/speccode-hooks.log"
}
```

**Threat model**: hooks execute via `sh -c` with the full permissions of the current user; the security rationale is in R11.

**Bundled tool-input sanitizer**: the plugin ships a PreToolUse hook (`hooks/hooks.json`)
that strips stray carriage returns (U+000D) from `AskUserQuestion` tool input before the
dialog renders — some model backends inject CRs into `tool_use` arguments, garbling
question text. Sanitization logic lives in `lib/sanitize.mjs` (pure function, unit-tested);
the hook shell is fail-open: any error passes the original input through untouched.

## 8. Checklist as the Bookkeeping

speccode keeps no state files; session memory is retired. Everything a command needs about a requirement's identity and progress is derived from git and from one tracked document per feature: the checklist `speccode/features/<slug>/feature.md`, created by `/speccode:creating-feature`, edited only on the feature branch (path-limited commits), archived by `/speccode:finishing-feature` to `speccode/archive/<date>-<slug>-feature/`.

- **Sections**: summary (goal, motivation, scope, out of scope, and optional related repositories with merge order for multi-repo requirements — the exploring hand-over), conventions (repo-specific agreements such as the test sources and test command), the **sub-change table**, notes left for proposing, and the **change records**.
- **Sub-change table**: one row per sub-change — title, branch, dependencies (`<sub-slug>` intra-repo or `<repo>:<sub-slug>` cross-repo, which `creating-worktree` prompts to confirm without reading external directories), status, note. Row states are `planned | in_progress | testing | done | cancelled`; `creating-worktree` flips a `planned` row to `in_progress` and fills in the branch name, `testing` flips it to `testing`, `finishing-worktree` flips it to `done` when the sub-change lands; `finishing-feature` includes `Feature-ID: <id>` in the PR body and reminds users of multi-repo PR alignment and merge order when related repositories are recorded.
- **Change records and confirmation gates**: a change record is a dated list entry; a parenthesised tag `(<sub-change>)` attributes it to a sub-change, no tag means feature-level. An unchecked `- [ ]` entry is a pending ruling — confirmed entries become `- [x]`, rejected ones become `- [x]` starting with「已驳回:」and stay. `finishing-worktree` refuses to land a sub-change that has a pending record tagged for it; `finishing-feature` refuses while any record is pending. Commands never edit the checklist's records on the user's behalf.
- **Landing = a trailer**: `finishing-worktree` squashes the sub-change onto the feature branch with a commit trailer `Speccode-Sub: <sub-change branch>`; "landed" is detected only by that trailer (`git log --grep='^Speccode-Sub: <branch>$'`, anchored), never by ancestry (squash drops it). The checklist row is a derived view of it; a mismatch is reported, never auto-repaired.
- **`status` derives everything read-only**: inside a sub-change it reports that sub-change's stage; inside a feature it reports row progress, checklist-vs-trailer consistency, pending records, the sub-change worktrees and the test branch; on trunk it lists the in-flight features (branches carrying a checklist whose name is not listed in any checklist's branch column — a single sub-change carries its feature's title and therefore a copy of the checklist) and flags worktrees under `worktree_dir` that belong to no feature.
- **Stateless resume**: `finishing-worktree --resume` and `finishing-feature --resume` re-derive their progress from trailers, checklist rows and the PR state every run; no suspended-operation field exists.
- **Fixes after the archive (the PR stage)**: between the archive and the merge, a small fix — a defect in what a landed sub-change delivered (a flaky test, a wrong assertion, a typo), or just syncing with trunk — goes straight onto the feature branch as an extra commit: no history rewrite, no `Speccode-Sub` trailer, trunk merged in rather than rebased (a conflicted merge is concluded without a path limit, and the record follows after it), a review only when engine code, command prose or behaviour changes (dropping, skipping or loosening a test counts as behaviour), and — when delivered content changed — one confirmed change record written into the archived checklist in the same commit (a pure sync writes none). Anything larger is not fixed in that PR: the command stops and leaves the choice to the user — merge first and open a new feature, or undo the archive by hand and go through a new sub-change.

## 9. Code Intelligence Tools

Code intelligence tools (code-graph / index-style MCP servers and CLIs) remain the **preferred consult-first helpers** for `/speccode:exploring`, `/speccode:proposing`, and `/speccode:brainstorming` — but the plugin does not manage them. The former init-time detection & registration flow — probing installed plugins, MCP configs, CLIs, and project directories, then registering the confirmed list into the config — was **retired in 2026-10** together with the config slimming. Consults are **session-visibility based**: commands use whatever code intelligence tools the current session actually exposes, and when a tool is missing or a call fails they fall back to plain code reading and never error out — code intelligence is an enhancement, not a dependency, and nothing about it is written to or read from the config.

The retired detection machinery left nothing behind: the worktree directory is read straight from the config (`worktree_dir`, default `.speccode/worktrees`) by every command that needs it — the same rule with or without the engine — and `init` / `creating-feature` suggest adding it to `.gitignore` when it sits inside the repository and is not ignored.

## 10. Risks & Mitigations (R1–R15)

> The numbering follows the historical risk table: R1 / R7 / R10 were retired together with the v0.1 four-layer topology (milestone branch layer + temporary wrap-up branches), see [CHANGELOG.md](../CHANGELOG.md); R2 / R9 / R12 were retired together with the state files. Retired entries keep their number so cross-references stay stable; the rest are kept and updated to the current commands.

- **R2 — ancestry checks can misjudge when cherry-picks cross features** → *Retired with the state files.* Worktree ownership is **path identification** (under `worktree_dir`) and "landed" is a commit trailer; no ancestry checks are performed.
- **R3 — during init's field-by-field idempotent flow, the user may accidentally change fields like `pr_tool`** → Mitigation: every changed field MUST show the `[old value] → [new value]` diff when confirming, and is only written after the user chooses "use the new value".
- **R4 — `.speccode/` is not in `.gitignore`, so `git clean -fdx` can wipe the config** → Mitigation: warned about in this document and the README; no forced protection at the command level (consistent with the principle that "the plugin doesn't modify `.gitignore` or override the user's git mechanisms"). What is lost is recoverable: the config by rerunning `init`; requirement progress never lived there (it is in tracked checklists and trailers). See Section 14's Important Warning.
- **R5 — the blocking wait for a PR merge times out after 30 minutes by default, which may not be enough for long PR reviews** → Mitigation: the timeout is a soft limit; on timeout the command prints the PR link and `--resume` continues later (it looks the PR up by head branch), and no suspended-state field is written, so the command never deadlocks permanently.
- **R6 — the worktree directory is configurable, defaulting to `.speccode/worktrees`** → Mitigation: a relative `worktree_dir` is resolved against the repository root by every command (`git -C <main repo root>` + absolute paths), and `.speccode/` is the untracked runtime-data domain; when the directory sits inside the repository and is not ignored, `init` and `creating-feature` suggest adding it to `.gitignore`.
- **R8 — cross-platform (Windows / macOS / Linux) path and command differences** → Mitigation: the implementation targets macOS / Linux first, and Windows support is out of scope; command implementations rely as much as possible on the cross-platform behavior of `git` / `gh` / `glab` itself rather than doing platform checks at the shell layer.
- **R9 — `pr_open` branches depend on reconciliation to advance** → *Retired with the state files.* A merged PR is detected by `finishing-feature --resume` (PR state by head branch); nothing needs advancing.
- **R11 — hooks execute via `sh -c` with the current user's full permissions** → Mitigation and threat model: ① failure semantics are warn-only (30s timeout, `run-hook` always exits 0), so a hook cannot break the main flow; ② `config.hooks` is safe because `.speccode/` is **untracked by convention** — a hook command can never enter someone else's repo via clone / PR / merge, and the only ways to write config are the local user's own `init` and `reset`; ③ hook payload values are structurally constrained by `slug.mjs` (type is a closed enum, the id is 8 lowercase hex characters, the title matches `[a-z0-9]+(-[a-z0-9]+)*`), and path-like fields are generated by the engine, containing no arbitrary user input.
- **R12 — concurrent memory writes are last-writer-wins** → *Retired with the state files.* There is no session memory to write.
- **R13 — trunk document churn** → spec documents are tracked on every branch, so multiple features landing in parallel keep changing `speccode/` on trunk and widen the merge-conflict surface. Mitigation: `syncing` only does **incremental, idempotent merges** (rerunning leaves no dirty changes); `archiving` **moves** whole directories rather than deleting, keeping review diffs clean and history traceable; documents ride the same PR as the code to trunk and are visible during review.
- **R14 — a single sub-change carries its feature's title, so its branch holds a copy of the feature checklist at its own path** → Mitigation: every "is this a feature?" test consults the checklists' **branch column first** and the checklist path second (`status`, `testing`, `finishing-worktree`), and in-flight features exclude branches listed in any checklist's branch column. Known corner: a half-created single sub-change whose checklist row was never flipped shows up as a second in-flight feature until the row is added — recoverable, and inherent to deriving everything from checklists without parsing branch names.
- **R15 — a sub-change worktree left behind after its feature's checklist was archived** (the branch still carries the old checklist copy) → it shows up in `status` as a feature instead of an unregistered worktree. Known corner, documented rather than patched: a namespace belt ("a `worktree/` name is always a sub-change") would contradict the rule that position is derived from checklists, not branch names.

## 11. Installation & Updates

The complete change log for every version lives in [CHANGELOG.md](../CHANGELOG.md) at the repo root.

### Upgrade actions

For users, a plugin upgrade is a set of Claude Code commands, not a fresh clone:

```text
/plugin marketplace update speccode   # refreshes the marketplace cache (git pull)
→ a plugin.json version change triggers the update check
→ /plugin install speccode@speccode   # update the installation when prompted
```

Note: GitHub Releases / tags are just release markers for humans and **trigger no automatic update**; the update check is driven entirely by the `plugin.json` version comparison after the marketplace git pull.

### Multi-host install entries

Claude Code is the primary host; five more hosts install from this same repository (thin per-host adapters using the shared `skills/` as their source). Entries marked unverified have not been verified on real machines — see `references/host-mapping/README.md` for the overview table and per-host mapping docs.

| Host | Entry | Mapping | Status |
|---|---|---|---|
| Claude Code | marketplace | native | primary, dogfooded |
| Codex | `node scripts/stage-codex.mjs <new-dir>` | `references/host-mapping/codex.md` | local CLI preview install verified; worktree lifecycle not yet available |
| Kimi Code | `.kimi-plugin/plugin.json` | manifest `skillInstructions` + mapping doc | install unverified |
| ZCode | `.zcode-plugin/plugin.json` (official six-key shape) | `references/host-mapping/zcode.md` | manifest schema / install route / skill frontmatter verified (2026-09-17); tool names unverified |
| OpenCode | `.opencode/INSTALL.md` | `references/host-mapping/opencode.md` | unverified |
| Pi | `.pi/extensions/speccode.ts` | `references/host-mapping/pi.md` | unverified (extension API assumed) |

### Engine mount channels

The engine reaches the skills through either of two channels (they can coexist):

- **PATH channel** (skills invoke the bare `speccode` verb): `npm i -g speccode` — or, from a checkout, `bash scripts/install-shim.sh`, or `node <repo>/bin/speccode.mjs` directly. One PATH channel per machine.
- **MCP channel** (the host's native agent consumes engine verbs as MCP tools): `npx -y -p speccode speccode-mcp`; per-host registration samples live in `references/host-mapping/`.

Publishing is tag-triggered CI (`v*` tags) that authenticates by npm trusted publishing (OIDC) — no token secret.

The engine is deliberately small — 11 verbs: PR tooling (`query-pr`, `repo-merge-config`), hooks (`run-hook`), atomic config writes (`read-config`, `write-config`, `backup-config`), the MCP front end's self-report (`contract-version`), branch naming (`new-branch-id`, `parse-branch`), the trunk name (`default-branch`), and `plugin-root` for locating bundled templates. Everything else — worktrees, the test branch, squash-landing, status, checklists — is plain git plus documents in the skills.

### Full Engine vs. Lite Mode

Every engine-calling command starts by probing `command -v speccode`. With the engine present, engine-calling skills call the verbs as written; without it (lite mode), the calls are replaced by a short degrade table that is byte-identical in every engine-calling skill:

| Verb | Lite fallback |
|---|---|
| `read-config` | `cat` the main-repo `.speccode/config.json` (missing = not initialized) |
| `write-config` | init and reset only: hand-write or hand-edit the config; no other write verb is available |
| `plugin-root` | two levels above the skill directory the host reports |
| `default-branch` | `git symbolic-ref --short refs/remotes/origin/HEAD`, then local `main`, then local `master`, else `main` |
| `run-hook` | skipped silently (hooks are warn-only anyway) |
| `backup-config` | `cp` the config to `config.json.bak.<timestamp>` (the engine's stamp format, newest 5 kept, skipped when there is no config) |
| `query-pr`, `repo-merge-config`, `new-branch-id`, `parse-branch` | **orchestration unavailable** — commands that depend on them abort and point at the install route (init alone skips its squash probe and continues) |

`worktree_dir` needs no row: commands read it straight from the config (default `.speccode/worktrees`) with or without the engine.

Per command:

| Command | Full engine | Lite (no engine) |
|---|---|---|
| `init` | writes config through the engine, backs up, probes the squash setting | runs: hand-written minimal config, `cp` backup, PR tool from `git remote get-url origin` + `command -v`; the squash probe is skipped |
| `reset` | reads, backs up and rewrites config through the engine | runs: `cp` backup, config edited by hand |
| `exploring` | fires the `onExplored` hook; resolves the trunk name | runs (hook skipped; trunk name per the anchor) |
| `creating-feature`, `creating-worktree` | numbered names, branch parsing | **aborts** — needs `new-branch-id` / `parse-branch` |
| `proposing`, `brainstorming`, `writing-plans`, `applying`, `executing-plans`, `subagent-driven-development`, `syncing`, `archiving`, `requesting-code-review`, `receiving-code-review` | branch binding, hooks (`brainstorming`, `executing-plans`, `subagent-driven-development` and `requesting-code-review` also read bundled templates via `plugin-root`) | runs: the branch is bound with plain `git rev-parse --abbrev-ref HEAD`; hooks skipped; `plugin-root` falls back to the skill directory |
| `dispatching-parallel-agents`, `test-driven-development`, `systematic-debugging`, `verification-before-completion` | bundled templates via `plugin-root` (`test-driven-development`, `systematic-debugging`), or no engine call at all (`dispatching-parallel-agents`, `verification-before-completion`) | runs: `plugin-root` falls back to the skill directory |
| `testing` | `default-branch`, hooks | runs: the core is plain git |
| `finishing-worktree` | branch parsing (the landing target comes from the branch name); squash and clean-up are plain git | **aborts** |
| `finishing-feature` | branch parsing, the PR; clean-up is plain git | **aborts** |
| `status` | `default-branch` and friends | runs, output identical to the full mode |

The four aborting commands print `本命令依赖编排引擎(<原因>),lite 模式不可用;已中止,未做任何改动` with the reason that is true for that command (branch numbering, plus the PR for finishing-feature), make no git change, and never offer a half-manual worktree or PR path — a half-built orchestration cannot be finished later.

### Upgrade notes for the state-less engine

The redesign is breaking; the CHANGELOG entries carry the details:

- `.speccode/state/` and `.speccode/memory/` are no longer read or written. Leftover directories are harmless; `/speccode:reset` offers to remove them, or delete them by hand.
- `creating-feature` is the entry for **every** change; `creating-worktree` cuts sub-change branches from the feature branch inside its worktree.
- `finishing-worktree` lands locally on the feature branch (no PR); `finishing-feature` opens the single PR to trunk for every feature.
- `config.language` is retired; `init` no longer asks.
- The in-repo `speccode/knowledge/` set is inert; move any content you still want into your instruction files or an external memory component.
- The MCP contract version was not raised since the previous release (it stays at 4; the state-less redesign itself raised it from 1): the knowledge, state, memory, and convenience tools stay retired — they answer `unknown tool`; see the CHANGELOG for the exact lists.

## 12. Philosophy

speccode's methodology commands inherit five working philosophies:

1. **Test-driven**
2. **Systematic over ad hoc**
3. **Reduce complexity**
4. **Evidence over assertion**
5. **Don't be overconfident (ask when unsure)**

## 13. Open Issues

- **Windows not supported**: the current implementation only covers macOS / Linux and does not handle Windows path separators, shell differences, etc. (see R8). Whether to repeat the "macOS / Linux only" note in every command file, or state it once — the current leaning is to state it centrally only in this document (this section + the dependencies block at the top) rather than repeating it in every command markdown file.

## 14. ⚠ Important Warning

The `.speccode/` directory is **not tracked by git and will not be added to `.gitignore`** in user projects — this is an explicit design decision of the plugin (speccode decouples from git's native mechanisms; all tracking management goes through explicit commands, and the plugin never edits `.gitignore` on the user's behalf).

**What this means**: if you run `git clean -fdx` in this repo, `.speccode/config.json`, its backups, `sdd/`, and `brainstorm/` are all treated as "untracked/ignored files" and deleted along with them — you lose the current speccode config and the SDD / brainstorm artifacts (corresponding to risk R4). You do **not** lose any requirement's progress: checklists and `Speccode-Sub` trailers are tracked in `speccode/`.

`git clean -fd` (without `-x`) is gentler: `sdd/` is judged ignored because of the plugin's self-written `.gitignore` (content `*`), so `-fd` spares it; but `config.json` and `config.json.bak.*` are still ordinary untracked files, and **`-fd` deletes them too**.

**Recommendations**:

- Before running any `git clean` variant, first confirm what `-x` and `-f` cover; if in doubt, dry-run with `git clean -n` first, or explicitly exclude the `.speccode/` path.
- If `config.json` really is lost, rerun `/speccode:init` to rebuild it. Nothing else needs rebuilding: a feature's progress is read from its checklist and trailers, both tracked.
