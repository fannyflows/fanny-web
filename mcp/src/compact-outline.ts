const FIELD_ORDER = ['type', 'text', 'label', 'identifier', 'key'] as const;
const OVERFLOW = /^… [0-9]+ more$/;

type FieldName = (typeof FIELD_ORDER)[number];

function unquote(value: string): string {
  if (value.length < 2 || !value.startsWith('"') || !value.endsWith('"')) {
    return value;
  }
  return value.slice(1, -1).replace(/\\(.)/g, (_, ch: string) => ch);
}

function quote(value: string): string {
  return `"${value
    .replace(/\\/g, '\\\\')
    .replace(/"/g, '\\"')
    .replace(/\r/g, '\\r')
    .replace(/\n/g, '\\n')}"`;
}

function isFieldChar(code: number): boolean {
  return (code >= 65 && code <= 90) || (code >= 97 && code <= 122);
}

function parseRow(line: string): Record<string, string> | null {
  if (line.includes('\r') || line.includes('\n')) return null;
  const fields: Record<string, string> = {};
  let cursor = 0;
  while (cursor < line.length) {
    const nameStart = cursor;
    while (cursor < line.length && isFieldChar(line.charCodeAt(cursor))) {
      cursor++;
    }
    if (nameStart === cursor || cursor >= line.length || line[cursor] !== '=') {
      return null;
    }
    const name = line.slice(nameStart, cursor);
    if (!(FIELD_ORDER as readonly string[]).includes(name) || name in fields) {
      return null;
    }
    cursor++;
    const valueStart = cursor;
    if (cursor < line.length && line[cursor] === '"') {
      cursor++;
      let escaped = false;
      let closed = false;
      while (cursor < line.length) {
        const char = line[cursor++]!;
        if (escaped) {
          escaped = false;
        } else if (char === '\\') {
          escaped = true;
        } else if (char === '"') {
          closed = true;
          break;
        }
      }
      if (!closed || escaped) return null;
    } else {
      while (cursor < line.length && line[cursor] !== ' ') cursor++;
    }
    const value = line.slice(valueStart, cursor);
    if (value.length === 0 || (cursor < line.length && line[cursor] !== ' ')) {
      return null;
    }
    fields[name] = value;
    while (cursor < line.length && line[cursor] === ' ') cursor++;
  }
  return Object.keys(fields).length === 0 ? null : fields;
}

function compactRow(line: string): string {
  if (OVERFLOW.test(line)) return line;
  const fields = parseRow(line);
  if (!fields) return `row=${quote(line)}`;
  return FIELD_ORDER.filter((name) => name in fields)
    .map((name) => `${name}=${fields[name]}`)
    .join(' ');
}

/** Projects outline rows into a stable, one-physical-line format. */
export function compactOutline(lines: string[]): string {
  return lines.map(compactRow).join('\n');
}

/** Whether lines include Fanny's truncation marker (`… N more`). */
export function isTruncatedOutline(lines: string[]): boolean {
  return lines.some((line) => OVERFLOW.test(line));
}

/** Projects outline rows into typed element objects. */
export function outlineElements(
  lines: string[],
): Array<Record<string, string>> {
  const out: Array<Record<string, string>> = [];
  for (const line of lines) {
    if (OVERFLOW.test(line)) continue;
    const fields = parseRow(line);
    if (!fields) {
      out.push({ row: line });
      continue;
    }
    const element: Record<string, string> = {};
    for (const name of FIELD_ORDER) {
      if (fields[name] != null) element[name] = unquote(fields[name]!);
    }
    out.push(element);
  }
  return out;
}

export type { FieldName };
