import { learnedColor } from './personal';

/**
 * A name for a new piece from its colour and type (2026-12-15), e.g. "Navy knit", so a piece can be added without
 * typing. The user can still change it. Labels with a slash or brackets keep their first, shortest part.
 */
const SHORT: Record<string, string> = {
  'Button-up shirt': 'shirt',
  'Sweater / knit': 'knit',
  'Polo shirt': 'polo',
  'Tank / crop top': 'top',
  'Cargo trousers': 'cargo trousers',
  'Sweatpants / joggers': 'joggers',
  'Denim shorts (jorts)': 'jorts',
  'Skirt (casual)': 'skirt',
  'Sport / fabric shorts': 'shorts',
  'Pencil / office skirt': 'pencil skirt',
  'Trench / light coat': 'trench',
  'Flats / ballet flats': 'flats',
  'Slippers / flip-flops': 'slippers',
  'Satin / lace / corset top': 'top',
  'Party skirt (satin, sequin)': 'party skirt'
};

const CATEGORY_WORD: Record<string, string> = {
  top: 'top',
  bottom: 'trousers',
  dress: 'dress',
  outerwear: 'jacket',
  shoes: 'shoes'
};

export function autoName(hex: string | null | undefined, typeLabel: string | null | undefined, category: string): string {
  // 'denim' is the name of a colour family (a medium blue): a plain blue T-shirt is not a denim T-shirt
  const learned = hex ? learnedColor(hex) : null;
  const colour = learned === 'denim' ? 'blue' : learned;
  const thing = typeLabel ? (SHORT[typeLabel] ?? typeLabel.toLowerCase()) : (CATEGORY_WORD[category] ?? 'piece');
  const text = colour ? `${colour} ${thing}` : thing;
  return text.charAt(0).toUpperCase() + text.slice(1);
}
