import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { compileAllTargets, GENERATED_BANNER } from '../src/core/compiler.js';
import type { AgentRule, DotagentConfig } from '../src/types.js';

describe('Target Compiler', () => {
  it('compiles rules into all 6 editor targets and 3 MCP formats', () => {
    const config: DotagentConfig = {
      version: 1,
      projectName: 'demo-app',
      rulesDir: '.agents/rules',
      targets: ['claude', 'agents-md', 'cursor', 'windsurf', 'copilot', 'gemini'],
      mcpTargets: ['claude-mcp', 'cursor-mcp', 'vscode-mcp'],
      mcpServers: {
        context7: { command: 'npx', args: ['-y', '@upstash/context7-mcp@1.0.14'] },
      },
      includeHeader: true,
    };

    const rules: AgentRule[] = [
      {
        id: 'ts-rules',
        fileName: '01-ts.md',
        filePath: '.agents/rules/01-ts.md',
        name: 'TS Rules',
        description: 'Strict TypeScript rules',
        globs: ['src/**/*.ts'],
        alwaysApply: false,
        targets: ['all'],
        priority: 10,
        body: '- Prefer strict TypeScript.',
        tokenCount: 10,
      },
      {
        id: 'claude-only',
        fileName: '02-claude.md',
        filePath: '.agents/rules/02-claude.md',
        name: 'Claude Specific',
        description: 'Only for Claude Code',
        globs: [],
        alwaysApply: true,
        targets: ['claude'],
        priority: 20,
        body: '- Use slash commands when helpful.',
        tokenCount: 10,
      },
    ];

    const artifacts = compileAllTargets(config, rules);
    const paths = artifacts.map((a) => a.relativePath);

    assert.ok(paths.includes('CLAUDE.md'));
    assert.ok(paths.includes('AGENTS.md'));
    assert.ok(paths.includes('.cursor/rules/ts-rules.mdc'));
    assert.ok(!paths.includes('.cursor/rules/claude-only.mdc'), 'claude-only rule must not compile to cursor');
    assert.ok(paths.includes('.windsurfrules'));
    assert.ok(paths.includes('.github/copilot-instructions.md'));
    assert.ok(paths.includes('GEMINI.md'));
    assert.ok(paths.includes('.mcp.json'));
    assert.ok(paths.includes('.cursor/mcp.json'));
    assert.ok(paths.includes('.vscode/mcp.json'));

    const claudeMd = artifacts.find((a) => a.relativePath === 'CLAUDE.md')!;
    assert.ok(claudeMd.content.includes(GENERATED_BANNER));
    assert.ok(claudeMd.content.includes('TS Rules'));
    assert.ok(claudeMd.content.includes('Claude Specific'));

    const cursorMdc = artifacts.find((a) => a.relativePath === '.cursor/rules/ts-rules.mdc')!;
    assert.ok(cursorMdc.content.startsWith('---\ndescription: "Strict TypeScript rules"'));
    assert.ok(cursorMdc.content.includes('globs: "src/**/*.ts"'));
    assert.ok(cursorMdc.content.includes('alwaysApply: false'));

    const vscodeMcp = artifacts.find((a) => a.relativePath === '.vscode/mcp.json')!;
    const parsedVscode = JSON.parse(vscodeMcp.content) as { servers: Record<string, unknown> };
    assert.ok(parsedVscode.servers['context7']);
  });
});
