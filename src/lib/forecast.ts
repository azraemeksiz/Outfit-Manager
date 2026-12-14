/**
 * The day ahead from Open-Meteo's hourly forecast: is rain likely in the coming hours (take an umbrella), and does
 * it get colder later than now, into a zone that needs a jacket or a coat (take one along)?
 * Pure function, so it is tested without the network.
 */

/** Rain counts as likely from this chance (%) in one of the coming hours. */
export const RAIN_CHANCE = 50;
/** How many hours ahead rain is looked for. */
export const RAIN_HOURS_AHEAD = 12;
/** How many hours ahead a drop in temperature is looked for. */
export const COLDER_HOURS_AHEAD = 8;

export interface HourlyForecast {
  apparent_temperature: number[];
  precipitation_probability?: (number | null)[];
  time?: string[];
}

export interface Outlook {
  /** The first coming hour (0-23) with a likely chance of rain, or null. */
  rain: { fromHour: number } | null;
  /** The first coming hour that is in a colder zone than now, or null. */
  colder: { atHour: number; temperature: number; needs: 'jacket' | 'coat' } | null;
}

interface Limits {
  coldThreshold: number;
  heatThreshold: number;
  lightOuterwearMax?: number | null;
}

/** 2 = coat weather, 1 = light jacket weather, 0 = no jacket (same limits as the recommender). */
function zone(t: number, l: Limits): number {
  if (t < l.coldThreshold) return 2;
  const light = Math.min(l.lightOuterwearMax ?? l.coldThreshold + 5, l.heatThreshold);
  return t <= light ? 1 : 0;
}

/** `hour` is the current hour index into the forecast (it starts at midnight today). */
export function dayOutlook(forecast: HourlyForecast, hour: number, limits: Limits): Outlook {
  const temps = forecast.apparent_temperature ?? [];
  const probs = forecast.precipitation_probability ?? [];

  let rain: Outlook['rain'] = null;
  // the rest of today only (the forecast also holds tomorrow): the page says "Rain today"
  const endOfToday = hour - (hour % 24) + 24;
  for (let h = hour; h < Math.min(hour + RAIN_HOURS_AHEAD, probs.length, endOfToday); h++) {
    if ((probs[h] ?? 0) >= RAIN_CHANCE) {
      rain = { fromHour: h % 24 };
      break;
    }
  }

  let colder: Outlook['colder'] = null;
  const now = temps[hour];
  if (typeof now === 'number') {
    const zoneNow = zone(now, limits);
    for (let h = hour + 1; h <= Math.min(hour + COLDER_HOURS_AHEAD, temps.length - 1, endOfToday - 1); h++) {
      const t = temps[h];
      if (typeof t !== 'number') continue;
      const z = zone(t, limits);
      if (z > zoneNow) {
        colder = { atHour: h % 24, temperature: Math.round(t), needs: z === 2 ? 'coat' : 'jacket' };
        break;
      }
    }
  }
  return { rain, colder };
}
