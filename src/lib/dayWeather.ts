/**
 * The weather on the home page (2026-12-15): now, and the next morning, afternoon and evening, all as feels-like
 * temperatures (the same value the suggestions use). Open-Meteo hourly arrays start at 00:00 of today.
 */
export interface HourlyWeather {
  apparent_temperature: number[];
  precipitation_probability?: (number | null)[];
  weather_code?: number[];
}

export interface DayPart {
  label: string;
  hour: number;
  temperature: number;
  rainChance: number;
  sky: Sky;
}

export type Sky = 'clear' | 'cloudy' | 'fog' | 'rain' | 'snow' | 'storm';

/** WMO weather codes (Open-Meteo) grouped into what the page shows. */
export function skyOf(code: number | undefined): Sky {
  if (code === undefined || code <= 1) return 'clear';
  if (code <= 3) return 'cloudy';
  if (code === 45 || code === 48) return 'fog';
  if ((code >= 71 && code <= 77) || code === 85 || code === 86) return 'snow';
  if (code >= 95) return 'storm';
  return 'rain';
}

const PARTS: [string, number][] = [
  ['Morning', 9],
  ['Afternoon', 15],
  ['Evening', 20]
];

function at(w: HourlyWeather, index: number, label: string, hour: number): DayPart | null {
  const t = w.apparent_temperature[index];
  if (t === undefined || t === null) return null;
  return {
    label,
    hour,
    temperature: Math.round(t),
    rainChance: Math.round(w.precipitation_probability?.[index] ?? 0),
    sky: skyOf(w.weather_code?.[index])
  };
}

/** Now, and the next three parts of the day; a part that has passed is taken from tomorrow. */
export function dayParts(w: HourlyWeather, nowHour: number): { now: DayPart | null; parts: DayPart[] } {
  const parts = PARTS.map(([label, hour]) =>
    hour > nowHour ? at(w, hour, label, hour) : at(w, 24 + hour, `Tomorrow ${label.toLowerCase()}`, hour)
  ).filter((p): p is DayPart => p !== null);
  parts.sort((a, b) => (a.label.startsWith('Tomorrow') ? 24 : 0) + a.hour - ((b.label.startsWith('Tomorrow') ? 24 : 0) + b.hour));
  return { now: at(w, nowHour, 'Now', nowHour), parts };
}

/** The greeting on the home page, from the hour on the device's own clock (its local time zone). */
export function greeting(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Good morning';
  if (hour >= 12 && hour < 18) return 'Good afternoon';
  if (hour >= 18 && hour < 22) return 'Good evening';
  return 'Good night';
}

export interface HourWeather {
  hour: number;
  temperature: number;
  rainChance: number;
  sky: Sky;
}

/** The coming hours from now on (like a phone's weather app): `count` hours, past midnight into tomorrow. */
export function nextHours(w: HourlyWeather, nowHour: number, count = 12): HourWeather[] {
  const out: HourWeather[] = [];
  for (let i = nowHour; i < nowHour + count; i++) {
    const t = w.apparent_temperature[i];
    if (t === undefined || t === null) break;
    out.push({ hour: i % 24, temperature: Math.round(t), rainChance: Math.round(w.precipitation_probability?.[i] ?? 0), sky: skyOf(w.weather_code?.[i]) });
  }
  return out;
}

/** The lowest and highest feels-like temperature of today (hours 0-23). */
export function todayRange(w: HourlyWeather): { low: number; high: number } | null {
  const day = w.apparent_temperature.slice(0, 24).filter((t) => t !== null && t !== undefined);
  return day.length ? { low: Math.round(Math.min(...day)), high: Math.round(Math.max(...day)) } : null;
}

export const SKY_TEXT: Record<Sky, string> = {
  clear: 'Clear',
  cloudy: 'Cloudy',
  fog: 'Fog',
  rain: 'Rain',
  snow: 'Snow',
  storm: 'Thunderstorm'
};

/**
 * The name of the place for a position, shown above the weather. BigDataCloud's free reverse geocoding for
 * browsers; the position is sent only to it and to Open-Meteo. No name (offline, refused): null.
 */
export async function placeName(lat: number, lon: number): Promise<string | null> {
  try {
    const res = await fetch(
      `https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`
    );
    if (!res.ok) return null;
    const d = await res.json();
    return d.city || d.locality || d.principalSubdivision || null;
  } catch {
    return null;
  }
}
