export { compileAllTargets, GENERATED_BANNER } from './core/compiler.js';
export {
  ALL_VALID_MCP_TARGETS,
  ALL_VALID_TARGETS,
  DEFAULT_CONFIG,
  DEFAULT_TARGETS,
  loadConfig,
  loadRulesFromDirectory,
  resolveConfigPath,
} from './core/config.js';
export {
  computeSimpleDiff,
  evaluateArtifactStatuses,
  findOrphanedManagedFiles,
  pruneOrphanedFiles,
  writeArtifacts,
} from './core/diff.js';
export { parseFrontmatter, slugify, type ParsedFrontmatter } from './core/frontmatter.js';
export { initWorkspace, type InitResult } from './core/init.js';
export { lintWorkspace } from './core/linter.js';
export { estimateTokens } from './core/tokens.js';
export { watchWorkspace, type WatchHandle, type WatchOptions } from './core/watch.js';
export { buildDemoSummary } from './demo/fixture.js';
export { formatDiffOutput, formatLintReport, formatSyncSummary } from './reporters/terminal.js';
export type * from './types.js';
