export interface ParsedFrontmatter {
  data: Record<string, unknown>;
  body: string;
}

function unquote(value: string): string {
  const v = value.trim();
  if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
    return v.slice(1, -1);
  }
  return v;
}

function parseScalar(raw: string): unknown {
  const v = raw.trim();
  if (v === 'true') return true;
  if (v === 'false') return false;
  if (/^-?\d+(?:\.\d+)?$/.test(v)) return Number(v);
  if (v.startsWith('[') && v.endsWith(']')) {
    const inner = v.slice(1, -1).trim();
    if (!inner) return [];
    return inner
      .split(',')
      .map((item) => unquote(item))
      .filter((item) => item.length > 0);
  }
  return unquote(v);
}

/**
 * Parses YAML-style frontmatter delimited by `---` at the start of a Markdown file.
 * Supports scalars, inline arrays `[a, b]`, and multiline `- item` lists.
 */
export function parseFrontmatter(content: string): ParsedFrontmatter {
  const normalized = content.replace(/\r\n/g, '\n');
  if (!normalized.startsWith('---\n')) {
    return { data: {}, body: normalized.trim() };
  }

  const endIdx = normalized.indexOf('\n---', 4);
  if (endIdx === -1) {
    return { data: {}, body: normalized.trim() };
  }

  const fmBlock = normalized.slice(4, endIdx);
  const body = normalized.slice(endIdx + 4).replace(/^\n+/, '').trim();

  const data: Record<string, unknown> = {};
  const lines = fmBlock.split('\n');
  let activeArrayKey: string | null = null;

  for (const rawLine of lines) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith('#')) continue;

    if (activeArrayKey && trimmed.startsWith('- ')) {
      const arr = data[activeArrayKey] as string[];
      arr.push(unquote(trimmed.slice(2)));
      continue;
    }

    const colonIdx = rawLine.indexOf(':');
    if (colonIdx <= 0) {
      activeArrayKey = null;
      continue;
    }

    const key = rawLine.slice(0, colonIdx).trim();
    const rest = rawLine.slice(colonIdx + 1).trim();

    if (!rest) {
      data[key] = [];
      activeArrayKey = key;
    } else {
      activeArrayKey = null;
      data[key] = parseScalar(rest);
    }
  }

  return { data, body };
}

export function slugify(input: string): string {
  return input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '') || 'rule';
}
