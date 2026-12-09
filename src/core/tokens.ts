/**
 * Lightweight calibrated zero-dependency LLM token estimator for Markdown rules & JSON configs.
 */
export function estimateTokens(text: string): number {
  if (!text) return 0;
  const chunks = text.match(/[A-Za-z0-9_]+|[^\sA-Za-z0-9_]+|\s+/g);
  if (!chunks) return 0;

  let tokens = 0;
  for (const chunk of chunks) {
    if (/^\s+$/.test(chunk)) {
      const newlines = (chunk.match(/\n/g) ?? []).length;
      tokens += newlines;
      if (chunk.length > 4) tokens += Math.ceil((chunk.length - newlines) / 4);
      continue;
    }
    if (/^[A-Za-z0-9_]+$/.test(chunk)) {
      const parts = chunk
        .replace(/([a-z])([A-Z])/g, '$1 $2')
        .split(/[_\s]+/)
        .filter(Boolean);
      for (const word of parts) {
        tokens += word.length <= 4 ? 1 : Math.ceil(word.length / 4.1);
      }
      continue;
    }
    tokens += Math.max(1, Math.ceil(chunk.length * 0.65));
  }
  return Math.max(1, Math.round(tokens));
}
