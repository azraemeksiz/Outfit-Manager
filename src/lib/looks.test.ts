import { describe, expect, it } from 'vitest';
import { DEFAULT_LOOK, LOOKS, getLook, lookContext } from './looks';
import { OCCASIONS } from './occasions';
import { STYLES } from './styles';

/**
 * Plan v4 / S1: occasion and style become ONE list of looks. A look is a row of a table: the occasion tag
 * filter it uses and the style knobs it uses. Smart is folded into Work/School, Party into Going out.
 * There is no "Any": the page always has a look (Everyday by default).
 */
describe('looks', () => {
  it('is one list of nine looks, in this order, without Any, Smart or Party', () => {
    expect(LOOKS.map((l) => l.id)).toEqual([
      'everyday',
      'work',
      'out',
      'formal',
      'sport',
      'indoor',
      'streetwear',
      'minimal',
      'maximalist'
    ]);
    const labels = LOOKS.map((l) => l.label);
    expect(labels).toEqual([
      'Everyday',
      'Work/School',
      'Going out',
      'Formal',
      'Sport',
      'Indoor',
      'Streetwear',
      'Minimal',
      'Maximalist'
    ]);
    for (const gone of ['Any', 'Smart', 'Party', 'Casual']) expect(labels).not.toContain(gone);
  });

  it('opens with Everyday', () => {
    expect(DEFAULT_LOOK).toBe('everyday');
  });

  it('maps every look to the occasion filter and the style knobs it uses', () => {
    expect(lookContext('everyday')).toEqual({ occasion: 'Casual', style: 'everyday' });
    expect(lookContext('work')).toEqual({ occasion: 'Work', style: 'smart' });
    expect(lookContext('sport')).toEqual({ occasion: 'Sport', style: 'sporty' });
    // No style of their own yet (decided for S1): scored as without a style, like before.
    expect(lookContext('out')).toEqual({ occasion: 'Out', style: null });
    expect(lookContext('formal')).toEqual({ occasion: 'Formal', style: null });
    expect(lookContext('indoor')).toEqual({ occasion: 'Indoor', style: null });
    // Style only, no occasion filter (decided for S1): the type rules of S2 clean them up.
    expect(lookContext('streetwear')).toEqual({ occasion: '', style: 'streetwear' });
    expect(lookContext('minimal')).toEqual({ occasion: '', style: 'minimal' });
    expect(lookContext('maximalist')).toEqual({ occasion: '', style: 'maximalist' });
  });

  it('only uses occasions and styles that exist', () => {
    const styleIds = STYLES.map((s) => s.id) as string[];
    for (const l of LOOKS) {
      if (l.occasion) expect(OCCASIONS as readonly string[]).toContain(l.occasion);
      if (l.style) expect(styleIds).toContain(l.style);
    }
  });

  it('falls back to Everyday for an unknown id', () => {
    expect(getLook('nope' as never).id).toBe('everyday');
  });
});
