import { describe, expect, it } from 'vitest';
import { autoName } from './autoName';
import { shadeName } from './personal';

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
  it('a medium blue piece is blue, not denim, whatever the fabric (user report 2026-12-20)', () => {
    for (const hex of ['#4a6fa5', '#3b6ea5', '#4682b4', '#2c5aa0']) expect(autoName(hex, 'T-shirt', 'top'), hex).toBe('Blue t-shirt');
    expect(autoName('#4a6fa5', 'Denim jacket', 'outerwear')).toBe('Blue denim jacket');
  });
  it('the learned colours do not call it denim either', () => {
    expect(shadeName('#4a6fa5')).toBe('medium blue');
  });
  it('the colours of violet-to-orange shorts get the names people use', () => {
    expect(['#6f16de', '#9a14c4', '#e8475f', '#f0643c'].map(shadeName)).toEqual(['bright violet', 'bright purple', 'bright pink', 'bright orange']);
    expect(['#d62828', '#e61f2c', '#b3001b'].map(shadeName)).toEqual(['bright red', 'bright red', 'bright red']);
  });
});
