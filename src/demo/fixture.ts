import { compileAllTargets } from '../core/compiler.js';
import { computeSimpleDiff } from '../core/diff.js';
import { lintWorkspace } from '../core/linter.js';
import { estimateTokens } from '../core/tokens.js';
import type { AgentRule, ArtifactStatus, DotagentConfig, SyncSummary } from '../types.js';

export function buildDemoSummary(): SyncSummary {
  const config: DotagentConfig = {
    version: 1,
    projectName: 'acme-saas',
    rulesDir: '.agents/rules',
    targets: ['claude', 'agents-md', 'cursor', 'windsurf', 'copilot', 'gemini'],
    mcpTargets: ['claude-mcp', 'cursor-mcp', 'vscode-mcp'],
    mcpServers: {
      context7: {
        command: 'npx',
        args: ['-y', '@upstash/context7-mcp@1.0.14'],
      },
      github: {
        command: 'npx',
        args: ['-y', '@modelcontextprotocol/server-github@0.6.2'],
        env: {
          GITHUB_PERSONAL_ACCESS_TOKEN: '${GITHUB_TOKEN}',
        },
      },
    },
    maxTokens: 6000,
    includeHeader: true,
  };

  const makeRule = (
    id: string,
    fileName: string,
    name: string,
    description: string,
    body: string,
    globs: string[] = [],
    priority = 10
  ): AgentRule => ({
    id,
    fileName,
    filePath: `.agents/rules/${fileName}`,
    name,
    description,
    globs,
    alwaysApply: globs.length === 0,
    targets: ['all'],
    priority,
    body,
    tokenCount: estimateTokens(body),
  });

  const rules: AgentRule[] = [
    makeRule(
      'typescript-standards',
      '01-typescript.md',
      'TypeScript Standards',
      'Strict typing, error handling, and package manager conventions',
      '- Always use pnpm for installing dependencies and running scripts.\n- Enable strict mode and avoid `any`; prefer `unknown` with runtime narrowing.\n- Return typed result objects instead of throwing raw strings.',
      ['src/**/*.ts'],
      10
    ),
    makeRule(
      'security-guidelines',
      '02-security.md',
      'Security & Secrets',
      'Mandatory security rules for API routes and credentials',
      '- Never hardcode API keys, JWT secrets, or database passwords in source files.\n- Validate all external payloads at system boundaries before use.\n- Prefer parameterized SQL queries over string interpolation.',
      [],
      20
    ),
    makeRule(
      'frontend-ui',
      '03-frontend.md',
      'Frontend Components',
      'React & accessibility conventions for UI components',
      '- Always use yarn when building Storybook previews.\n- Every interactive control must include keyboard navigation and ARIA labels.\n- Keep components under 200 lines and extract stateful hooks.',
      ['apps/web/**/*.tsx'],
      30
    ),
  ];

  const compiled = compileAllTargets(config, rules);
  const artifacts: ArtifactStatus[] = compiled.map((artifact, idx) => {
    if (artifact.relativePath === 'CLAUDE.md') {
      const stale = artifact.content.replace('Always use pnpm', 'Always use npm');
      return {
        artifact,
        status: 'drifted',
        existingContent: stale,
        diffLines: computeSimpleDiff(artifact.content, stale),
      };
    }
    if (artifact.relativePath === '.github/copilot-instructions.md' || idx === compiled.length - 1) {
      return { artifact, status: 'missing' };
    }
    return {
      artifact,
      status: 'synced',
      existingContent: artifact.content,
    };
  });

  const lint = lintWorkspace(config, rules);

  return {
    cwd: '/demo/acme-saas',
    configPath: '/demo/acme-saas/dotagent.json',
    rules,
    artifacts,
    lint,
    writtenFiles: [],
    syncedCount: artifacts.filter((a) => a.status === 'synced').length,
    driftedCount: artifacts.filter((a) => a.status === 'drifted').length,
    missingCount: artifacts.filter((a) => a.status === 'missing').length,
  };
}
