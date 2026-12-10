import fs from 'node:fs';
import path from 'node:path';
import { compileAllTargets } from './compiler.js';
import { loadConfig, loadRulesFromDirectory } from './config.js';
import {
  evaluateArtifactStatuses,
  findOrphanedManagedFiles,
  pruneOrphanedFiles,
  writeArtifacts,
} from './diff.js';
import { lintWorkspace } from './linter.js';

export interface WatchOptions {
  cwd: string;
  prune?: boolean;
  maxTokensOverride?: number;
  debounceMs?: number;
  onSync?: (event: {
    written: string[];
    pruned: string[];
    errorCount: number;
    warningCount: number;
    timestamp: Date;
  }) => void;
  onError?: (err: Error) => void;
}

export interface WatchHandle {
  close: () => void;
}

/**
 * Watches `.agents/rules/` and `dotagent.json` for changes and automatically
 * recompiles all target files with debouncing. Zero external dependencies.
 */
export function watchWorkspace(options: WatchOptions): WatchHandle {
  const cwd = path.resolve(options.cwd);
  const debounceMs = options.debounceMs ?? 150;
  let timer: ReturnType<typeof setTimeout> | null = null;
  const watchers: fs.FSWatcher[] = [];

  const runOnce = () => {
    try {
      const { config } = loadConfig(cwd);
      const effectiveConfig =
        options.maxTokensOverride !== undefined
          ? { ...config, maxTokens: options.maxTokensOverride }
          : config;
      const rules = loadRulesFromDirectory(cwd, effectiveConfig.rulesDir);
      const compiled = compileAllTargets(effectiveConfig, rules);
      const statuses = evaluateArtifactStatuses(cwd, compiled);
      const written = writeArtifacts(cwd, statuses);
      const orphans = findOrphanedManagedFiles(cwd, compiled);
      const pruned = options.prune ? pruneOrphanedFiles(cwd, orphans) : [];
      const lint = lintWorkspace(effectiveConfig, rules);

      options.onSync?.({
        written,
        pruned,
        errorCount: lint.errorCount,
        warningCount: lint.warningCount,
        timestamp: new Date(),
      });
    } catch (err) {
      options.onError?.(err instanceof Error ? err : new Error(String(err)));
    }
  };

  const scheduleSync = () => {
    if (timer) clearTimeout(timer);
    timer = setTimeout(() => {
      timer = null;
      runOnce();
    }, debounceMs);
  };

  // Initial sync on start
  runOnce();

  const { config, configPath } = loadConfig(cwd);
  const rulesAbsDir = path.resolve(cwd, config.rulesDir);

  if (fs.existsSync(rulesAbsDir)) {
    watchers.push(
      fs.watch(rulesAbsDir, { persistent: true }, () => {
        scheduleSync();
      })
    );
  }

  const configDir = path.dirname(configPath);
  const configFileName = path.basename(configPath).toLowerCase();
  if (fs.existsSync(configDir)) {
    watchers.push(
      fs.watch(configDir, { persistent: true }, (_eventType, filename) => {
        if (!filename || filename.toLowerCase() === configFileName) {
          scheduleSync();
        }
      })
    );
  }

  return {
    close: () => {
      if (timer) {
        clearTimeout(timer);
        timer = null;
      }
      for (const w of watchers) {
        try {
          w.close();
        } catch {
          // ignore
        }
      }
    },
  };
}
