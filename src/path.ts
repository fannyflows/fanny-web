const ARRAY_SEGMENT = /^(\w+)\[(\d+)\]$/;

/**
 * Walk a dotted / bracket path inside decoded JSON.
 * Missing keys and out-of-range indexes return `null`.
 */
export function resolvePath(data: unknown, path: string): unknown {
  let current: unknown = data;
  for (const segment of path.split('.')) {
    if (current == null) return null;
    const arrayMatch = ARRAY_SEGMENT.exec(segment);
    if (arrayMatch) {
      if (typeof current !== 'object' || Array.isArray(current)) return null;
      const list = (current as Record<string, unknown>)[arrayMatch[1]!];
      const index = Number(arrayMatch[2]);
      if (!Array.isArray(list) || index < 0 || index >= list.length) {
        return null;
      }
      current = list[index];
    } else {
      if (typeof current !== 'object' || Array.isArray(current)) return null;
      current = (current as Record<string, unknown>)[segment];
    }
  }
  return current;
}
