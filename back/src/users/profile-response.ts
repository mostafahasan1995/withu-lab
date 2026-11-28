import type { Response } from 'express';

/**
 * Old `getProfile`: an unknown user answers `success: true` with `data: { user: null }`
 * and HTTP status 404. Keep it, the apps rely on it.
 */
export function profileOrNotFound<T>(
  profile: T | null,
  response: Response,
): T | { user: null } {
  if (profile) {
    return profile;
  }
  response.status(404);
  return { user: null };
}
