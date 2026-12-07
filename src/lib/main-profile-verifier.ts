import { createServerPgClient } from '@/lib/pg-db';

/**
 * Verifies if a user exists in the Main SkillLinkr application by checking the `profiles` table
 * via PostgreSQL (replacing legacy Supabase SSR client).
 */
export async function verifyMainSkillLinkrProfile(email: string): Promise<boolean> {
  if (!email) return false;

  try {
    const db = await createServerPgClient();
    const normalized = email.toLowerCase().trim();
    const { data, error } = await db
      .from('profiles')
      .select('id')
      .eq('id', normalized)
      .maybeSingle();

    if (error) {
      console.error('[main-profile-verifier] Error querying profiles:', error.message);
      return false;
    }

    return !!data;
  } catch (error) {
    console.error('[main-profile-verifier] Unexpected error:', error);
    return false;
  }
}
