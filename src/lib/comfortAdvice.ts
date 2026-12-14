import { lightJacketLimit } from './comfortZones';
import type { FeedbackEntry } from './personal';

/**
 * K4: how the user feels the temperature, learned from "not for today's weather" + "I'd be cold / too warm" and the
 * temperature of that day. When the same thing happened at least ADVICE_MIN_DAYS times in the last ADVICE_DAYS days,
 * one change of a personal limit is proposed. The app never changes a setting by itself.
 */
export const ADVICE_MIN_DAYS = 2;
export const ADVICE_DAYS = 60;

export interface Limits {
  coldThreshold: number;
  heatThreshold: number;
  lightOuterwearMax?: number | null;
}

export interface LimitAdvice {
  /** cold = coat limit, light = light jacket limit, heat = warm limit */
  setting: 'cold' | 'light' | 'heat';
  from: number;
  to: number;
  /** how many days it is based on */
  count: number;
  feel: 'cold' | 'warm';
}

const WARM_COATS = ['coat', 'puffer'];
type OnTop = 'none' | 'jacket' | 'coat';
/** What the outfit of that day had on top: it shows which zone the day was in for the app then. */
function onTop(e: FeedbackEntry): OnTop {
  const outer = (e.items ?? []).filter((i) => i.category === 'outerwear');
  if (!outer.length) return 'none';
  return outer.some((i) => WARM_COATS.includes(i.type ?? '')) ? 'coat' : 'jacket';
}

/**
 * Which limit one day speaks about, and where it should move so that the day would have been fine; null when the
 * current limits already give that day what was missing (the change was made) or there is nothing to offer.
 */
function wanted(feel: 'cold' | 'warm', t: number, top: OnTop, l: Required<Limits>): { setting: LimitAdvice['setting']; to: number } | null {
  const light = lightJacketLimit(l.coldThreshold, l.heatThreshold, l.lightOuterwearMax);
  const r = Math.round(t);
  if (feel === 'cold') {
    // no jacket that day: the light jacket should reach this temperature
    if (top === 'none') return t > light ? { setting: 'light', to: Math.min(r, l.heatThreshold) } : null;
    // a light jacket that day: the coat should start above this temperature
    if (top === 'jacket') return t >= l.coldThreshold ? { setting: 'cold', to: Math.min(r + 1, light) } : null;
    return null; // a coat already: nothing warmer to offer
  }
  // a coat that day: coat only below this temperature
  if (top === 'coat') return t < l.coldThreshold ? { setting: 'cold', to: r } : null;
  // a jacket that day: no jacket from here
  if (top === 'jacket') return t <= light ? { setting: 'light', to: Math.max(r - 1, l.coldThreshold) } : null;
  // nothing on top and still too warm: warm from this temperature
  return t <= l.heatThreshold ? { setting: 'heat', to: Math.max(r, light) } : null;
}

export function limitAdvice(entries: FeedbackEntry[], limits: Limits, now: number = Date.now()): LimitAdvice | null {
  const l = { lightOuterwearMax: null, ...limits } as Required<Limits>;
  const light = lightJacketLimit(l.coldThreshold, l.heatThreshold, l.lightOuterwearMax);
  const current = { cold: l.coldThreshold, light, heat: l.heatThreshold };
  const groups = new Map<string, { setting: LimitAdvice['setting']; feel: 'cold' | 'warm'; targets: number[] }>();
  for (const e of entries) {
    if (e.signal !== 'dislike' || e.reason !== 'weather' || !e.feel || typeof e.temperature !== 'number') continue;
    if (e.created_at && now - new Date(e.created_at).getTime() > ADVICE_DAYS * 86400000) continue;
    const w = wanted(e.feel, e.temperature, onTop(e), l);
    if (!w || w.to === current[w.setting]) continue;
    const key = `${w.setting}:${e.feel}`;
    const g = groups.get(key) ?? { setting: w.setting, feel: e.feel, targets: [] };
    g.targets.push(w.to);
    groups.set(key, g);
  }
  let best: LimitAdvice | null = null;
  for (const g of groups.values()) {
    if (g.targets.length < ADVICE_MIN_DAYS) continue;
    // far enough to cover every one of those days
    const to = g.feel === 'cold' ? Math.max(...g.targets) : Math.min(...g.targets);
    const advice: LimitAdvice = { setting: g.setting, from: current[g.setting], to, count: g.targets.length, feel: g.feel };
    if (!best || advice.count > best.count) best = advice;
  }
  return best;
}
