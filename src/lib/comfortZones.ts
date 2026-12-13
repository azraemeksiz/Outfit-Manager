import { LIGHT_OUTERWEAR_BUFFER } from './recommender';

/** Light jacket weather: the few degrees above the cold threshold, never past the heat threshold. */
export function lightJacketLimit(cold: number, heat: number): number {
  return Math.max(cold, Math.min(cold + LIGHT_OUTERWEAR_BUFFER, heat));
}

/** The temperature zones as the recommender uses them, from cold to warm, without overlaps. */
export function comfortZones(cold: number, heat: number): string[] {
  const limit = lightJacketLimit(cold, heat);
  return [
    `❄️ Below ${cold}°C → Warm coat`,
    ...(limit > cold ? [`🧥 ${cold}–${limit}°C → Light jacket`] : []),
    ...(heat > limit ? [`🌤️ ${limit}–${heat}°C → No jacket`] : []),
    `☀️ Above ${heat}°C → Warm`
  ];
}
