import fs from 'node:fs';
import path from 'node:path';
import type { AgentRule, DotagentConfig, McpTargetId, TargetId } from '../types.js';
import { parseFrontmatter, slugify } from './frontmatter.js';
import { estimateTokens } from './tokens.js';

export const DEFAULT_TARGETS: TargetId[] = [
  'claude',
  'agents-md',
  'cursor',
  'windsurf',
  'copilot',
  'gemini',
];

export const ALL_VALID_TARGETS = new Set<TargetId>([
  ...DEFAULT_TARGETS,
  'cline',
  'roo',
]);
export const ALL_VALID_MCP_TARGETS = new Set<McpTargetId>([
  'claude-mcp',
  'cursor-mcp',
  'vscode-mcp',
  'codex-mcp',
]);

export const DEFAULT_CONFIG: DotagentConfig = {
  version: 1,
  rulesDir: '.agents/rules',
  targets: [...DEFAULT_TARGETS],
  maxTokens: 6000,
  includeHeader: true,
};

export function resolveConfigPath(cwd: string): string {
  const rootConfig = path.join(cwd, 'dotagent.json');
  if (fs.existsSync(rootConfig)) return rootConfig;
  const nested = path.join(cwd, '.agents', 'dotagent.json');
  if (fs.existsSync(nested)) return nested;
  return rootConfig;
}

export function loadConfig(cwd: string): { config: DotagentConfig; configPath: string; exists: boolean } {
  const configPath = resolveConfigPath(cwd);
  if (!fs.existsSync(configPath)) {
    return {
      config: { ...DEFAULT_CONFIG, projectName: path.basename(cwd) },
      configPath,
      exists: false,
    };
  }

  const raw = JSON.parse(fs.readFileSync(configPath, 'utf8')) as Partial<DotagentConfig>;
  const targets =
    Array.isArray(raw.targets) && raw.targets.length > 0
      ? raw.targets.filter((t): t is TargetId => ALL_VALID_TARGETS.has(t as TargetId))
      : [...DEFAULT_TARGETS];

  const mcpTargets = Array.isArray(raw.mcpTargets)
    ? raw.mcpTargets.filter((t): t is McpTargetId => ALL_VALID_MCP_TARGETS.has(t as McpTargetId))
    : undefined;

  return {
    config: {
      version: typeof raw.version === 'number' ? raw.version : 1,
      projectName: raw.projectName ?? path.basename(cwd),
      rulesDir: typeof raw.rulesDir === 'string' && raw.rulesDir.trim() ? raw.rulesDir : '.agents/rules',
      targets,
      mcpTargets,
      mcpServers: raw.mcpServers,
      maxTokens: typeof raw.maxTokens === 'number' ? raw.maxTokens : 6000,
      includeHeader: raw.includeHeader ?? true,
    },
    configPath,
    exists: true,
  };
}

export function loadRulesFromDirectory(cwd: string, rulesDir: string): AgentRule[] {
  const absDir = path.resolve(cwd, rulesDir);
  if (!fs.existsSync(absDir)) return [];

  const entries = fs
    .readdirSync(absDir, { withFileTypes: true })
    .filter((d) => d.isFile() && /\.(?:md|mdc|txt)$/i.test(d.name))
    .sort((a, b) => a.name.localeCompare(b.name));

  const rules: AgentRule[] = [];

  for (const entry of entries) {
    const filePath = path.join(absDir, entry.name);
    const raw = fs.readFileSync(filePath, 'utf8');
    const { data, body } = parseFrontmatter(raw);
    const baseName = entry.name.replace(/\.(?:md|mdc|txt)$/i, '');
    const name = typeof data['name'] === 'string' && data['name'].trim() ? data['name'].trim() : baseName;
    const description = typeof data['description'] === 'string' ? data['description'].trim() : '';
    const globs = Array.isArray(data['globs'])
      ? data['globs'].map(String).filter(Boolean)
      : typeof data['globs'] === 'string' && data['globs'].trim()
        ? [data['globs'].trim()]
        : [];
    const alwaysApply =
      typeof data['alwaysApply'] === 'boolean' ? data['alwaysApply'] : globs.length === 0;
    const rawTargets = Array.isArray(data['targets'])
      ? data['targets'].map(String)
      : typeof data['targets'] === 'string'
        ? [data['targets']]
        : ['all'];
    const targets = rawTargets.filter(
      (t): t is TargetId | 'all' => t === 'all' || ALL_VALID_TARGETS.has(t as TargetId)
    );
    const priority = typeof data['priority'] === 'number' ? data['priority'] : 100;

    rules.push({
      id: slugify(name),
      fileName: entry.name,
      filePath,
      name,
      description,
      globs,
      alwaysApply,
      targets: targets.length > 0 ? targets : ['all'],
      priority,
      body,
      tokenCount: estimateTokens(body),
    });
  }

  return rules.sort((a, b) => {
    if (a.priority !== b.priority) return a.priority - b.priority;
    return a.name.localeCompare(b.name);
  });
}
