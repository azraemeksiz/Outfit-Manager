/**
 * Laundry has two states (user decision 2026-12-15): clean or dirty. Older pieces may still carry 'Laundry' or
 * 'Drying' from the earlier four-step cycle; they count as dirty. A piece without a status is clean.
 */
export const isDirty = (item: { status?: string | null }) => !!item.status && item.status !== 'Clean';
