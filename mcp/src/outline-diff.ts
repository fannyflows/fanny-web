import { compactOutline, outlineElements } from './compact-outline.js';

export const outlineDiffFormat = 'fanny-outline-diff/1';

export type OutlineDiffEntry = {
  mark: '+' | '-' | '~';
  line: string;
};

export type OutlineDiff = {
  entries: OutlineDiffEntry[];
  added: number;
  removed: number;
  changed: number;
  unchanged: number;
};

type Row = { line: string; identity: string | null };

function identityOf(compactLine: string): string | null {
  const elements = outlineElements([compactLine]);
  if (elements.length === 0) return null;
  const fields = elements[0]!;
  if (fields.key) return `key:${fields.key}`;
  if (fields.identifier) return `identifier:${fields.identifier}`;
  return null;
}

/** Diffs previous against current using compact outline rows. */
export function diffOutlines(
  previous: string[],
  current: string[],
): OutlineDiff {
  const before: Row[] = previous.map((line) => {
    const compact = compactOutline([line]);
    return { line: compact, identity: identityOf(compact) };
  });
  const after: Row[] = current.map((line) => {
    const compact = compactOutline([line]);
    return { line: compact, identity: identityOf(compact) };
  });
  const usedBefore = new Set<number>();
  const usedAfter = new Set<number>();
  const entries: OutlineDiffEntry[] = [];
  let unchanged = 0;

  for (let i = 0; i < before.length; i++) {
    const id = before[i]!.identity;
    if (!id) continue;
    for (let j = 0; j < after.length; j++) {
      if (usedAfter.has(j) || after[j]!.identity !== id) continue;
      usedBefore.add(i);
      usedAfter.add(j);
      if (before[i]!.line === after[j]!.line) unchanged++;
      else entries.push({ mark: '~', line: after[j]!.line });
      break;
    }
  }

  const leftoverAfter: Row[] = [];
  for (let j = 0; j < after.length; j++) {
    if (!usedAfter.has(j)) leftoverAfter.push(after[j]!);
  }

  for (let i = 0; i < before.length; i++) {
    if (usedBefore.has(i)) continue;
    const index = leftoverAfter.findIndex(
      (other) => other.line === before[i]!.line,
    );
    if (index >= 0) {
      leftoverAfter.splice(index, 1);
      unchanged++;
    } else {
      entries.push({ mark: '-', line: before[i]!.line });
    }
  }
  for (const row of leftoverAfter) {
    entries.push({ mark: '+', line: row.line });
  }

  let added = 0;
  let removed = 0;
  let changed = 0;
  for (const entry of entries) {
    if (entry.mark === '+') added++;
    else if (entry.mark === '-') removed++;
    else changed++;
  }
  return { entries, added, removed, changed, unchanged };
}

export function outlineDiffText(
  diff: OutlineDiff,
  args: { status: string; count: number; truncated: boolean },
): string {
  return [
    `${outlineDiffFormat} status=${args.status} count=${args.count} truncated=${args.truncated} added=${diff.added} removed=${diff.removed} changed=${diff.changed} unchanged=${diff.unchanged}`,
    ...diff.entries.map((entry) => `${entry.mark} ${entry.line}`),
  ].join('\n');
}
