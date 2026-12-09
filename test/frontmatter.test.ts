import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import { parseFrontmatter, slugify } from '../src/core/frontmatter.js';

describe('Frontmatter Parser', () => {
  it('parses scalars, inline arrays, and multiline lists', () => {
    const md = `---
name: TypeScript Conventions
description: "Strict TS guidelines"
alwaysApply: false
priority: 15
globs: ["src/**/*.ts", "test/**/*.ts"]
targets:
  - claude
  - cursor
---
# Body Heading
- Use strict mode.
`;
    const parsed = parseFrontmatter(md);
    assert.equal(parsed.data['name'], 'TypeScript Conventions');
    assert.equal(parsed.data['description'], 'Strict TS guidelines');
    assert.equal(parsed.data['alwaysApply'], false);
    assert.equal(parsed.data['priority'], 15);
    assert.deepEqual(parsed.data['globs'], ['src/**/*.ts', 'test/**/*.ts']);
    assert.deepEqual(parsed.data['targets'], ['claude', 'cursor']);
    assert.ok(parsed.body.includes('# Body Heading'));
  });

  it('handles files without frontmatter and slugifies names cleanly', () => {
    const parsed = parseFrontmatter('# Plain Markdown\nHello world.');
    assert.deepEqual(parsed.data, {});
    assert.equal(parsed.body, '# Plain Markdown\nHello world.');
    assert.equal(slugify('TypeScript & React Rules!'), 'typescript-react-rules');
  });
});
