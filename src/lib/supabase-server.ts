import { createServerPgClient, pgDb } from '@/lib/pg-db';

export async function createClient() {
  return createServerPgClient();
}

export async function createAdminClient() {
  return pgDb as any;
}
