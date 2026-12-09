import fs from 'node:fs';
import path from 'node:path';
import type { ArtifactStatus, CompiledArtifact } from '../types.js';

function normalizeNewlines(s: string): string {
  return s.replace(/\r\n/g, '\n');
}

/**
 * Produces a concise human-readable line diff (up to maxChanges lines).
 */
export function computeSimpleDiff(expected: string, actual: string, maxLines = 40): string[] {
  const expLines = normalizeNewlines(expected).split('\n');
  const actLines = normalizeNewlines(actual).split('\n');
  const diff: string[] = [];

  const maxLen = Math.max(expLines.length, actLines.length);
  for (let i = 0; i < maxLen; i++) {
    const e = expLines[i];
    const a = actLines[i];
    if (e === a) continue;
    if (a !== undefined) diff.push(`- L${i + 1}: ${a}`);
    if (e !== undefined) diff.push(`+ L${i + 1}: ${e}`);
    if (diff.length >= maxLines) {
      diff.push(`… (truncated after ${maxLines} diff lines)`);
      break;
    }
  }
  return diff;
}

export function evaluateArtifactStatuses(
  cwd: string,
  artifacts: CompiledArtifact[]
): ArtifactStatus[] {
  return artifacts.map((artifact) => {
    const absPath = path.resolve(cwd, artifact.relativePath);
    if (!fs.existsSync(absPath)) {
      return {
        artifact,
        status: 'missing',
      };
    }

    const existingContent = fs.readFileSync(absPath, 'utf8');
    if (normalizeNewlines(existingContent) === normalizeNewlines(artifact.content)) {
      return {
        artifact,
        status: 'synced',
        existingContent,
      };
    }

    return {
      artifact,
      status: 'drifted',
      existingContent,
      diffLines: computeSimpleDiff(artifact.content, existingContent),
    };
  });
}

export function writeArtifacts(
  cwd: string,
  statuses: ArtifactStatus[],
  options: { dryRun?: boolean } = {}
): string[] {
  const written: string[] = [];
  for (const item of statuses) {
    if (item.status === 'synced') continue;
    const absPath = path.resolve(cwd, item.artifact.relativePath);
    if (!options.dryRun) {
      fs.mkdirSync(path.dirname(absPath), { recursive: true });
      fs.writeFileSync(absPath, item.artifact.content, 'utf8');
    }
    written.push(item.artifact.relativePath);
  }
  return written;
}
