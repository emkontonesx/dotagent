import fs from 'node:fs';
import path from 'node:path';
import type { DotagentConfig, TargetId } from '../types.js';
import { GENERATED_BANNER } from './compiler.js';
import { DEFAULT_TARGETS } from './config.js';

export interface InitResult {
  configPath: string;
  rulesDir: string;
  importedFiles: string[];
  createdStarterRules: string[];
}

const IMPORTABLE_SOURCES: Array<{ file: string; ruleFile: string; name: string; desc: string }> = [
  { file: 'CLAUDE.md', ruleFile: '01-imported-claude.md', name: 'Imported Claude Rules', desc: 'Imported from existing CLAUDE.md' },
  { file: 'AGENTS.md', ruleFile: '02-imported-agents.md', name: 'Imported Agent Rules', desc: 'Imported from existing AGENTS.md' },
  { file: '.cursorrules', ruleFile: '03-imported-cursorrules.md', name: 'Imported Cursor Rules', desc: 'Imported from existing .cursorrules' },
  { file: '.windsurfrules', ruleFile: '04-imported-windsurf.md', name: 'Imported Windsurf Rules', desc: 'Imported from existing .windsurfrules' },
  { file: '.github/copilot-instructions.md', ruleFile: '05-imported-copilot.md', name: 'Imported Copilot Rules', desc: 'Imported from existing copilot-instructions.md' },
  { file: 'GEMINI.md', ruleFile: '06-imported-gemini.md', name: 'Imported Gemini Rules', desc: 'Imported from existing GEMINI.md' },
  { file: '.clinerules', ruleFile: '07-imported-cline.md', name: 'Imported Cline Rules', desc: 'Imported from existing .clinerules' },
  { file: '.roorules', ruleFile: '08-imported-roo.md', name: 'Imported Roo Code Rules', desc: 'Imported from existing .roorules' },
];

const STARTER_RULES: Array<{ file: string; content: string }> = [
  {
    file: '01-architecture.md',
    content: `---
name: Project Architecture
description: Core architecture, directory layout, and coding standards
alwaysApply: true
priority: 10
---
- Keep modules small, focused, and easy to test in isolation.
- Prefer explicit types and clear error messages over silent fallbacks.
- Do not introduce new runtime dependencies unless strictly necessary.
`,
  },
  {
    file: '02-testing.md',
    content: `---
name: Testing & Verification
description: Testing conventions and pre-commit verification expectations
globs: ["src/**/*", "test/**/*"]
alwaysApply: false
priority: 20
---
- Add unit tests for every bug fix and new public behavior.
- Run the full test suite and typechecker before marking a task complete.
- Keep tests deterministic and free of external network calls.
`,
  },
];

export function initWorkspace(
  cwd: string,
  options: { targets?: TargetId[]; force?: boolean } = {}
): InitResult {
  const configPath = path.join(cwd, 'dotagent.json');
  const rulesDir = path.join(cwd, '.agents', 'rules');
  fs.mkdirSync(rulesDir, { recursive: true });

  const config: DotagentConfig = {
    version: 1,
    projectName: path.basename(cwd),
    rulesDir: '.agents/rules',
    targets: options.targets && options.targets.length > 0 ? options.targets : [...DEFAULT_TARGETS],
    maxTokens: 6000,
    includeHeader: true,
  };

  if (options.force || !fs.existsSync(configPath)) {
    fs.writeFileSync(configPath, JSON.stringify(config, null, 2) + '\n', 'utf8');
  }

  const importedFiles: string[] = [];
  for (const src of IMPORTABLE_SOURCES) {
    const absSrc = path.join(cwd, src.file);
    if (!fs.existsSync(absSrc)) continue;
    const raw = fs.readFileSync(absSrc, 'utf8').trim();
    if (!raw || raw.includes(GENERATED_BANNER)) continue;

    const dest = path.join(rulesDir, src.ruleFile);
    if (!fs.existsSync(dest) || options.force) {
      const wrapped = `---
name: ${src.name}
description: ${src.desc}
alwaysApply: true
priority: 10
---
${raw}
`;
      fs.writeFileSync(dest, wrapped, 'utf8');
      importedFiles.push(src.file);
    }
  }

  const createdStarterRules: string[] = [];
  if (importedFiles.length === 0) {
    const existingRuleFiles = fs.readdirSync(rulesDir).filter((f) => /\.(?:md|mdc|txt)$/i.test(f));
    if (existingRuleFiles.length === 0) {
      for (const starter of STARTER_RULES) {
        const dest = path.join(rulesDir, starter.file);
        fs.writeFileSync(dest, starter.content, 'utf8');
        createdStarterRules.push(`.agents/rules/${starter.file}`);
      }
    }
  }

  return {
    configPath,
    rulesDir,
    importedFiles,
    createdStarterRules,
  };
}
