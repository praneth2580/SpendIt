import { describe, expect, it } from 'vitest';
import { hashRecord } from './hash';

describe('hashRecord', () => {
  it('ignores field order and missing fields', () => {
    expect(hashRecord({ a: 1, b: { c: 2, d: 3 } })).toBe(hashRecord({ b: { d: 3, c: 2 }, a: 1 }));
    expect(hashRecord({ a: 1, b: undefined })).toBe(hashRecord({ a: 1 }));
  });

  it('notices a changed value', () => {
    expect(hashRecord({ id: '1', amount: 5 })).not.toBe(hashRecord({ id: '1', amount: 6 }));
  });
});
