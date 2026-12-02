export const MAX_DAILY_PROGRESS_PHOTOS = 3;

/**
 * Parses a stored `DailyLog.photoUrl` value (either a single URL/data URI or
 * a JSON-serialized array of up to 3 URLs) into an array of photo strings.
 */
export function parseProgressPhotos(raw?: string | null): string[] {
  if (!raw) return [];
  const trimmed = raw.trim();
  if (!trimmed) return [];

  if (trimmed.startsWith('[')) {
    try {
      const parsed = JSON.parse(trimmed);
      if (Array.isArray(parsed)) {
        return parsed
          .filter((item): item is string => typeof item === 'string' && item.trim().length > 0)
          .slice(0, MAX_DAILY_PROGRESS_PHOTOS);
      }
    } catch {
      // Not valid JSON — fall through and treat as a single URL string.
    }
  }

  return [trimmed];
}

/**
 * Serializes up to 3 progress photo URLs/data URIs into the `DailyLog.photoUrl`
 * string column (null when empty, single string when 1, JSON array when 2-3).
 */
export function serializeProgressPhotos(photos: string[]): string | null {
  const cleaned = photos
    .map((photo) => photo.trim())
    .filter(Boolean)
    .slice(0, MAX_DAILY_PROGRESS_PHOTOS);

  if (cleaned.length === 0) return null;
  if (cleaned.length === 1) return cleaned[0];
  return JSON.stringify(cleaned);
}
