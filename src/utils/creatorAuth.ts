export const CREATOR_EMAIL = 'markklenttasitorno@gmail.com';

/**
 * Validates whether an email string matches the designated creator email
 * (case-insensitive and trimmed).
 */
export function isCreatorEmail(email: string | null | undefined): boolean {
  if (!email || typeof email !== 'string') return false;
  return email.trim().toLowerCase() === CREATOR_EMAIL.toLowerCase();
}

/**
 * Validates whether an authenticated user profile belongs to the creator.
 */
export function isCreatorProfile(
  profile:
    | {
        email?: string | null;
        isGmailAuthenticated?: boolean;
      }
    | null
    | undefined
): boolean {
  if (!profile || !profile.isGmailAuthenticated) return false;
  return isCreatorEmail(profile.email);
}
