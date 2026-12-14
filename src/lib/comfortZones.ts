import { LIGHT_OUTERWEAR_BUFFER } from './recommender';

/**
 * Light jacket weather: from the coat (cold) threshold up to the user's own light jacket limit.
 * Without a saved limit it starts at the cold threshold + LIGHT_OUTERWEAR_BUFFER; it never goes past the heat threshold.
 */
export function lightJacketLimit(cold: number, heat: number, saved?: number | null): number {
  const wanted = saved ?? cold + LIGHT_OUTERWEAR_BUFFER;
  return Math.max(cold, Math.min(wanted, heat));
}

/** The temperature zones as the recommender uses them, from cold to warm, without overlaps. */
export function comfortZones(cold: number, heat: number, saved?: number | null): string[] {
  const limit = lightJacketLimit(cold, heat, saved);
  return [
    `❄️ Below ${cold}°C → Warm coat and boots`,
    ...(limit > cold ? [`🧥 ${cold}–${limit}°C → Light jacket`] : []),
    ...(heat > limit ? [`🌤️ ${limit}–${heat}°C → No jacket`] : []),
    `☀️ Above ${heat}°C → Warm`
  ];
}
