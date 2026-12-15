import { describe, expect, it } from 'vitest';
import { autoName } from './autoName';

describe('automatic piece names', () => {
  it('colour + short type', () => {
    expect(autoName('#1b2a4a', 'Sweater / knit', 'top')).toBe('Navy knit');
    expect(autoName('#000000', 'Jeans', 'bottom')).toBe('Black jeans');
    expect(autoName('#5a0f1e', 'Long coat', 'outerwear')).toBe('Burgundy long coat');
  });
  it('without a type the category is used; without a colour only the type', () => {
    expect(autoName('#ffffff', null, 'shoes')).toBe('White shoes');
    expect(autoName(null, 'Sneakers', 'shoes')).toBe('Sneakers');
  });
});
