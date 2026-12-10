export type TargetId =
  | 'claude'
  | 'agents-md'
  | 'cursor'
  | 'windsurf'
  | 'copilot'
  | 'gemini'
  | 'cline'
  | 'roo';

export type McpTargetId = 'claude-mcp' | 'cursor-mcp' | 'vscode-mcp' | 'codex-mcp';

export interface McpServerDef {
  command?: string;
  args?: string[];
  env?: Record<string, string>;
  url?: string;
  headers?: Record<string, string>;
  type?: 'stdio' | 'sse' | 'http';
}

export interface DotagentConfig {
  version: number;
  projectName?: string;
  rulesDir: string;
  targets: TargetId[];
  mcpTargets?: McpTargetId[];
  mcpServers?: Record<string, McpServerDef>;
  maxTokens?: number;
  includeHeader?: boolean;
}

export interface AgentRule {
  id: string;
  fileName: string;
  filePath: string;
  name: string;
  description: string;
  globs: string[];
  alwaysApply: boolean;
  targets: Array<TargetId | 'all'>;
  priority: number;
  body: string;
  tokenCount: number;
}

export interface CompiledArtifact {
  target: TargetId | McpTargetId;
  relativePath: string;
  content: string;
  tokenCount: number;
  ruleCount: number;
}

export type SyncFileStatus = 'synced' | 'drifted' | 'missing';

export interface ArtifactStatus {
  artifact: CompiledArtifact;
  status: SyncFileStatus;
  existingContent?: string;
  diffLines?: string[];
}

export type LintSeverity = 'error' | 'warning' | 'info';

export interface LintIssue {
  code: string;
  severity: LintSeverity;
  file?: string;
  ruleName?: string;
  message: string;
  hint: string;
}

export interface LintReport {
  issues: LintIssue[];
  totalRules: number;
  totalRuleTokens: number;
  errorCount: number;
  warningCount: number;
}

export interface SyncSummary {
  cwd: string;
  configPath: string;
  rules: AgentRule[];
  artifacts: ArtifactStatus[];
  lint: LintReport;
  writtenFiles: string[];
  prunedFiles?: string[];
  orphanedFiles?: string[];
  driftedCount: number;
  missingCount: number;
  syncedCount: number;
}
