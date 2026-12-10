import type { ArtifactStatus, LintReport, SyncSummary } from '../types.js';

interface Style {
  bold: (s: string) => string;
  dim: (s: string) => string;
  cyan: (s: string) => string;
  green: (s: string) => string;
  yellow: (s: string) => string;
  red: (s: string) => string;
  bgCyan: (s: string) => string;
  bgGreen: (s: string) => string;
  bgYellow: (s: string) => string;
  bgRed: (s: string) => string;
}

function makeStyle(useColor: boolean): Style {
  const w = (c: string) => (s: string) => (useColor ? `\x1b[${c}m${s}\x1b[0m` : s);
  return {
    bold: w('1'),
    dim: w('2'),
    cyan: w('36'),
    green: w('32'),
    yellow: w('33'),
    red: w('31'),
    bgCyan: w('46;30;1'),
    bgGreen: w('42;30;1'),
    bgYellow: w('43;30;1'),
    bgRed: w('41;97;1'),
  };
}

function padRight(str: string, len: number): string {
  if (str.length > len) return len > 1 ? str.slice(0, len - 1) + '…' : str.slice(0, len);
  return str + ' '.repeat(len - str.length);
}

function padLeft(str: string, len: number): string {
  return str.length >= len ? str : ' '.repeat(len - str.length) + str;
}

export function resolveUseColor(noColorFlag?: boolean): boolean {
  if (noColorFlag) return false;
  return (
    process.env['NO_COLOR'] === undefined &&
    (process.env['FORCE_COLOR'] !== undefined || Boolean(process.stdout.isTTY))
  );
}

function formatStatusBadge(item: ArtifactStatus, st: Style): string {
  switch (item.status) {
    case 'synced':
      return st.green('✔ synced');
    case 'drifted':
      return st.yellow('▲ drifted');
    case 'missing':
      return st.cyan('＋ missing');
  }
}

export function formatSyncSummary(
  summary: SyncSummary,
  options: {
    version: string;
    mode: 'sync' | 'dry-run' | 'status' | 'check' | 'demo';
    color?: boolean;
  }
): string {
  const st = makeStyle(options.color ?? resolveUseColor());
  const lines: string[] = [];

  const modeBadge =
    options.mode === 'demo'
      ? st.bgCyan(' DEMO ')
      : options.mode === 'check'
        ? summary.driftedCount === 0 && summary.missingCount === 0 && summary.lint.errorCount === 0
          ? st.bgGreen(' PASS ')
          : st.bgRed(' FAIL ')
        : options.mode === 'dry-run'
          ? st.bgYellow(' DRY RUN ')
          : st.bgGreen(` ${options.mode.toUpperCase()} `);

  lines.push('');
  lines.push(`  ${st.bold(st.cyan('◆ dotagent'))} ${st.dim(`v${options.version}`)}  ${modeBadge}`);
  lines.push(st.dim('  Universal AI Coding Agent Rules & MCP Config Compiler'));
  lines.push(st.dim('  ────────────────────────────────────────────────────────────────────────────'));
  lines.push('');
  lines.push(
    `  ${st.bold('Rules')}    ${summary.rules.length} source rule${summary.rules.length === 1 ? '' : 's'}  ·  ~${summary.lint.totalRuleTokens.toLocaleString(
      'en-US'
    )} tokens`
  );
  lines.push(
    `  ${st.bold('Targets')}  ${summary.artifacts.length} output file${summary.artifacts.length === 1 ? '' : 's'}  ·  ${st.green(
      `${summary.syncedCount} synced`
    )}  ·  ${summary.driftedCount > 0 ? st.yellow(`${summary.driftedCount} drifted`) : st.dim('0 drifted')}  ·  ${
      summary.missingCount > 0 ? st.cyan(`${summary.missingCount} missing`) : st.dim('0 missing')
    }`
  );
  lines.push('');
  lines.push(st.dim('  Target        Output Path                             Rules    Tokens   Status'));
  lines.push(st.dim('  ──────────────────────────────────────────────────────────────────────────────'));

  for (const item of summary.artifacts) {
    const targetCol = padRight(item.artifact.target, 12);
    const pathCol = padRight(item.artifact.relativePath, 38);
    const countCol = padLeft(String(item.artifact.ruleCount), 5);
    const tokCol = padLeft(`~${item.artifact.tokenCount.toLocaleString('en-US')}`, 9);
    const wasWritten = summary.writtenFiles.includes(item.artifact.relativePath);
    const statusText =
      options.mode === 'sync' && wasWritten
        ? st.green('✔ written')
        : formatStatusBadge(item, st);
    lines.push(`  ${st.bold(targetCol)}  ${pathCol}  ${countCol}  ${tokCol}   ${statusText}`);
  }

  if (summary.prunedFiles && summary.prunedFiles.length > 0) {
    lines.push('');
    const actionLabel = options.mode === 'dry-run' ? 'Would prune orphaned managed file(s):' : 'Pruned orphaned managed file(s):';
    lines.push(`  ${st.yellow(actionLabel)} ${summary.prunedFiles.join(', ')}`);
  } else if (summary.orphanedFiles && summary.orphanedFiles.length > 0) {
    lines.push('');
    lines.push(
      `  ${st.yellow(`Found ${summary.orphanedFiles.length} orphaned managed file(s):`)} ${summary.orphanedFiles.join(', ')} ${st.dim('(run `dotagent sync --prune` to remove)')}`
    );
  }

  if (summary.lint.issues.length > 0) {
    lines.push('');
    lines.push(...formatLintSection(summary.lint, st));
  } else {
    lines.push('');
    lines.push(`  ${st.green('✔ Lint clean — no duplicate rules, contradictions, or token bloat detected.')}`);
  }

  if (summary.rules.length === 0) {
    lines.push('');
    lines.push(
      `  ${st.yellow('No rules found in .agents/rules/ — run')} ${st.cyan('npx dotagent init')} ${st.yellow('to scaffold or import existing files.')}`
    );
  }
  lines.push('');
  return lines.join('\n');
}

export function formatLintReport(lint: LintReport, version: string, color?: boolean): string {
  const st = makeStyle(color ?? resolveUseColor());
  const lines: string[] = [];
  lines.push('');
  lines.push(`  ${st.bold(st.cyan('◆ dotagent lint'))} ${st.dim(`v${version}`)}`);
  lines.push(st.dim('  ────────────────────────────────────────────────────────────────────────────'));
  lines.push(
    `  Scanned ${lint.totalRules} rule(s) (~${lint.totalRuleTokens.toLocaleString('en-US')} tokens) · ${
      lint.errorCount > 0 ? st.red(`${lint.errorCount} error(s)`) : st.green('0 errors')
    } · ${lint.warningCount > 0 ? st.yellow(`${lint.warningCount} warning(s)`) : st.dim('0 warnings')}`
  );
  lines.push('');
  if (lint.issues.length === 0) {
    lines.push(`  ${st.green('✔ All rules look clean and consistent!')}`);
  } else {
    lines.push(...formatLintSection(lint, st));
  }
  if (lint.totalRules === 0) {
    lines.push('');
    lines.push(
      `  ${st.yellow('No rules found in .agents/rules/ — run')} ${st.cyan('npx dotagent init')} ${st.yellow('to scaffold or import existing files.')}`
    );
  }
  lines.push('');
  return lines.join('\n');
}

function formatLintSection(lint: LintReport, st: Style): string[] {
  const lines: string[] = [
    `  ${st.bold(`Lint Findings (${lint.issues.length})`)}`,
    '',
  ];
  for (const issue of lint.issues) {
    const pill =
      issue.severity === 'error'
        ? st.bgRed(' ERROR ')
        : issue.severity === 'warning'
          ? st.bgYellow(' WARN  ')
          : st.bgCyan(' INFO  ');
    const loc = [issue.file, issue.ruleName].filter(Boolean).join(' · ');
    lines.push(`  ${pill} ${st.bold(issue.code)} ${st.dim(loc ? `(${loc})` : '')}`);
    lines.push(`          ${issue.message}`);
    lines.push(`          ${st.dim('Hint:')} ${st.cyan(issue.hint)}`);
    lines.push('');
  }
  return lines;
}

export function formatDiffOutput(statuses: ArtifactStatus[], color?: boolean): string {
  const st = makeStyle(color ?? resolveUseColor());
  const changed = statuses.filter((s) => s.status !== 'synced');
  const lines: string[] = [''];
  if (changed.length === 0) {
    lines.push(`  ${st.green('✔ All target files are completely up to date with .agents/rules.')}`);
    lines.push('');
    return lines.join('\n');
  }

  for (const item of changed) {
    lines.push(
      `  ${st.bold(item.artifact.relativePath)}  ${formatStatusBadge(item, st)} ${st.dim(`(${item.artifact.target})`)}`
    );
    if (item.status === 'missing') {
      lines.push(st.cyan(`    + Would create file (~${item.artifact.tokenCount} tokens)`));
    } else if (item.diffLines && item.diffLines.length > 0) {
      for (const dl of item.diffLines) {
        if (dl.startsWith('+')) lines.push(`    ${st.green(dl)}`);
        else if (dl.startsWith('-')) lines.push(`    ${st.red(dl)}`);
        else lines.push(`    ${st.dim(dl)}`);
      }
    }
    lines.push('');
  }
  return lines.join('\n');
}
