import type { AgentRule, DotagentConfig, LintIssue, LintReport } from '../types.js';

const SECRET_PATTERNS: RegExp[] = [
  /\bsk-ant-[A-Za-z0-9_-]{16,}\b/,
  /\bsk-(?:proj-|live-)?[A-Za-z0-9_-]{20,}\b/,
  /\b(?:ghp|gho|ghu|ghs|ghr)_[A-Za-z0-9]{20,}\b/,
  /\bgithub_pat_[A-Za-z0-9_]{22,}\b/,
  /\bAKIA[0-9A-Z]{16}\b/,
  /\bxox[baprs]-[A-Za-z0-9-]{14,}\b/,
  /\bAIza[0-9A-Za-z_-]{30,}\b/,
  /\b(?:postgres|postgresql|mysql|mongodb(?:\+srv)?|redis):\/\/[^:\s/]+:[^@\s/]{4,}@/i,
];

interface ContradictionCheck {
  topic: string;
  options: Array<{ label: string; pattern: RegExp }>;
}

const CONTRADICTION_CHECKS: ContradictionCheck[] = [
  {
    topic: 'Package manager preference',
    options: [
      { label: 'pnpm', pattern: /\b(?:always\s+use|prefer|use\s+only)\s+pnpm\b/i },
      { label: 'yarn', pattern: /\b(?:always\s+use|prefer|use\s+only)\s+yarn\b/i },
      { label: 'npm', pattern: /\b(?:always\s+use|prefer|use\s+only)\s+npm\b/i },
      { label: 'bun', pattern: /\b(?:always\s+use|prefer|use\s+only)\s+bun\b/i },
    ],
  },
  {
    topic: 'Indentation style',
    options: [
      { label: 'tabs', pattern: /\b(?:always\s+use|prefer|indent\s+with)\s+tabs\b/i },
      { label: 'spaces', pattern: /\b(?:always\s+use|prefer|indent\s+with)\s+(?:\d+\s+)?spaces\b/i },
    ],
  },
  {
    topic: 'Quote style',
    options: [
      { label: 'single quotes', pattern: /\b(?:always\s+use|prefer)\s+single\s+quotes\b/i },
      { label: 'double quotes', pattern: /\b(?:always\s+use|prefer)\s+double\s+quotes\b/i },
    ],
  },
];

export function lintWorkspace(config: DotagentConfig, rules: AgentRule[]): LintReport {
  const issues: LintIssue[] = [];
  const seenIds = new Map<string, string>();

  for (const rule of rules) {
    // DA001: Duplicate rule ID
    const prevFile = seenIds.get(rule.id);
    if (prevFile) {
      issues.push({
        code: 'DA001',
        severity: 'error',
        file: rule.fileName,
        ruleName: rule.name,
        message: `Duplicate rule slug "${rule.id}" (already defined in ${prevFile}).`,
        hint: 'Give each rule a unique `name` in frontmatter so Cursor .mdc filenames do not collide.',
      });
    } else {
      seenIds.set(rule.id, rule.fileName);
    }

    // DA002: Empty rule body
    if (rule.body.trim().length < 10) {
      issues.push({
        code: 'DA002',
        severity: 'error',
        file: rule.fileName,
        ruleName: rule.name,
        message: `Rule "${rule.name}" has an empty or near-empty body.`,
        hint: 'Add actionable instructions or remove the unused rule file.',
      });
    }

    // DA003: Missing description
    if (!rule.description) {
      issues.push({
        code: 'DA003',
        severity: 'warning',
        file: rule.fileName,
        ruleName: rule.name,
        message: `Rule "${rule.name}" is missing a frontmatter \`description\`.`,
        hint: 'Add `description: ...` so editors like Cursor can auto-select this rule accurately.',
      });
    }

    // DA004: Single rule token bloat
    if (rule.tokenCount > 1500) {
      issues.push({
        code: 'DA004',
        severity: 'warning',
        file: rule.fileName,
        ruleName: rule.name,
        message: `Rule "${rule.name}" is large (~${rule.tokenCount.toLocaleString('en-US')} tokens).`,
        hint: 'Split oversized rules into focused glob-scoped files so agents only load what they need.',
      });
    }
  }

  const totalRuleTokens = rules.reduce((sum, r) => sum + r.tokenCount, 0);
  if (config.maxTokens !== undefined && totalRuleTokens > config.maxTokens) {
    issues.push({
      code: 'DA004',
      severity: 'error',
      message: `Total rule context (~${totalRuleTokens.toLocaleString('en-US')} tokens) exceeds configured maxTokens budget (${config.maxTokens.toLocaleString('en-US')}).`,
      hint: 'Trim verbose prose, remove redundant examples, or scope rules to specific globs.',
    });
  }

  // DA005: Cross-rule contradictions
  for (const check of CONTRADICTION_CHECKS) {
    const matchedOptions = new Map<string, string[]>();
    for (const rule of rules) {
      for (const opt of check.options) {
        if (opt.pattern.test(rule.body)) {
          const list = matchedOptions.get(opt.label) ?? [];
          list.push(rule.fileName);
          matchedOptions.set(opt.label, list);
        }
      }
    }
    if (matchedOptions.size > 1) {
      const summary = Array.from(matchedOptions.entries())
        .map(([label, files]) => `"${label}" (${files.join(', ')})`)
        .join(' vs ');
      issues.push({
        code: 'DA005',
        severity: 'warning',
        message: `Conflicting directives for ${check.topic}: ${summary}.`,
        hint: 'Resolve contradictory instructions across rules so coding agents behave consistently.',
      });
    }
  }

  // DA006: Hardcoded secrets in dotagent.json mcpServers
  if (config.mcpServers) {
    for (const [serverName, def] of Object.entries(config.mcpServers)) {
      const candidates = [
        ...Object.values(def.env ?? {}),
        ...Object.values(def.headers ?? {}),
        ...(def.args ?? []),
        def.url ?? '',
      ];
      for (const val of candidates) {
        if (SECRET_PATTERNS.some((re) => re.test(val))) {
          issues.push({
            code: 'DA006',
            severity: 'error',
            file: 'dotagent.json',
            ruleName: `mcp:${serverName}`,
            message: `Plaintext secret or credential detected in MCP server "${serverName}".`,
            hint: 'Replace hardcoded secrets with environment variable placeholders like "${API_KEY}" before syncing.',
          });
          break;
        }
      }
    }
  }

  const errorCount = issues.filter((i) => i.severity === 'error').length;
  const warningCount = issues.filter((i) => i.severity === 'warning').length;

  return {
    issues,
    totalRules: rules.length,
    totalRuleTokens,
    errorCount,
    warningCount,
  };
}
