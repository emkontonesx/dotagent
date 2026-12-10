<div align="center">

# ◆ dotagent

**Write your AI coding agent rules and MCP configs once in `.agents/` — compile, lint, diff, and sync to Claude Code, Cursor, Windsurf, GitHub Copilot, Gemini CLI, and `AGENTS.md` with zero drift.**

[![npm version](https://img.shields.io/npm/v/dotagent-suite?style=flat-square&color=cb3837)](https://www.npmjs.com/package/dotagent-suite)
[![CI](https://github.com/emkontonesx/dotagent/actions/workflows/ci.yml/badge.svg)](https://github.com/emkontonesx/dotagent/actions/workflows/ci.yml)
[![Zero Runtime Dependencies](https://img.shields.io/badge/runtime%20deps-0-22c55e?style=flat-square)](package.json)
[![Node.js >= 18](https://img.shields.io/badge/node-%3E%3D18.18-38bdf8?style=flat-square)](package.json)
[![License: MIT](https://img.shields.io/badge/license-MIT-eab308?style=flat-square)](LICENSE)

<br />

![dotagent terminal preview](assets/terminal-preview.png)

</div>

---

## Why `dotagent`?

Modern teams use multiple AI coding agents on the same repository — Claude Code, Cursor, Windsurf, GitHub Copilot, Gemini CLI, and Codex. Very quickly, your repository accumulates 7 drifting files:

- `CLAUDE.md`
- `AGENTS.md`
- `.cursor/rules/*.mdc`
- `.windsurfrules`
- `.github/copilot-instructions.md`
- `GEMINI.md`
- `.mcp.json` / `.cursor/mcp.json` / `.vscode/mcp.json`

Someone updates a rule in `CLAUDE.md`, Cursor stays outdated, Copilot follows contradicting conventions, and nobody notices until code review.

**`dotagent`** gives your repo a **single source of truth** in `.agents/rules/` + `dotagent.json` and compiles every target editor file deterministically — with a built-in linter, token budget tracker, diff viewer, and `dotagent check` CI gate.

---

## Quick Start

```bash
# 1. Preview on a realistic showcase project (touches nothing on disk)
npx dotagent-suite demo

# 2. Initialize in your repo (auto-imports existing CLAUDE.md / AGENTS.md / .cursorrules / etc.)
npx dotagent-suite init

# 3. Compile all target files cleanly
npx dotagent-suite sync

# 4. Enforce zero drift & lint cleanliness in CI
npx dotagent-suite check
```

---

## Terminal Preview

```text
  ◆ dotagent v1.0.0   DEMO
  Universal AI Coding Agent Rules & MCP Config Compiler
  ────────────────────────────────────────────────────────────────────────────

  Rules    3 source rules  ·  ~181 tokens
  Targets  11 output files  ·  8 synced  ·  1 drifted  ·  2 missing

  Target        Output Path                             Rules    Tokens   Status
  ──────────────────────────────────────────────────────────────────────────────
  claude        CLAUDE.md                                   3       ~355   ▲ drifted
  agents-md     AGENTS.md                                   3       ~354   ✔ synced
  cursor        .cursor/rules/typescript-standards.mdc      1       ~155   ✔ synced
  cursor        .cursor/rules/security-guidelines.mdc       1       ~143   ✔ synced
  cursor        .cursor/rules/frontend-ui.mdc               1       ~145   ✔ synced
  windsurf      .windsurfrules                              3       ~353   ✔ synced
  copilot       .github/copilot-instructions.md             3       ~356   ＋ missing
  gemini        GEMINI.md                                   3       ~354   ✔ synced
  claude-mcp    .mcp.json                                   2       ~178   ✔ synced
  cursor-mcp    .cursor/mcp.json                            2       ~178   ✔ synced
  vscode-mcp    .vscode/mcp.json                            2       ~177   ＋ missing

  Lint Findings (1)

   WARN   DA005
          Conflicting directives for Package manager preference: "pnpm" (01-typescript.md) vs "yarn" (03-frontend.md).
          Hint: Resolve contradictory instructions across rules so coding agents behave consistently.

  CLAUDE.md  ▲ drifted (claude)
    - L8: - Always use npm for installing dependencies and running scripts.
    + L8: - Always use pnpm for installing dependencies and running scripts.
```

---

## Supported Targets

| Target ID | Generated Path | Format |
| --- | --- | --- |
| `claude` | `CLAUDE.md` | Compiled Markdown with managed banner |
| `agents-md` | `AGENTS.md` | Open cross-agent `AGENTS.md` standard (Codex, etc.) |
| `cursor` | `.cursor/rules/<slug>.mdc` | Per-rule Cursor `.mdc` with `description`, `globs`, `alwaysApply` |
| `windsurf` | `.windsurfrules` | Compiled Windsurf rules |
| `copilot` | `.github/copilot-instructions.md` | GitHub Copilot repository instructions |
| `gemini` | `GEMINI.md` | Gemini CLI / Antigravity instructions |
| `cline` | `.clinerules` | Compiled Cline rules |
| `roo` | `.roorules` | Compiled Roo Code rules |
| `claude-mcp` | `.mcp.json` | Standard `mcpServers` JSON |
| `cursor-mcp` | `.cursor/mcp.json` | Cursor `mcpServers` JSON |
| `vscode-mcp` | `.vscode/mcp.json` | VS Code `servers` JSON (schema-converted automatically) |
| `codex-mcp` | `.codex/config.toml` | OpenAI Codex CLI `[mcp_servers.*]` TOML config |

---

## Writing Rules in `.agents/rules/`

Create modular Markdown files with optional frontmatter:

```markdown
---
name: TypeScript Standards
description: Strict typing, error handling, and package manager conventions
globs: ["src/**/*.ts"]
alwaysApply: false
targets: ["all"]
priority: 10
---
- Always use pnpm for installing dependencies and running scripts.
- Enable strict mode and avoid `any`; prefer `unknown` with runtime narrowing.
- Add unit tests for every bug fix and public API change.
```

And configure targets & optional shared MCP servers in `dotagent.json`:

```json
{
  "version": 1,
  "projectName": "my-app",
  "rulesDir": ".agents/rules",
  "targets": ["claude", "agents-md", "cursor", "windsurf", "copilot", "gemini"],
  "mcpTargets": ["claude-mcp", "cursor-mcp", "vscode-mcp"],
  "mcpServers": {
    "context7": {
      "command": "npx",
      "args": ["-y", "@upstash/context7-mcp@1.0.14"]
    }
  },
  "maxTokens": 6000
}
```

---

## Built-In Linter Rules (`dotagent lint`)

| Code | Severity | What It Catches |
| --- | --- | --- |
| `DA001` | Error | Duplicate rule names / slugs that would collide in `.cursor/rules/*.mdc` |
| `DA002` | Error | Empty or near-empty rule files |
| `DA003` | Warning | Missing frontmatter `description` (hurts Cursor auto-routing) |
| `DA004` | Error / Warning | Rule bloat (>1,500 tokens per rule) or exceeding `maxTokens` budget |
| `DA005` | Warning | Contradictory instructions across rules (e.g., `pnpm` vs `yarn`, `tabs` vs `spaces`) |
| `DA006` | Error | Plaintext API keys or DB passwords inside `dotagent.json` `mcpServers` |

> **Tip:** Pair `dotagent` with [**mcp-lens**](https://github.com/emkontonesx/mcp-lens) to deeply audit live MCP server token tax, tool poisoning, and server health.

---

## GitHub Actions CI Gate

Fail pull requests automatically whenever someone edits a generated file without updating `.agents/rules/` or exceeds your rule token budget:

```yaml
name: AI Agent Rules Sync Check

on: [push, pull_request]

jobs:
  dotagent-check:
    runs-on: ubuntu-latest
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: 22
      - run: npx dotagent-suite check
```

---

## CLI Commands

```bash
dotagent init [--targets claude,cursor,...] [--force]
dotagent sync [--dry-run] [--prune]
dotagent watch [--prune]
dotagent status [--json]
dotagent diff
dotagent lint [--max-tokens 5000]
dotagent check [--max-tokens 5000]
dotagent demo
```

- **`dotagent watch`** watches `.agents/rules/` and `dotagent.json` and automatically recompiles changed targets on save (zero dependencies).
- **`--prune`** safely deletes stale `.cursor/rules/*.mdc` files generated by `dotagent` when a source rule is deleted or renamed — hand-written `.mdc` files without the `dotagent` banner are never touched.

---

## License

MIT © 2026 [emkontonesx](https://github.com/emkontonesx)
