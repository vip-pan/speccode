# speccode

**An end-to-end SDD (Spec-Driven Development) and automated development system for coding-agent CLIs — a pure-prose plugin core with a mountable engine.** The document flow runs the moment the plugin is installed (no engine on PATH needed); parallel-requirement orchestration mounts on demand via PATH or MCP. speccode turns multi-requirement parallel development, in-repo spec hosting, and a standardized PR flow into a default path — the full `/speccode:*` command set. Claude Code is the primary, dogfooded host, with adapters for Codex, Kimi Code, ZCode, OpenCode, and Pi (per-host status in [references/host-mapping/README.md](./references/host-mapping/README.md)). This repo dogfoods all of it.

[English](README.md) | [简体中文](README_CN.md)

[![license: MIT](https://img.shields.io/badge/license-MIT-blue.svg)](LICENSE) [![platform: macOS/Linux](https://img.shields.io/badge/platform-macOS%20%7C%20Linux-lightgrey)]() [![version](https://img.shields.io/badge/dynamic/json?url=https://raw.githubusercontent.com/vip-pan/speccode/main/.claude-plugin/plugin.json&query=$.version&label=version&color=blue)](https://github.com/vip-pan/speccode/releases) [![tests](https://github.com/vip-pan/speccode/actions/workflows/test.yml/badge.svg)](https://github.com/vip-pan/speccode/actions/workflows/test.yml) [![GitHub stars](https://img.shields.io/github/stars/vip-pan/speccode)]()

## Install

**1. Install the plugin** (the only step that is always required; the commands below are Claude Code's — other hosts start from [the host-mapping overview](./references/host-mapping/README.md)):

```bash
/plugin marketplace add vip-pan/speccode
/plugin install speccode@speccode
```

Requires [Node.js ≥ 24](#prerequisites) and `git`. Commands appear under the `/speccode:` prefix.

**2. Just start — most of speccode works now.** The whole document flow, plus `status`, `testing`, `init`, and `reset`, runs with no engine installed: the commands read the config with plain `cat`/`git`, write the minimal config by hand, and skip hooks. Only the four orchestration commands stop and ask for the engine, because branch numbering and the PR steps need it. Every change enters through `creating-feature`, one of the four — so in practice add the engine (step 3) before your first requirement; without it you can `init`, explore, check `status`, and `reset`, but the document flow needs a speccode-managed sub-change branch, and only the engine-backed commands create one.

| Capability | Full engine | Lite (no engine on PATH) |
|---|---|---|
| Exploring, the whole document flow, and every methodology command (exploring, proposing, brainstorming, planning, applying, SDD execution, review, syncing, archiving) | runs | runs — branch binding is plain `git`, hooks are skipped |
| `status`, `testing`, `init`, `reset` | runs | runs — config read with `cat` / written by hand, backups via `cp`, PR tool detected from the remote URL and `command -v` |
| `creating-feature`, `creating-worktree`, `finishing-worktree`, `finishing-feature` | runs | **aborts with install guidance** — branch numbering needs the engine (and, for `finishing-feature`, the PR steps too) |
| MCP front (verbs as tools) | available | not via PATH — the MCP channel is registered per host, and registering it alone does not take the skills out of lite |

Per-command detail: [design doc §11](./docs/DESIGN.md#full-engine-vs-lite-mode).

**3. Add the engine when you want orchestration** (numbered feature worktrees, sub-change branches, PR automation) — two coexisting channels: the **PATH channel** (`npm i -g speccode`, serving the bare `speccode` calls skills make; `bash scripts/install-shim.sh` from a checkout is the equivalent) and the **MCP channel** (per-host registration of `npx -y -p speccode speccode-mcp`, exposing the verbs as tools for the host's native agent; see [references/host-mapping/README.md](./references/host-mapping/README.md) for each host's install entry, tool mapping, MCP registration, and verification status). Maintainers: npm publishing is tag-triggered CI that authenticates by npm trusted publishing (OIDC) — no token secret; the package's Trusted Publisher on npmjs.com names `npm-publish.yml`.

## Prerequisites

- **Node.js ≥ 24** — the engine runs on Node (pure ESM, zero third-party deps)
- `git`
- `gh` CLI (GitHub) or `glab` CLI (GitLab) — optional; when absent, `init` offers to set `pr_tool` to `none` and commands print the equivalent command for you to run manually
- **Windows is not supported** — macOS / Linux only

## Quickstart (5-Minute Minimal Loop)

1. [Install](#install) the plugin.
2. Run `/speccode:init` in your project to initialize configuration. (No engine install needed for the document flow — orchestration commands guide you when they need one.)
3. Run `/speccode:creating-feature` to create the requirement: a numbered feature branch in its own worktree, holding a tracked checklist. (First orchestration command — needs the engine.)
4. Run `/speccode:creating-worktree` inside that worktree to cut the first sub-change branch and get baseline tests green.
5. Run `/speccode:status` to see the whole picture.

For the full path from requirement to PR, see [The Basic Workflow](#the-basic-workflow).

## What Lands in Your Repo

- `speccode/` — spec documents and checklists: the checklists at `features/<slug>/feature.md`, plus `changes/`, `spec/`, and `archive/`. **Git-tracked**: they live on every branch and ride the PR chain up to trunk. Progress lives here too — in checklist rows and `Speccode-Sub` commit trailers — not in any side-car state.
- `.speccode/` — runtime data: config, its backups, SDD and brainstorm artifacts — and, under the default `worktree_dir` (`.speccode/worktrees`), the feature and sub-change worktrees themselves. **Untracked by design** — never committed, and speccode never adds it to your `.gitignore` (when the worktree directory sits inside the repository and is not ignored, `init` and `creating-feature` suggest adding that directory yourself). That's why the `git clean` warning below matters.

## Why speccode

- ✅ **Parallel multi-requirement development** — a two-layer topology: every requirement gets a feature worktree that holds only its checklist; implementation happens on sub-change branches cut from it (`worktree/<id>-<title>`, several in parallel). No registry: worktree ownership is decided by path, so requirements never interfere with each other.
- ✅ **In-repo document hosting** — spec documents and feature checklists (under `speccode/features/`, `changes/`, `spec/`, `archive/`) are tracked on every branch and committed on save, riding the PR chain up to trunk. The checklist is the bookkeeping: change records, confirmation gates, and landing trailers are all plain git.
- ✅ **Standardized workflow** — the full `/speccode:*` command set + lifecycle hooks (16 fixed events) turn team conventions into executable primitives.
- ✅ **Works without the engine** — the SDD document flow plus `status`, `testing`, `init`, and `reset` run end-to-end with `speccode` off PATH; requirement consults prefer the session's visible code intelligence tools with a plain-reading fallback; only the four orchestration commands abort, with install guidance.
- ✅ **MCP front** — a stdio MCP server mirrors the CLI verbs 1:1 as tools and self-reports its contract version — same engine, two interchangeable fronts.
- ✅ **Self-hosting automated development** — this repo develops itself with speccode (dogfood): every change walks the full SDD chain, the spec master and archive live in-repo, and a dev-workflow skill automates the repo's own process. A working reference for an automated development system, not just a plugin to install.

## The Basic Workflow

1. **exploring** — clarify the requirement; the exit confirms its shape (single / several independent / large) and every shape leads to the next step.
2. **creating-feature** — the entry for every change: a numbered feature branch in its own worktree with a tracked checklist (sub-change rows prefilled).
3. **creating-worktree** — cut a sub-change branch from the feature branch into its own worktree; baseline tests green.
4. **proposing** — land proposal / design / specs / tasks documents; commits on save; the exit assigns a tier.
5. **applying** (tiny changes) or **writing-plans + subagent-driven-development / executing-plans** — implement.
6. **requesting-code-review** — dispatch a review subagent; process feedback technically.
7. **syncing → archiving** — merge the delta into the spec master, archive the change.
8. **finishing-worktree** — confirmation gate, test gate, then a local squash onto the feature branch with a `Speccode-Sub` trailer; the checklist row flips to `done`. Run **testing** first if you need integration coverage.
9. **finishing-feature** — once every row is `done` or `cancelled` (and no change record is pending), archive the checklist and open the single PR → trunk.

[Choose a test flow](./docs/DESIGN.md#test-flow) before landing.

- A. Local checks. Leave `test_branch` unset. After archiving the sub-change, run `/speccode:finishing-worktree` for local checks and landing without CI, extra flags or a test branch.
- B. Temporary integration. With `test_branch` unset, only an explicit `/speccode:testing` prepares a temporary checkout based on trunk for integration before landing. The generic branch is `test/<default-branch>`. Codex generates `<prefix><id>-speccode-test` using the host prefix and a fresh ID.
- C. Shared testing. In `/speccode:init`, set `test_branch` to an existing branch such as `staging`. After archiving, follow the recommendation to run `/speccode:testing`. Start from the latest remote tip and merge the feature first, then selected sub-changes. For CI, confirm the target and verified SHA before a normal push. Never force-push, delete or rebuild the shared branch.

## See It in Action

![speccode demo: init, creating-feature, creating-worktree, the document flow, status, finishing-worktree, finishing-feature — one session from init to PR](./docs/assets/demo.gif)

*Condensed replay — a real session includes Claude thinking between commands.*

```console
$ /speccode:init                      # write the minimal config marker
✓ config ready: pr_tool=gh, worktree_dir=.speccode/worktrees
$ /speccode:creating-feature          # numbered feature worktree + checklist
✓ feature/7c3e9b1a-checkout-api in its own worktree, checklist committed
$ /speccode:creating-worktree         # sub-change branch cut from the feature
✓ worktree/7c3e9b1a-checkout-api in its own worktree, baseline tests green
$ /speccode:proposing                 # the document flow (proposing, applying, review) is condensed into two lines here
✓ proposal/design/specs/tasks committed on save
$ /speccode:applying                  ✓ implemented, ticked, reviewed
$ /speccode:status                    # read-only, location-aware
  feature/7c3e9b1a-checkout-api   1 sub-change · in_progress · no pending confirmations
$ /speccode:finishing-worktree        # local squash onto the feature branch
✓ squashed with Speccode-Sub trailer, checklist row -> done
$ /speccode:finishing-feature         # the single PR to trunk
✓ checklist archived, PR opened -> main
```

## Commands at a Glance

| Group | Commands |
|---|---|
| Lifecycle | `init` `exploring` `creating-feature` `creating-worktree` `testing` `finishing-worktree` `finishing-feature` `status` `reset` |
| Document flow | `proposing` `brainstorming` `writing-plans` `applying` `syncing` `archiving` |
| Methodology | `subagent-driven-development` `executing-plans` `dispatching-parallel-agents` `test-driven-development` `systematic-debugging` `requesting-code-review` `receiving-code-review` `verification-before-completion` |

See [design doc §2 command table](./docs/DESIGN.md#2-command-quick-reference) for each command's purpose and prerequisites.

The flow is tiered by requirement size: tiny changes can take Tier 1 (after proposing, `/speccode:applying` implements tasks.md item-by-item by hand), small-to-medium ones go `writing-plans` + SDD/`executing-plans`, and complex ones brainstorm first.

## Two-Layer Branch Topology

```
every requirement (single sub-change or large — same shape):
origin/<trunk> ── feature/<id>-checkout ──┬── worktree/<id>-cart      (sub-change worktrees; parallel or serial)
   ▲        checklist only, in its        └── worktree/<id>-payment
   │        own worktree                       │  document flow + implementation happen on this layer
   │                                           └── /speccode:finishing-worktree: local squash + Speccode-Sub trailer → checklist row done
   │                                           (/speccode:testing on demand → temporary or shared branch)
   └── /speccode:finishing-feature: gates → archive the checklist → single PR → trunk
     speccode/ spec documents and checklists are tracked on every branch and ride the PR up to trunk
```

Multi-repository requirements can pass `--id <8-hex>` to `/speccode:creating-feature` (and Codex `create-feature`) so every repository shares the same 8-hex feature-id across branches, checklists, and PRs. See [design doc §3](./docs/DESIGN.md#3-two-layer-branch-topology) for the full topology and key points. `/speccode:status --repos ../api ../ui --id abcdef12` reads only the listed repositories without saving paths. In proposing, the contract owner maintains the contract; peers reference it by Feature-ID and document local decisions. Hooks preserve a valid feature_id, otherwise derive it from feature_branch then worktree_branch, omitting it if unknown.

## How We Compare

| Capability | speccode | [superpowers](https://github.com/obra/superpowers) | [spec-kit](https://github.com/github/spec-kit) | [BMAD Method](https://github.com/bmad-code-org/BMAD-METHOD) | ad-hoc |
|---|---|---|---|---|---|
| Two-layer branch topology (feature worktrees + sub-change branches, parallel) | ✅ | — | — | — | — |
| In-repo spec document hosting (tracked on all branches) | ✅ | partial | partial | partial | — |
| Multi-host install (6 coding agents) | ✅ (Claude Code dogfooded; per-host status in host-mapping) | ✅ | ✅ (cross-agent CLI) | ✅ (installer + plugin marketplaces) | — |
| Works without its engine (lite document flow, status, testing) | ✅ | — | — | — | — |
| Engine as MCP server (1:1 tools + contract version) | ✅ | — | — | — | — |
| SDD methodology (explore / document / plan / execute / review) | ✅ (self-contained port) | ✅ (source) | ✅ (own toolkit) | ✅ (own system) | — |
| Lifecycle hooks (16 fixed events) | ✅ | — | partial (extension hooks) | — | — |
| Standardized PR/MR flow | ✅ | partial | — | — | — |

Where ad-hoc conventions leave "where do docs go / which branch to cut / who opens the PR" to human memory, speccode turns all three into a default path.

## Philosophy

Test-driven · systematic over improvisation · reduce complexity · evidence over assertions · don't be overconfident (ask first when unsure)

## Documentation Map

| Document | Contents |
|---|---|
| [Design Doc](./docs/DESIGN.md) | Full command reference, two-layer topology, checklist bookkeeping, full-engine vs lite mode, risks, installation & updates (plugin design document) |
| [CHANGELOG](./CHANGELOG.md) | Release history (Keep a Changelog): Chinese entries, each release topped by a one-line English summary (the earliest releases excepted) |
| [Host mapping](./references/host-mapping/README.md) | Per-host install entries, tool mapping and verification status for the six supported coding agents |
| [AGENTS.md](./AGENTS.md) | Development documentation (source of truth; `CLAUDE.md` is a thin Claude Code shell): three-layer architecture, testing conventions, speccode workflow |
| `support/` | Dev-workflow skill (true source) and helper scripts — `speccode-workflow` installed to `.claude/skills/` via `support/install-skills.sh` for Claude Code lazy-loading |
| `speccode/spec/` · `speccode/archive/` | SDD spec master and archive of every change — the system's own living documentation |

## ⚠ Before You Run `git clean`

`.speccode/` is untracked by design and **not** added to `.gitignore` — `git clean -fdx` will delete your speccode config, its backups, and the SDD / brainstorm artifacts; even `-fd` without `-x` still deletes the config, its backups, and `brainstorm/` — only the self-ignored `sdd/` is spared. Nothing about a requirement's progress is lost: checklists and landing trailers are tracked in `speccode/`. Prefer a dry-run first (`git clean -n`) or exclude the path explicitly. See [design doc §14](./docs/DESIGN.md#14--important-warning) for the full details.

## Contributing

This repo is dogfooded by speccode itself — see [CONTRIBUTING.md](./CONTRIBUTING.md) for the full workflow. Spec changes go through the `speccode/changes/` workflow, so contributing means walking the same workflow (exploring → creating-feature → creating-worktree → proposing → implementation → review → syncing → archiving → finishing-worktree → finishing-feature). PRs to speccode, written with speccode, are welcome.

After cloning, run `bash support/install-skills.sh` to install this repo's development-workflow skill into `.claude/skills/` (keeps the `speccode-workflow` skill — the two-layer native chain, dogfood conventions, and release discipline — available to Claude Code sessions in this repo).

## License

MIT, see [LICENSE](./LICENSE).
