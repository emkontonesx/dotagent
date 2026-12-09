import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { runCli } from '../src/cli.js';
import { buildDemoSummary } from '../src/demo/fixture.js';

describe('End-to-End CLI Workflow (init -> sync -> check -> drift)', () => {
  it('initializes, imports existing CLAUDE.md, syncs all targets, passes check, and catches drift', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotagent-e2e-'));
    try {
      // Seed an existing CLAUDE.md to verify automatic import
      fs.writeFileSync(path.join(tmpDir, 'CLAUDE.md'), '# Existing Rules\n- Prefer pure functions.\n', 'utf8');

      // 1. init
      const initCode = await runCli(['init', '--cwd', tmpDir, '--json']);
      assert.equal(initCode, 0);
      assert.ok(fs.existsSync(path.join(tmpDir, 'dotagent.json')));
      assert.ok(fs.existsSync(path.join(tmpDir, '.agents', 'rules', '01-imported-claude.md')));

      // 2. check before sync should fail (drifted/missing targets)
      const preCheckCode = await runCli(['check', '--cwd', tmpDir, '--no-color']);
      assert.equal(preCheckCode, 1);

      // 3. sync
      const syncCode = await runCli(['sync', '--cwd', tmpDir, '--no-color']);
      assert.equal(syncCode, 0);
      assert.ok(fs.existsSync(path.join(tmpDir, 'AGENTS.md')));
      assert.ok(fs.existsSync(path.join(tmpDir, '.windsurfrules')));
      assert.ok(fs.existsSync(path.join(tmpDir, '.github', 'copilot-instructions.md')));
      assert.ok(fs.existsSync(path.join(tmpDir, 'GEMINI.md')));
      assert.ok(fs.existsSync(path.join(tmpDir, '.cursor', 'rules', 'imported-claude-rules.mdc')));

      // 4. check after sync must pass (exit 0)
      const postCheckCode = await runCli(['check', '--cwd', tmpDir, '--no-color']);
      assert.equal(postCheckCode, 0);

      // 5. Manually edit AGENTS.md -> check must catch drift (exit 1)
      fs.appendFileSync(path.join(tmpDir, 'AGENTS.md'), '\n# Rogue manual edit\n', 'utf8');
      const driftCode = await runCli(['check', '--cwd', tmpDir, '--no-color']);
      assert.equal(driftCode, 1);
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('builds a clean showcase demo summary', () => {
    const demo = buildDemoSummary();
    assert.equal(demo.rules.length, 3);
    assert.ok(demo.driftedCount >= 1);
    assert.ok(demo.missingCount >= 1);
    assert.ok(demo.lint.issues.some((i) => i.code === 'DA005'));
  });
});
