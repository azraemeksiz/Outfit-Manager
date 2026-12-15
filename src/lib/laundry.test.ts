import { describe, expect, it } from 'vitest';
import { isDirty } from './laundry';

describe('clean or dirty (2026-12-15)', () => {
  it('only Clean and no status are clean; Dirty and the old Laundry and Drying are dirty', () => {
    expect(isDirty({ status: 'Clean' })).toBe(false);
    expect(isDirty({ status: null })).toBe(false);
    expect(isDirty({})).toBe(false);
    for (const status of ['Dirty', 'Laundry', 'Drying']) expect(isDirty({ status }), status).toBe(true);
  });
});
