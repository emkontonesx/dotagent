import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it } from 'node:test';
import { runCli } from '../src/cli.js';
import { watchWorkspace } from '../src/core/watch.js';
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

  it('prunes orphaned dotagent-managed .mdc files while preserving hand-written Cursor rules', async () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotagent-prune-'));
    try {
      await runCli(['init', '--cwd', tmpDir, '--json']);
      await runCli(['sync', '--cwd', tmpDir, '--no-color']);

      const managedMdc = path.join(tmpDir, '.cursor', 'rules', 'testing-verification.mdc');
      assert.ok(fs.existsSync(managedMdc));

      // Add a hand-written Cursor rule without the dotagent banner
      const customMdc = path.join(tmpDir, '.cursor', 'rules', 'my-custom-rule.mdc');
      fs.writeFileSync(customMdc, '---\ndescription: "Hand-written"\n---\nKeep me!\n', 'utf8');

      // Delete the source rule 02-testing.md -> testing-verification.mdc is now orphaned
      fs.unlinkSync(path.join(tmpDir, '.agents', 'rules', '02-testing.md'));

      // Dry run should NOT delete yet
      await runCli(['sync', '--cwd', tmpDir, '--prune', '--dry-run', '--no-color']);
      assert.ok(fs.existsSync(managedMdc));

      // Real sync --prune removes the orphaned managed file, keeps hand-written file
      await runCli(['sync', '--cwd', tmpDir, '--prune', '--no-color']);
      assert.ok(!fs.existsSync(managedMdc), 'orphaned managed .mdc should be pruned');
      assert.ok(fs.existsSync(customMdc), 'hand-written .mdc must never be pruned');
    } finally {
      fs.rmSync(tmpDir, { recursive: true, force: true });
    }
  });

  it('watches workspace and performs initial sync cleanly', () => {
    const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), 'dotagent-watch-'));
    try {
      fs.mkdirSync(path.join(tmpDir, '.agents', 'rules'), { recursive: true });
      fs.writeFileSync(
        path.join(tmpDir, '.agents', 'rules', '01-base.md'),
        '---\nname: Base\ndescription: Base rule\n---\n- Stay concise.\n',
        'utf8'
      );
      let syncEvents = 0;
      const handle = watchWorkspace({
        cwd: tmpDir,
        prune: true,
        onSync: () => {
          syncEvents++;
        },
      });
      handle.close();
      assert.equal(syncEvents, 1);
      assert.ok(fs.existsSync(path.join(tmpDir, 'CLAUDE.md')));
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
