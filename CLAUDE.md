# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

@AGENTS.md

开发文档真源在 `AGENTS.md`(跨宿主,含全部架构说明、常用命令与关键不变量);本文件只是 Claude Code 薄壳,MUST NOT 在此复制 AGENTS.md 正文(防双头漂移)。Claude Code 专属注意事项:

- 命令正文裸调 `speccode <verb>`(经 `bin/speccode` wrapper 依赖插件 `bin/` 进 PATH,仅 Claude Code 启用本插件时生效;其他宿主由各自 adapter 提供 PATH shim);手动调试用 `node bin/speccode.mjs <verb> --cwd .`。
- 本仓自用的 `speccode-workflow` skill 经 `bash support/install-skills.sh` 安装到 `.claude/skills/`,供 Claude Code 会话懒加载(首次 clone 或 `support/` 有改动后重跑)。

<!-- codemap:start -->
## Codemap MCP

**[Important!!!] Whether in the parent agent or in a subagent, always use codemap MCP tools instead of Grep/Read tools. Only fall back to Grep/Read when codemap is unavailable.**

### Tools

| Tool | Use case |
|------|----------|
| `search_code` | Fuzzy keyword or concept search (FTS + vector). For exact name lookup, use find_symbol. |
| `find_symbol` | Exact/prefix/suffix name lookup. Use when you know the symbol name. |
| `get_symbol_detail` | Get a symbol's location, signature, docs, and body. |
| `get_call_chain` | Trace upstream callers and/or downstream callees. |
| `get_type_hierarchy` | Class/interface parent and child hierarchy. |
| `get_dependencies` | Find all symbols that reference a given symbol. |
| `get_graph_stats` | Graph statistics: file/symbol/edge counts. |
| `search_knowledge` | Business rules and architecture docs from codeindex. |
| `run_native_query` | Discover engine/schema, then run native SQL (SQLite) or Cypher (LadybugDB). Count/aggregate structural queries: "how many functions in X?", "which class has most methods?", duplicate names, cross-cutting analysis. |


**Name resolution:** Pass `symbol_name` — simple name (`parse_config`) or qualified (`ClassName.method`). No module prefix needed. `ClassName:method` (Lua) and `ClassName::method` (C++/Rust) forms resolve automatically. **Symbol ID:** `filepath:kind:scopedName` (e.g. `player.py:method:Player.attack`, `models.py:class:Outer.Inner`)

**Slash commands:** `/codemap-exploring`, `/codemap-debugging`, `/codemap-impact-analysis`

### Rules

- **After `get_symbol_detail`: edit immediately.** Do NOT re-Read the same file.
- **Use `search_code` first**, not broad `find_symbol` prefix queries.
- **Use batch queries:** `search_code({matches: ["A", "B"]})`, `find_symbol({symbol_name: ["X", "Y"]})`.
- **For obvious single-file bugs: skip codemap.** Error → Read → Edit.
- **Counting or aggregation questions** (how many, which has most, rank by): use `run_native_query`, NOT read/grep. First discover engine and schema with run_native_query action=schema.
- **Framework call gaps:** use `codemap-rule-authoring` for evidenced event/dispatch/routing conventions; validate the rule and inferred calls.
- **If a subagent is needed, use `general`, not `explore`** (`explore` does not support MCP and cannot call codemap tools).

<!-- codemap:end -->
