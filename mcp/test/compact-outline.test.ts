import { describe, expect, it } from 'vitest';
import {
  compactOutline,
  isTruncatedOutline,
  outlineElements,
} from '../src/compact-outline.js';

describe('compact outline', () => {
  it('reorders fields stably', () => {
    expect(
      compactOutline([
        'key=save text="Save \\"now\\"" label="Save action" identifier="saveButton" type=ElevatedButton',
        'text="Name" type=TextField key=name',
      ]),
    ).toBe(
      [
        'type=ElevatedButton text="Save \\"now\\"" label="Save action" identifier="saveButton" key=save',
        'type=TextField text="Name" key=name',
      ].join('\n'),
    );
  });

  it('detects truncation markers', () => {
    expect(isTruncatedOutline(['type=Button text="Save"', '… 4 more'])).toBe(
      true,
    );
    expect(isTruncatedOutline(['type=Button text="Save"'])).toBe(false);
  });

  it('parses elements', () => {
    expect(outlineElements(['type=Button text="Save" key=save'])).toEqual([
      { type: 'Button', text: 'Save', key: 'save' },
    ]);
  });
});
