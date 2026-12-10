#!/usr/bin/env node
import path from 'node:path';
import { compileAllTargets } from './core/compiler.js';
import { loadConfig, loadRulesFromDirectory } from './core/config.js';
import {
  evaluateArtifactStatuses,
  findOrphanedManagedFiles,
  pruneOrphanedFiles,
  writeArtifacts,
} from './core/diff.js';
import { initWorkspace } from './core/init.js';
import { lintWorkspace } from './core/linter.js';
import { watchWorkspace } from './core/watch.js';
import { buildDemoSummary } from './demo/fixture.js';
import {
  formatDiffOutput,
  formatLintReport,
  formatSyncSummary,
  resolveUseColor,
} from './reporters/terminal.js';
import type { SyncSummary, TargetId } from './types.js';

export const APP_VERSION = '1.2.0';

export interface ParsedCliArgs {
  command: 'sync' | 'status' | 'diff' | 'check' | 'lint' | 'init' | 'watch' | 'demo' | 'help' | 'version';
  cwd: string;
  dryRun: boolean;
  prune: boolean;
  force: boolean;
  json: boolean;
  noColor: boolean;
  maxTokens?: number;
  targets?: TargetId[];
}

export function parseCliArgs(argv: string[]): ParsedCliArgs {
  const parsed: ParsedCliArgs = {
    command: 'status',
    cwd: process.cwd(),
    dryRun: false,
    prune: false,
    force: false,
    json: false,
    noColor: false,
  };

  let commandSet = false;

  for (let i = 0; i < argv.length; i++) {
    const token = argv[i]!;
    if (token === '-h' || token === '--help') {
      parsed.command = 'help';
      return parsed;
    }
    if (token === '-v' || token === '--version') {
      parsed.command = 'version';
      return parsed;
    }

    if (!token.startsWith('-') && !commandSet) {
      commandSet = true;
      if (token === 'sync' || token === 'build') parsed.command = 'sync';
      else if (token === 'status') parsed.command = 'status';
      else if (token === 'diff') parsed.command = 'diff';
      else if (token === 'check') parsed.command = 'check';
      else if (token === 'lint') parsed.command = 'lint';
      else if (token === 'init') parsed.command = 'init';
      else if (token === 'watch') parsed.command = 'watch';
      else if (token === 'demo') parsed.command = 'demo';
      else throw new Error(`Unknown command: "${token}". Run "dotagent --help" for usage.`);
      continue;
    }

    if (token === '--cwd') {
      const next = argv[++i];
      if (!next) throw new Error('Missing value for --cwd');
      parsed.cwd = path.resolve(next);
    } else if (token === '--dry-run') {
      parsed.dryRun = true;
    } else if (token === '--prune') {
      parsed.prune = true;
    } else if (token === '--force' || token === '-f') {
      parsed.force = true;
    } else if (token === '--json') {
      parsed.json = true;
    } else if (token === '--no-color') {
      parsed.noColor = true;
    } else if (token === '--max-tokens') {
      const next = Number(argv[++i]);
      if (!Number.isFinite(next) || next < 0) throw new Error('--max-tokens must be >= 0');
      parsed.maxTokens = Math.floor(next);
    } else if (token === '--targets') {
      const next = argv[++i];
      if (!next) throw new Error('Missing value for --targets');
      parsed.targets = next.split(',').map((s) => s.trim()) as TargetId[];
    } else {
      throw new Error(`Unknown option: ${token}. Run "dotagent --help" for usage.`);
    }
  }

  return parsed;
}

function printHelp(): void {
  const text = `
◆ dotagent v${APP_VERSION} — Universal AI Coding Agent Rules & MCP Config Compiler

USAGE
  dotagent <command> [options]

COMMANDS
  init                  Scaffold dotagent.json & .agents/rules/ (auto-imports existing CLAUDE.md, AGENTS.md, etc.)
  sync                  Compile .agents/rules/ & MCP config into all target editor files
  watch                 Watch .agents/rules/ & dotagent.json and auto-sync on save
  status                Show sync status, drift, and token footprint across all targets (default)
  diff                  Show line-by-line drift between .agents/rules/ and generated target files
  check                 CI gate: exit 1 if any target file is drifted/missing or lint has errors
  lint                  Audit .agents/rules/ for duplicates, token bloat, contradictions & leaked secrets
  demo                  Preview dotagent on a realistic multi-agent showcase project

OPTIONS
  --cwd <dir>           Target workspace directory (default: current directory)
  --dry-run             Preview files that sync would write without modifying disk
  --prune               Remove orphaned dotagent-managed .cursor/rules/*.mdc files during sync/watch
  --targets <list>      Comma-separated targets for init (claude,agents-md,cursor,windsurf,copilot,gemini,cline,roo)
  --max-tokens <n>      Override total rule token budget for lint/check
  -f, --force           Overwrite existing config/imported rules during init
  --json                Output machine-readable JSON
  --no-color            Disable ANSI terminal colors
  -v, --version         Show version number
  -h, --help            Show this help message

EXAMPLES
  npx dotagent init
  npx dotagent sync --prune
  npx dotagent watch --prune
  npx dotagent check --max-tokens 5000
  npx dotagent demo
`;
  process.stdout.write(text.trimStart());
}

export function evaluateWorkspace(cwd: string, maxTokensOverride?: number): SyncSummary {
  const { config, configPath } = loadConfig(cwd);
  const effectiveConfig =
    maxTokensOverride !== undefined ? { ...config, maxTokens: maxTokensOverride } : config;
  const rules = loadRulesFromDirectory(cwd, effectiveConfig.rulesDir);
  const compiled = compileAllTargets(effectiveConfig, rules);
  const artifacts = evaluateArtifactStatuses(cwd, compiled);
  const orphanedFiles = findOrphanedManagedFiles(cwd, compiled);
  const lint = lintWorkspace(effectiveConfig, rules);

  return {
    cwd,
    configPath,
    rules,
    artifacts,
    lint,
    writtenFiles: [],
    orphanedFiles,
    syncedCount: artifacts.filter((a) => a.status === 'synced').length,
    driftedCount: artifacts.filter((a) => a.status === 'drifted').length,
    missingCount: artifacts.filter((a) => a.status === 'missing').length,
  };
}

export async function runCli(argv: string[]): Promise<number> {
  let args: ParsedCliArgs;
  try {
    args = parseCliArgs(argv);
  } catch (err) {
    process.stderr.write(`Error: ${err instanceof Error ? err.message : String(err)}\n`);
    return 2;
  }

  const useColor = resolveUseColor(args.noColor);

  if (args.command === 'help') {
    printHelp();
    return 0;
  }

  if (args.command === 'version') {
    process.stdout.write(`${APP_VERSION}\n`);
    return 0;
  }

  if (args.command === 'demo') {
    const summary = buildDemoSummary();
    if (args.json) {
      process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
    } else {
      process.stdout.write(
        formatSyncSummary(summary, { version: APP_VERSION, mode: 'demo', color: useColor })
      );
      process.stdout.write(formatDiffOutput(summary.artifacts, useColor));
    }
    return 0;
  }

  if (args.command === 'init') {
    const res = initWorkspace(args.cwd, { targets: args.targets, force: args.force });
    if (args.json) {
      process.stdout.write(JSON.stringify(res, null, 2) + '\n');
    } else {
      process.stdout.write(`\n  ◆ Initialized dotagent in ${args.cwd}\n`);
      process.stdout.write(`  Config: ${res.configPath}\n`);
      process.stdout.write(`  Rules:  ${res.rulesDir}\n`);
      if (res.importedFiles.length > 0) {
        process.stdout.write(`  Imported existing files: ${res.importedFiles.join(', ')}\n`);
      }
      if (res.createdStarterRules.length > 0) {
        process.stdout.write(`  Created starter rules:   ${res.createdStarterRules.join(', ')}\n`);
      }
      process.stdout.write(`\n  Next: Run "dotagent sync" to compile all target agent files.\n\n`);
    }
    return 0;
  }

  if (args.command === 'watch') {
    process.stdout.write(
      `\n  ◆ dotagent v${APP_VERSION} watching ${args.cwd} (Ctrl+C to stop)${args.prune ? ' [--prune]' : ''}\n`
    );
    return new Promise<number>((resolve) => {
      const handle = watchWorkspace({
        cwd: args.cwd,
        prune: args.prune,
        maxTokensOverride: args.maxTokens,
        onSync: (ev) => {
          const hhmmss = ev.timestamp.toTimeString().slice(0, 8);
          const pruneNote = ev.pruned.length > 0 ? ` · pruned ${ev.pruned.length}` : '';
          process.stdout.write(
            `  [${hhmmss}] Synced ${ev.written.length} file(s)${pruneNote} · ${ev.errorCount} error(s), ${ev.warningCount} warning(s)\n`
          );
        },
        onError: (err) => {
          process.stderr.write(`  [watch error] ${err.message}\n`);
        },
      });
      const stop = () => {
        handle.close();
        process.stdout.write('\n  Stopped watching.\n');
        resolve(0);
      };
      process.once('SIGINT', stop);
      process.once('SIGTERM', stop);
    });
  }

  const summary = evaluateWorkspace(args.cwd, args.maxTokens);

  if (args.command === 'lint') {
    if (args.json) {
      process.stdout.write(JSON.stringify(summary.lint, null, 2) + '\n');
    } else {
      process.stdout.write(formatLintReport(summary.lint, APP_VERSION, useColor));
    }
    return summary.lint.errorCount > 0 ? 1 : 0;
  }

  if (args.command === 'diff') {
    if (args.json) {
      process.stdout.write(JSON.stringify(summary.artifacts, null, 2) + '\n');
    } else {
      process.stdout.write(formatDiffOutput(summary.artifacts, useColor));
    }
    return summary.driftedCount > 0 || summary.missingCount > 0 ? 1 : 0;
  }

  if (args.command === 'sync') {
    summary.writtenFiles = writeArtifacts(args.cwd, summary.artifacts, { dryRun: args.dryRun });
    if (args.prune && summary.orphanedFiles && summary.orphanedFiles.length > 0) {
      summary.prunedFiles = pruneOrphanedFiles(args.cwd, summary.orphanedFiles, {
        dryRun: args.dryRun,
      });
      if (!args.dryRun) {
        summary.orphanedFiles = [];
      }
    }
    if (!args.dryRun) {
      summary.syncedCount = summary.artifacts.length;
      summary.driftedCount = 0;
      summary.missingCount = 0;
    }
    if (args.json) {
      process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
    } else {
      process.stdout.write(
        formatSyncSummary(summary, {
          version: APP_VERSION,
          mode: args.dryRun ? 'dry-run' : 'sync',
          color: useColor,
        })
      );
    }
    return 0;
  }

  if (args.command === 'check') {
    if (args.json) {
      process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
    } else {
      process.stdout.write(
        formatSyncSummary(summary, { version: APP_VERSION, mode: 'check', color: useColor })
      );
    }
    const hasDrift = summary.driftedCount > 0 || summary.missingCount > 0;
    const hasLintErrors = summary.lint.errorCount > 0;
    if (hasDrift) {
      process.stderr.write(
        `dotagent check failed: ${summary.driftedCount} drifted and ${summary.missingCount} missing target file(s). Run "npx dotagent sync".\n`
      );
    }
    if (hasLintErrors) {
      process.stderr.write(
        `dotagent check failed: ${summary.lint.errorCount} lint error(s) found.\n`
      );
    }
    return hasDrift || hasLintErrors ? 1 : 0;
  }

  // Default: status
  if (args.json) {
    process.stdout.write(JSON.stringify(summary, null, 2) + '\n');
  } else {
    process.stdout.write(
      formatSyncSummary(summary, { version: APP_VERSION, mode: 'status', color: useColor })
    );
  }
  return 0;
}

const isMain =
  process.argv[1] &&
  (process.argv[1].endsWith('cli.js') ||
    process.argv[1].endsWith('cli.ts') ||
    process.argv[1].endsWith('dotagent'));

if (isMain) {
  runCli(process.argv.slice(2))
    .then((code) => {
      process.exitCode = code;
    })
    .catch((err) => {
      process.stderr.write(`Fatal error: ${err instanceof Error ? err.message : String(err)}\n`);
      process.exitCode = 1;
    });
}
