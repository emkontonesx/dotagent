import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { lintWorkspace } from '../src/core/linter.js';
import type { AgentRule, DotagentConfig } from '../src/types.js';

function makeRule(overrides: Partial<AgentRule>): AgentRule {
  return {
    id: 'rule-a',
    fileName: '01-a.md',
    filePath: '.agents/rules/01-a.md',
    name: 'Rule A',
    description: 'Valid description',
    globs: [],
    alwaysApply: true,
    targets: ['all'],
    priority: 10,
    body: 'Always write clean, maintainable TypeScript code with tests.',
    tokenCount: 50,
    ...overrides,
  };
}

describe('Rule & Config Linter (DA001–DA006)', () => {
  it('detects duplicate slugs, empty bodies, missing descriptions, token budget, contradictions, and MCP secrets', () => {
    const config: DotagentConfig = {
      version: 1,
      rulesDir: '.agents/rules',
      targets: ['claude'],
      maxTokens: 100,
      mcpServers: {
        github: {
          command: 'npx',
          args: ['-y', '@modelcontextprotocol/server-github@0.6.2'],
          env: { GITHUB_TOKEN: 'ghp_1234567890abcdefghijklmnopQRST' },
        },
      },
    };

    const rules: AgentRule[] = [
      makeRule({ id: 'dup', fileName: 'a.md', name: 'Dup', body: 'Always use pnpm for scripts.', tokenCount: 60 }),
      makeRule({ id: 'dup', fileName: 'b.md', name: 'Dup', description: '', body: 'Always use yarn for scripts.', tokenCount: 60 }),
      makeRule({ id: 'empty', fileName: 'c.md', name: 'Empty', body: '   ', tokenCount: 0 }),
    ];

    const report = lintWorkspace(config, rules);
    const codes = new Set(report.issues.map((i) => i.code));

    assert.ok(codes.has('DA001'), 'expected duplicate slug error');
    assert.ok(codes.has('DA002'), 'expected empty body error');
    assert.ok(codes.has('DA003'), 'expected missing description warning');
    assert.ok(codes.has('DA004'), 'expected token budget error');
    assert.ok(codes.has('DA005'), 'expected pnpm vs yarn contradiction warning');
    assert.ok(codes.has('DA006'), 'expected hardcoded secret error');
  });
});
